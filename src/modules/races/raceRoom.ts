import { randomUUID } from "node:crypto";
import type { AuthUser } from "../../types/global.js";
import {
  BOT_LEVELS,
  BOT_STEP_MS,
  botRaceSpeed,
  botStepChars,
  makeBotUser,
  type BotLevel,
} from "./bots.js";
import { makeRaceText, type RaceText } from "./raceText.js";

/** Seats in a room for friends. */
export const MAX_PLAYERS = 8;
export const MAX_WATCHERS = 20;
export const COUNTDOWN_STEP_MS = 800;
/** How long a seat is kept after the connection drops, so a reload can come back. */
export const DISCONNECT_GRACE_MS = 10_000;

/** Nobody types this fast. Earlier finishes are ignored. */
const MAX_WPM = 400;
const LATENCY_ALLOWANCE_MS = 500;
/** Slower than this and the race ends without you, so one idle player can't hold up the rest. */
const MIN_WPM = 10;
const MIN_RACE_MS = 30_000;

/** Quick match: how long to look for people before bots take the empty seats. */
export const MATCH_WAIT_S = 10;
/** Quick match: seats, and the race starts at once when they are taken. */
const MATCH_SEATS = 4;
/** Quick match: bots join until there are this many players. */
const MATCH_PLAYERS = 3;

const typingMs = (chars: number, wpm: number) => (chars / 5 / wpm) * 60_000;

export type RacePhase = "lobby" | "countdown" | "racing" | "finished";

/** What only the player's own device knows. Shown and saved, but never decides a place. */
export interface FinishStats {
  raw: number;
  accuracy: number;
  consistency: number;
}

/** Anyone in the room, playing or watching. */
interface Member {
  /** Made for this room, so players never see each other's account id. */
  id: string;
  user: AuthUser;
  /** Open connections: more than one when the same person has several tabs. */
  sockets: Set<string>;
  dropTimer?: NodeJS.Timeout;
}

interface Watcher extends Member {
  /** Gets a seat as soon as one is free between races. */
  wantsSeat: boolean;
}

interface Player extends Member {
  ready: boolean;
  progress: number;
  wpm: number;
  place: number | null;
  stats: FinishStats | null;
  /** Set for players run by the server. They have no connections. */
  bot?: { level: BotLevel; wpm: number };
}

export interface PlayerView {
  id: string;
  name: string;
  ready: boolean;
  progress: number;
  wpm: number;
  place: number | null;
  bot: boolean;
}

/** What one player is sent. Matches Room in the frontend. */
export interface RoomView {
  code: string;
  phase: RacePhase;
  text: RaceText;
  hostId: string;
  /** Not in `players` for someone who is watching. */
  youId: string;
  players: PlayerView[];
  seats: number;
  /** Names of the people watching. */
  watchers: string[];
  /** You are watching, and get a seat when one is free. */
  wantsSeat: boolean;
  countdown: number;
  round: number;
  words: string[];
  source?: string;
  /** Made by quick match: anyone can join, and it starts by itself. */
  open: boolean;
  /** Seconds until an open room starts, while it is in the lobby. */
  startsIn: number | null;
}

export interface FinishedRace {
  roomCode: string;
  textType: RaceText;
  text: string;
  source?: string;
  startedAt: Date;
  finishedAt: Date;
  /** Names of the bots that took part. They have no account, so no result is saved for them. */
  bots: string[];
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
  private watchers: Watcher[] = [];
  /** Everyone who started the current race, including people who left since. */
  private racers: Player[] = [];
  private hostId = "";
  private countdown = 0;
  private round = 0;
  private words: string[] = [];
  private source?: string;
  private startedAt = 0;
  private timers: NodeJS.Timeout[] = [];
  private startsIn: number | null = null;

  constructor(
    readonly code: string,
    private text: RaceText,
    private readonly events: RoomEvents,
    readonly open = false
  ) {}

  /** Whether quick match can put someone here. */
  get hasOpenSeat(): boolean {
    return this.open && this.phase === "lobby" && this.players.length < this.seats;
  }

  private get seats(): number {
    return this.open ? MATCH_SEATS : MAX_PLAYERS;
  }

  /** Takes a seat, or a place to watch from when the race is on or every seat is taken. */
  join(user: AuthUser, socketId: string): void {
    const existing = this.findMember(user.id);
    if (existing) {
      clearTimeout(existing.dropTimer);
      existing.sockets.add(socketId);
      this.events.onChange(this);
      return;
    }
    const canSit =
      this.phase === "lobby" &&
      (this.players.length < this.seats || this.players.some((p) => p.bot));
    if (!canSit && this.watchers.length >= MAX_WATCHERS) throw new RoomError("This room is full.");
    this.watchers.push({
      id: randomUUID(),
      user,
      sockets: new Set([socketId]),
      wantsSeat: true,
    });
    if (this.phase === "lobby") this.fillSeats();
    this.events.onChange(this);
  }

