import { randomUUID } from "node:crypto";
import type { AuthUser } from "../../types/global.js";
import { makeRaceText, type RaceText } from "./raceText.js";

export const MAX_PLAYERS = 4;
export const COUNTDOWN_STEP_MS = 800;
/** How long a seat is kept after the connection drops, so a reload can come back. */
export const DISCONNECT_GRACE_MS = 10_000;

/** Nobody types this fast. Earlier finishes are ignored. */
const MAX_WPM = 400;
const LATENCY_ALLOWANCE_MS = 500;
/** Slower than this and the race ends without you, so one idle player can't hold up the rest. */
const MIN_WPM = 10;
const MIN_RACE_MS = 30_000;

const typingMs = (chars: number, wpm: number) => (chars / 5 / wpm) * 60_000;

export type RacePhase = "lobby" | "countdown" | "racing" | "finished";

/** What only the player's own device knows. Shown and saved, but never decides a place. */
export interface FinishStats {
  raw: number;
  accuracy: number;
  consistency: number;
}

interface Player {
  /** Made for this room, so players never see each other's account id. */
  id: string;
  user: AuthUser;
  ready: boolean;
  progress: number;
  wpm: number;
  place: number | null;
  stats: FinishStats | null;
  /** Open connections: more than one when the same person has several tabs. */
  sockets: Set<string>;
  dropTimer?: NodeJS.Timeout;
}

export interface PlayerView {
  id: string;
  name: string;
  ready: boolean;
  progress: number;
  wpm: number;
  place: number | null;
}

/** What one player is sent. Matches Room in the frontend. */
export interface RoomView {
  code: string;
  phase: RacePhase;
  text: RaceText;
  hostId: string;
  youId: string;
  players: PlayerView[];
  countdown: number;
  round: number;
  words: string[];
  source?: string;
}

export interface FinishedRace {
  roomCode: string;
  textType: RaceText;
  text: string;
  source?: string;
  startedAt: Date;
  finishedAt: Date;
  results: { user: AuthUser; place: number | null; wpm: number; stats: FinishStats | null }[];
}

export interface RoomEvents {
  /** Something other than distance changed: send everyone the whole room. */
  onChange: (room: RaceRoom) => void;
  /** Someone moved. */
  onProgress: (room: RaceRoom) => void;
  onRaceOver: (race: FinishedRace) => void;
  onEmpty: (room: RaceRoom) => void;
}

/** A request the player should be told about, such as joining a full room. */
export class RoomError extends Error {}

/** One room and its race. Knows the rules, but nothing about sockets or the database. */
export class RaceRoom {
  private phase: RacePhase = "lobby";
  private players: Player[] = [];
  /** Everyone who started the current race, including people who left since. */
  private racers: Player[] = [];
  private hostId = "";
  private countdown = 0;
  private round = 0;
  private words: string[] = [];
  private source?: string;
  private startedAt = 0;
  private timers: NodeJS.Timeout[] = [];

  constructor(
    readonly code: string,
    private text: RaceText,
    private readonly events: RoomEvents
  ) {}

  join(user: AuthUser, socketId: string): void {
    const existing = this.find(user.id);
    if (existing) {
      clearTimeout(existing.dropTimer);
      existing.sockets.add(socketId);
      this.events.onChange(this);
      return;
    }
    if (this.phase !== "lobby") {
      throw new RoomError("This room is in the middle of a race. Try again when it is over.");
    }
    if (this.players.length >= MAX_PLAYERS) throw new RoomError("This room is full.");

    const player: Player = {
      id: randomUUID(),
      user,
      ready: false,
      progress: 0,
      wpm: 0,
      place: null,
      stats: null,
      sockets: new Set([socketId]),
    };
    this.players.push(player);
    this.hostId ||= player.id;
    this.events.onChange(this);
  }

  /** A connection closed. Leaving on purpose gives up the seat at once. */
  disconnect(userId: string, socketId: string, onPurpose: boolean): void {
    const player = this.find(userId);
    if (!player?.sockets.delete(socketId) || player.sockets.size > 0) return;
    if (onPurpose) this.remove(player);
    else player.dropTimer = setTimeout(() => this.remove(player), DISCONNECT_GRACE_MS);
  }

  setReady(userId: string, ready: boolean): void {
    const player = this.find(userId);
    if (!player || this.phase !== "lobby") return;
    player.ready = ready;
    this.events.onChange(this);
  }

  setText(userId: string, text: RaceText): void {
    if (!this.isHost(userId) || this.phase !== "lobby") return;
    this.text = text;
    this.events.onChange(this);
  }

  start(userId: string): void {
    if (!this.isHost(userId) || this.phase !== "lobby") return;
    if (this.players.every((p) => p.ready)) this.beginCountdown();
  }

  rematch(userId: string): void {
    if (this.find(userId) && this.phase === "finished") this.beginCountdown();
  }

