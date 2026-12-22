import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COUNTDOWN_STEP_MS,
  DISCONNECT_GRACE_MS,
  RaceRoom,
  type FinishedRace,
  type RoomView,
} from "./raceRoom.js";

const STATS = { raw: 60, accuracy: 98, consistency: 80 };
const user = (id: string) => ({ id, name: id.toUpperCase(), isGuest: false });

let room: RaceRoom;
let saved: FinishedRace[];
let empty: boolean;

/** The room as one player sees it. */
const seenBy = (id: string): RoomView => {
  const found = room.views().find(({ sockets }) => sockets.some((s) => s.startsWith(`${id}-`)));
  if (!found) throw new Error(`${id} is not in the room`);
  return found.view;
};
const you = (id: string) => {
  const view = seenBy(id);
  return view.players.find((p) => p.id === view.youId)!;
};
const join = (...ids: string[]) => ids.forEach((id) => room.join(user(id), `${id}-1`));
const startRace = (...ids: string[]) => {
  join(...ids);
  ids.forEach((id) => room.setReady(id, true));
  room.start(ids[0]);
  vi.advanceTimersByTime(COUNTDOWN_STEP_MS * 3);
};

beforeEach(() => {
  vi.useFakeTimers();
  saved = [];
  empty = false;
  room = new RaceRoom("ABCDE", "words-25", {
    onChange: () => {},
    onProgress: () => {},
    onRaceOver: (race) => saved.push(race),
    onEmpty: () => (empty = true),
  });
});
afterEach(() => {
  room.close();
  vi.useRealTimers();
});

describe("lobby", () => {
  it("makes the first player the host and never shares account ids", () => {
    join("a", "b");
    expect(seenBy("b").hostId).toBe(seenBy("a").youId);
    expect(JSON.stringify(seenBy("b").players)).not.toMatch(/"[ab]"/);
  });

  it("seats four people and turns away the fifth", () => {
    join("a", "b", "c", "d");
    expect(() => join("e")).toThrow("This room is full.");
  });

  it("gives someone with two tabs one seat, until both are closed", () => {
    join("a", "b");
    room.join(user("b"), "b-2");
    expect(seenBy("a").players).toHaveLength(2);
    room.disconnect("b", "b-1", true);
    expect(seenBy("a").players).toHaveLength(2);
    room.disconnect("b", "b-2", true);
    expect(seenBy("a").players).toHaveLength(1);
  });

  it("only lets the host pick the text and start", () => {
    join("a", "b");
    room.setText("b", "quote-long");
    expect(seenBy("a").text).toBe("words-25");
    room.setReady("a", true);
    room.setReady("b", true);
    room.start("b");
    expect(seenBy("a").phase).toBe("lobby");
    room.start("a");
    expect(seenBy("a").phase).toBe("countdown");
  });

  it("does not start alone or before everyone is ready", () => {
    join("a");
    room.setReady("a", true);
    room.start("a");
    expect(seenBy("a").phase).toBe("lobby");
    join("b");
    room.start("a");
    expect(seenBy("a").phase).toBe("lobby");
  });

  it("passes the room on when the host leaves", () => {
    join("a", "b");
    room.disconnect("a", "a-1", true);
    expect(seenBy("b").hostId).toBe(seenBy("b").youId);
  });
});

describe("race", () => {
  it("counts down, then gives everyone the same text", () => {
    join("a", "b");
    ["a", "b"].forEach((id) => room.setReady(id, true));
    room.start("a");
    const counts = [seenBy("a").countdown];
    vi.advanceTimersByTime(COUNTDOWN_STEP_MS);
    counts.push(seenBy("a").countdown);
    vi.advanceTimersByTime(COUNTDOWN_STEP_MS);
    counts.push(seenBy("a").countdown);
    vi.advanceTimersByTime(COUNTDOWN_STEP_MS);
    expect(counts).toEqual([3, 2, 1]);
    expect(seenBy("a").phase).toBe("racing");
    expect(seenBy("a").words).toEqual(seenBy("b").words);
  });

  it("gives places in finishing order, works out speed itself and saves the race", () => {
    startRace("a", "b");
    vi.advanceTimersByTime(30_000);
    room.finish("b", STATS);
    expect(you("b").place).toBe(1);
    expect(seenBy("a").phase).toBe("racing");
    vi.advanceTimersByTime(30_000);
    room.finish("a", STATS);
    expect(seenBy("a").phase).toBe("finished");

    const length = seenBy("a").words.join(" ").length;
    expect(you("a").wpm).toBe(Math.round(length / 5));
    expect(saved).toHaveLength(1);
    expect(saved[0].results.map((r) => [r.user.id, r.place])).toEqual([
      ["a", 2],
      ["b", 1],
    ]);
  });

  it("ignores impossible finishes and progress that claims the finish line", () => {
    startRace("a", "b");
    room.finish("a", STATS);
    expect(you("a").place).toBeNull();
    room.setProgress("a", 5);
    expect(you("a").progress).toBeLessThan(1);
  });

  it("turns away new people but lets a dropped player come back", () => {
    startRace("a", "b");
    expect(() => join("c")).toThrow("middle of a race");
    room.setProgress("b", 0.5);
    room.disconnect("b", "b-1", false);
    vi.advanceTimersByTime(DISCONNECT_GRACE_MS - 1);
    room.join(user("b"), "b-2");
    vi.advanceTimersByTime(DISCONNECT_GRACE_MS);
    expect(you("b").progress).toBe(0.5);
  });

  it("goes on without someone who left, and saves them without a place", () => {
    startRace("a", "b");
    vi.advanceTimersByTime(30_000);
    room.finish("a", STATS);
    room.disconnect("b", "b-1", false);
    vi.advanceTimersByTime(DISCONNECT_GRACE_MS);
    expect(seenBy("a").phase).toBe("finished");
    expect(saved[0].results.map((r) => r.place)).toEqual([1, null]);
  });

  it("ends when time runs out, and does not save a race nobody finished", () => {
    startRace("a", "b");
    vi.advanceTimersByTime(10 * 60_000);
    expect(seenBy("a").phase).toBe("finished");
    expect(saved).toHaveLength(0);
  });

  it("goes back to the lobby when only one player is left in the countdown", () => {
    join("a", "b");
    ["a", "b"].forEach((id) => room.setReady(id, true));
    room.start("a");
    room.disconnect("b", "b-1", true);
    expect(seenBy("a").phase).toBe("lobby");
    vi.advanceTimersByTime(COUNTDOWN_STEP_MS * 5);
    expect(seenBy("a").phase).toBe("lobby");
  });
});

describe("afterwards", () => {
  const finishAll = () => {
    vi.advanceTimersByTime(30_000);
    room.finish("a", STATS);
    room.finish("b", STATS);
  };

  it("starts a rematch from zero with a new text", () => {
    startRace("a", "b");
    const before = seenBy("a").words;
    finishAll();
    room.rematch("b");
    expect(seenBy("a")).toMatchObject({ phase: "countdown", round: 2 });
    expect(seenBy("a").words).not.toEqual(before);
    expect(you("a")).toMatchObject({ place: null, progress: 0 });
  });

  it("goes back to the lobby with nobody ready", () => {
    startRace("a", "b");
    finishAll();
    room.returnToLobby("b");
    expect(seenBy("a").phase).toBe("lobby");
    expect(seenBy("a").players.some((p) => p.ready)).toBe(false);
  });

  it("reports when the last player leaves", () => {
    join("a");
    room.disconnect("a", "a-1", true);
    expect(empty).toBe(true);
  });
});