  /** Between watching and playing. During a race it only says what you want afterwards. */
  sit(userId: string, wantsSeat: boolean): void {
    const watcher = this.watchers.find((w) => w.user.id === userId);
    if (watcher) {
      watcher.wantsSeat = wantsSeat;
      if (this.phase === "lobby") this.fillSeats();
      this.events.onChange(this);
      return;
    }
    const player = this.find(userId);
    // The last player can't stand up: someone has to be the host.
    if (!player || wantsSeat || this.phase !== "lobby" || this.open) return;
    if (this.people.length < 2 || this.watchers.length >= MAX_WATCHERS) return;
    const { id, user, sockets, dropTimer } = player;
    this.players = this.players.filter((p) => p !== player);
    this.watchers.push({ id, user, sockets, dropTimer, wantsSeat: false });
    this.passOnHost();
    this.fillSeats();
    this.events.onChange(this);
  }

  addBot(userId: string, level: BotLevel): void {
    if (!this.isHost(userId) || this.phase !== "lobby") return;
    if (this.players.length >= this.seats) return;
    this.seatBot(level);
    this.events.onChange(this);
  }

  /** Takes the id the players see, not an account id. */
  removeBot(userId: string, playerId: string): void {
    if (!this.isHost(userId) || this.phase !== "lobby") return;
    this.players = this.players.filter((p) => !(p.bot && p.id === playerId));
    this.events.onChange(this);
  }

  /** A connection closed. Leaving on purpose gives up the seat at once. */
  disconnect(userId: string, socketId: string, onPurpose: boolean): void {
    const member = this.findMember(userId);
    if (!member?.sockets.delete(socketId) || member.sockets.size > 0) return;
    if (onPurpose) this.remove(userId);
    else member.dropTimer = setTimeout(() => this.remove(userId), DISCONNECT_GRACE_MS);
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
    if (!this.find(userId) || this.phase !== "finished") return;
    this.fillSeats();
    this.beginCountdown();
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

    player.stats = stats;
    this.placeNext(player, this.wpmAt(1));
    if (!this.endIfDone()) this.events.onChange(this);
  }

  /** Open connections with the room as each of them should see it. */
  views(): { sockets: string[]; view: RoomView }[] {
    const players = this.playerViews();
    const watchers = this.watchers.map((w) => w.user.name);
    return [...this.players, ...this.watchers].map((p) => ({
      sockets: [...p.sockets],
      view: {
        code: this.code,
        phase: this.phase,
        text: this.text,
        hostId: this.hostId,
        youId: p.id,
        players,
        seats: this.seats,
        watchers,
        wantsSeat: "wantsSeat" in p && p.wantsSeat,
        countdown: this.countdown,
        round: this.round,
        words: this.words,
        source: this.source,
        open: this.open,
        startsIn: this.startsIn,
      },
    }));
  }

  playerViews(): PlayerView[] {
    return this.players.map(({ id, user, ready, progress, wpm, place, bot }) => ({
      id,
      name: user.name,
      ready,
      progress,
      wpm,
      place,
      bot: Boolean(bot),
    }));
  }

  /** Stops every timer. The room must not be used afterwards. */
  close(): void {
    this.stopTimers();
    [...this.players, ...this.watchers].forEach((p) => clearTimeout(p.dropTimer));
  }

  private get length(): number {
    return this.words.join(" ").length;
  }

  private get people(): Player[] {
    return this.players.filter((p) => !p.bot);
  }

  private seat(member: Member): Player {
    const player: Player = {
      ...member,
      ready: false,
      progress: 0,
      wpm: 0,
      place: null,
      stats: null,
    };
    this.players.push(player);
    return player;
  }

  private seatBot(level: BotLevel): void {
    const user = makeBotUser(this.players.map((p) => p.user.name));
    const bot = this.seat({ id: randomUUID(), user, sockets: new Set() });
    bot.bot = { level, wpm: 0 };
    bot.ready = true;
  }

  /** Seats the people waiting for one, first come first served. A person always gets a bot's seat. */
  private fillSeats(): void {
    for (const watcher of this.watchers.filter((w) => w.wantsSeat)) {
      if (this.players.length >= this.seats) {
        const bot = this.players.filter((p) => p.bot).pop();
        if (!bot) break;
        this.players = this.players.filter((p) => p !== bot);
      }
      this.watchers = this.watchers.filter((w) => w !== watcher);
      const { id, user, sockets, dropTimer } = watcher;
      this.seat({ id, user, sockets, dropTimer });
    }
    this.passOnHost();
    if (!this.open || this.phase !== "lobby") return;
    if (this.players.length === this.seats) this.beginCountdown();
    else if (this.startsIn === null) this.waitForMatch();
  }

  private passOnHost(): void {
    if (!this.people.some((p) => p.id === this.hostId)) this.hostId = this.people[0]?.id ?? "";
  }