  returnToLobby(userId: string): void {
    if (this.find(userId) && this.phase === "finished") this.openLobby();
  }

  setProgress(userId: string, progress: number): void {
    const player = this.find(userId);
    if (!player || player.place || this.phase !== "racing") return;
    // Only finish() can complete the race.
    player.progress = Math.min(Math.max(progress, 0), 0.999);
    player.wpm = this.wpmAt(player.progress);
    this.events.onProgress(this);
  }

  finish(userId: string, stats: FinishStats): void {
    const player = this.find(userId);
    if (!player || player.place || this.phase !== "racing") return;
    const elapsed = Date.now() - this.startedAt;
    if (elapsed + LATENCY_ALLOWANCE_MS < typingMs(this.length, MAX_WPM)) return;

    player.wpm = this.wpmAt(1);
    player.progress = 1;
    player.stats = stats;
    player.place = this.racers.filter((p) => p.place).length + 1;
    if (!this.endIfDone()) this.events.onChange(this);
  }

  /** Open connections with the room as each of them should see it. */
  views(): { sockets: string[]; view: RoomView }[] {
    const players = this.playerViews();
    return this.players.map((p) => ({
      sockets: [...p.sockets],
      view: {
        code: this.code,
        phase: this.phase,
        text: this.text,
        hostId: this.hostId,
        youId: p.id,
        players,
        countdown: this.countdown,
        round: this.round,
        words: this.words,
        source: this.source,
      },
    }));
  }

  playerViews(): PlayerView[] {
    return this.players.map(({ id, user, ready, progress, wpm, place }) => ({
      id,
      name: user.name,
      ready,
      progress,
      wpm,
      place,
    }));
  }

  /** Stops every timer. The room must not be used afterwards. */
  close(): void {
    this.stopTimers();
    this.players.forEach((p) => clearTimeout(p.dropTimer));
  }

  private get length(): number {
    return this.words.join(" ").length;
  }

  private find(userId: string): Player | undefined {
    return this.players.find((p) => p.user.id === userId);
  }

  private isHost(userId: string): boolean {
    return this.find(userId)?.id === this.hostId;
  }

  /** Speed by the server's clock, so nobody can claim one. */
  private wpmAt(progress: number): number {
    const minutes = Math.max(Date.now() - this.startedAt, 1000) / 60_000;
    return Math.round((progress * this.length) / 5 / minutes);
  }

  private stopTimers(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }

  private remove(player: Player): void {
    clearTimeout(player.dropTimer);
    this.players = this.players.filter((p) => p !== player);
    if (this.players.length === 0) {
      if (this.phase === "racing") this.endRace();
      this.close();
      this.events.onEmpty(this);
      return;
    }
    if (player.id === this.hostId) this.hostId = this.players[0].id;
    if (this.phase === "countdown" && this.players.length < 2) this.openLobby();
    else if (!this.endIfDone()) this.events.onChange(this);
  }

  private openLobby(): void {
    this.stopTimers();
    this.phase = "lobby";
    this.resetPlayers();
    this.players.forEach((p) => (p.ready = false));
    this.events.onChange(this);
  }

  private resetPlayers(): void {
    for (const p of this.players) {
      Object.assign(p, { progress: 0, wpm: 0, place: null, stats: null });
    }
  }

  private beginCountdown(): void {
    if (this.players.length < 2) return;
    this.stopTimers();
    const { words, source } = makeRaceText(this.text, this.words.join(" "));
    this.words = words;
    this.source = source;
    this.round += 1;
    this.phase = "countdown";
    this.countdown = 3;
    this.resetPlayers();

    const step = () => {
      this.countdown -= 1;
      if (this.countdown === 0) this.beginRace();
      else {
        this.timers.push(setTimeout(step, COUNTDOWN_STEP_MS));
        this.events.onChange(this);
      }
    };
    this.timers.push(setTimeout(step, COUNTDOWN_STEP_MS));
    this.events.onChange(this);
  }

  private beginRace(): void {
    this.phase = "racing";
    this.startedAt = Date.now();
    this.racers = [...this.players];
    const limit = Math.max(MIN_RACE_MS, typingMs(this.length, MIN_WPM));
    this.timers.push(setTimeout(() => this.endRace(), limit));
    this.events.onChange(this);
  }

  private endIfDone(): boolean {
    if (this.phase !== "racing" || !this.players.every((p) => p.place)) return false;
    this.endRace();
    return true;
  }

  private endRace(): void {
    this.stopTimers();
    this.phase = "finished";
    this.events.onChange(this);
    // A race nobody finished is not worth keeping.
    if (!this.racers.some((p) => p.place)) return;
    this.events.onRaceOver({
      roomCode: this.code,
      textType: this.text,
      text: this.words.join(" "),
      source: this.source,
      startedAt: new Date(this.startedAt),
      finishedAt: new Date(),
      results: this.racers.map(({ user, place, wpm, stats }) => ({ user, place, wpm, stats })),
    });
  }
}