  private placeNext(player: Player, wpm: number): void {
    player.wpm = wpm;
    player.progress = 1;
    player.place = this.racers.filter((p) => p.place).length + 1;
  }

  private find(userId: string): Player | undefined {
    return this.players.find((p) => p.user.id === userId);
  }

  private findMember(userId: string): Member | undefined {
    return this.find(userId) ?? this.watchers.find((w) => w.user.id === userId);
  }

  /** Nobody is in charge of an open room. */
  private isHost(userId: string): boolean {
    return !this.open && this.find(userId)?.id === this.hostId;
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

  private remove(userId: string): void {
    clearTimeout(this.findMember(userId)?.dropTimer);
    this.players = this.players.filter((p) => p.user.id !== userId);
    this.watchers = this.watchers.filter((w) => w.user.id !== userId);
    if (this.people.length === 0) {
      if (this.phase === "racing") this.endRace();
      if (this.watchers.length) {
        // The room is theirs now, also for those who only came to watch.
        this.watchers.forEach((w) => (w.wantsSeat = true));
        this.openLobby();
        return;
      }
      this.close();
      this.events.onEmpty(this);
      return;
    }
    this.passOnHost();
    if (this.phase === "lobby") this.fillSeats();
    if (this.phase === "countdown" && this.players.length < 2) this.openLobby();
    else if (!this.endIfDone()) this.events.onChange(this);
  }

  private openLobby(): void {
    this.stopTimers();
    this.phase = "lobby";
    this.resetPlayers();
    this.players.forEach((p) => (p.ready = Boolean(p.bot)));
    if (this.open) {
      // Free the bots' seats, in case people come along this time.
      this.players = this.people;
      this.startsIn = null;
    }
    this.fillSeats();
    this.events.onChange(this);
  }

  /** Counts down in an open lobby, then fills up with bots and starts. */
  private waitForMatch(): void {
    this.startsIn = MATCH_WAIT_S;
    const step = () => {
      this.startsIn! -= 1;
      if (this.startsIn === 0) {
        while (this.players.length < MATCH_PLAYERS) {
          this.seatBot(BOT_LEVELS[Math.floor(Math.random() * BOT_LEVELS.length)]);
        }
        this.beginCountdown();
      } else {
        this.timers.push(setTimeout(step, 1000));
        this.events.onChange(this);
      }
    };
    this.timers.push(setTimeout(step, 1000));
  }

  private resetPlayers(): void {
    for (const p of this.players) {
      Object.assign(p, { progress: 0, wpm: 0, place: null, stats: null });
    }
  }

  private beginCountdown(): void {
    if (this.players.length < 2) return;
    this.stopTimers();
    this.startsIn = null;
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
    for (const { bot } of this.players) if (bot) bot.wpm = botRaceSpeed(bot.level);
    if (this.players.some((p) => p.bot)) {
      this.timers.push(setTimeout(() => this.moveBots(), BOT_STEP_MS));
    }
    const limit = Math.max(MIN_RACE_MS, typingMs(this.length, MIN_WPM));
    this.timers.push(setTimeout(() => this.endRace(), limit));
    this.events.onChange(this);
  }

  private moveBots(): void {
    // The bot in front goes first, so it also finishes first.
    const bots = this.players
      .filter((p) => p.bot && !p.place)
      .sort((a, b) => b.progress - a.progress);
    let finished = false;
    for (const p of bots) {
      p.progress += botStepChars(p.bot!.wpm) / this.length;
      if (p.progress >= 1) {
        this.placeNext(p, this.wpmAt(1));
        finished = true;
      } else p.wpm = this.wpmAt(p.progress);
    }
    this.timers.push(setTimeout(() => this.moveBots(), BOT_STEP_MS));
    if (finished) this.events.onChange(this);
    else if (bots.length) this.events.onProgress(this);
  }

  /** The race is over once every person has finished: nobody should wait for a bot. */
  private endIfDone(): boolean {
    if (this.phase !== "racing" || !this.people.every((p) => p.place)) return false;
    this.players
      .filter((p) => !p.place)
      .sort((a, b) => b.progress - a.progress)
      .forEach((p) => this.placeNext(p, Math.round(p.bot!.wpm)));
    this.endRace();
    return true;
  }

  private endRace(): void {
    this.stopTimers();
    this.phase = "finished";
    this.events.onChange(this);
    // A race nobody finished is not worth keeping.
    const people = this.racers.filter((p) => !p.bot);
    if (!people.some((p) => p.place)) return;
    this.events.onRaceOver({
      roomCode: this.code,
      textType: this.text,
      text: this.words.join(" "),
      source: this.source,
      startedAt: new Date(this.startedAt),
      finishedAt: new Date(),
      bots: this.racers.filter((p) => p.bot).map((p) => p.user.name),
      results: people.map(({ user, place, wpm, stats }) => ({ user, place, wpm, stats })),
    });
  }
}
