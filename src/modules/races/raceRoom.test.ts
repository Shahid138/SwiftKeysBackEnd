import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COUNTDOWN_STEP_MS,
  DISCONNECT_GRACE_MS,
  MATCH_WAIT_S,
  MAX_PLAYERS,
  MAX_WATCHERS,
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

  it("seats eight people, and lets more watch until a seat is free", () => {
    join("a", "b", "c", "d", "e", "f", "g", "h", "i");
    expect(seenBy("a").players).toHaveLength(MAX_PLAYERS);
    expect(seenBy("i")).toMatchObject({ watchers: ["I"], wantsSeat: true });
    room.disconnect("b", "b-1", true);
    expect(you("i").name).toBe("I");
    expect(seenBy("a").watchers).toEqual([]);
  });

  it("turns people away when nobody else can watch", () => {
    const many = Array.from({ length: MAX_PLAYERS + MAX_WATCHERS }, (_, i) => `p${i}`);
    join(...many);
    expect(() => join("late")).toThrow("This room is full.");
  });

  it("lets a player watch instead, and come back", () => {
    join("a", "b");
    room.sit("a", false);
    expect(seenBy("a")).toMatchObject({ watchers: ["A"], wantsSeat: false });
    expect(seenBy("a").hostId).toBe(seenBy("b").youId);
    room.sit("b", false); // the last player has to stay
    expect(seenBy("b").players).toHaveLength(1);
    room.sit("a", true);
    expect(seenBy("a").players).toHaveLength(2);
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

  it("lets new people watch, and seats them for the next race", () => {
    startRace("a", "b");
    join("c", "d");
    room.sit("d", false);
    expect(seenBy("c")).toMatchObject({ phase: "racing", players: { length: 2 } });
    room.setProgress("c", 0.5);
    room.rematch("c"); // only players can
    vi.advanceTimersByTime(30_000);
    room.finish("a", STATS);
    room.finish("b", STATS);
    expect(saved[0].results).toHaveLength(2);
    room.rematch("a");
    expect(seenBy("a").players.map((p) => p.name)).toEqual(["A", "B", "C"]);
    expect(seenBy("a").watchers).toEqual(["D"]);
  });

  it("gives the room to the people watching when every player leaves", () => {
    startRace("a", "b");
    join("c");
    room.sit("c", false);
    room.disconnect("a", "a-1", true);
    room.disconnect("b", "b-1", true);
    expect(empty).toBe(false);
    expect(seenBy("c")).toMatchObject({ phase: "lobby", hostId: you("c").id });
    room.disconnect("c", "c-1", true);
    expect(empty).toBe(true);
  });

  it("lets a dropped player come back", () => {
    startRace("a", "b");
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

describe("bots", () => {
  const bots = () => seenBy("a").players.filter((p) => p.bot);
  const raceBots = () => {
    join("a");
    room.addBot("a", "easy");
    room.addBot("a", "hard");
    room.setReady("a", true);
    room.start("a");
    vi.advanceTimersByTime(COUNTDOWN_STEP_MS * 3);
  };

  it("lets the host add and remove them, and nobody else", () => {
    join("a", "b");
    room.addBot("b", "easy");
    expect(bots()).toHaveLength(0);
    room.addBot("a", "easy");
    expect(bots()).toMatchObject([{ ready: true, name: expect.stringMatching(/\(bot\)$/) }]);
    room.removeBot("a", seenBy("b").youId); // a person can't be removed this way
    expect(seenBy("a").players).toHaveLength(3);
    room.removeBot("a", bots()[0].id);
    expect(bots()).toHaveLength(0);
  });

  it("gives a bot's seat to a person when the room is full", () => {
    join("a");
    for (let i = 0; i < 9; i++) room.addBot("a", "easy");
    expect(seenBy("a").players).toHaveLength(MAX_PLAYERS);
    expect(new Set(bots().map((b) => b.name)).size).toBe(7);
    join("b");
    expect(seenBy("a").players).toHaveLength(MAX_PLAYERS);
    expect(bots()).toHaveLength(6);
  });

  it("race at about their level and take places", () => {
    raceBots();
    vi.advanceTimersByTime(5000);
    expect(bots().every((b) => b.progress > 0 && b.progress < 1)).toBe(true);
    vi.advanceTimersByTime(25_000);
    const [easy, hard] = bots();
    expect(hard).toMatchObject({ place: 1, progress: 1 });
    expect(hard.wpm).toBeGreaterThan(60);
    expect(hard.wpm).toBeLessThan(100);
    expect(easy.place).toBeNull();
    expect(seenBy("a").phase).toBe("racing");
  });

  it("don't make people wait, and are saved by name only", () => {
    raceBots();
    vi.advanceTimersByTime(30_000);
    room.finish("a", STATS);
    expect(seenBy("a").phase).toBe("finished");
    expect(seenBy("a").players.map((p) => p.place)).toEqual([2, 3, 1]);
    expect(saved[0].results.map((r) => r.user.id)).toEqual(["a"]);
    expect(saved[0].bots).toHaveLength(2);
  });

  it("don't keep a room open or become host", () => {
    join("a", "b");
    room.addBot("a", "easy");
    room.disconnect("a", "a-1", true);
    expect(seenBy("b").hostId).toBe(seenBy("b").youId);
    room.disconnect("b", "b-1", true);
    expect(empty).toBe(true);
  });
});

describe("quick match", () => {
  beforeEach(() => {
    room = new RaceRoom(
      "MATCH",
      "words-25",
      {
        onChange: () => {},
        onProgress: () => {},
        onRaceOver: () => {},
        onEmpty: () => (empty = true),
      },
      true
    );
  });

  it("waits for people, then fills up with bots and starts", () => {
    join("a");
    expect(seenBy("a")).toMatchObject({ open: true, startsIn: MATCH_WAIT_S });
    vi.advanceTimersByTime(4000);
    join("b");
    expect(seenBy("b").startsIn).toBe(MATCH_WAIT_S - 4);
    vi.advanceTimersByTime((MATCH_WAIT_S - 4) * 1000);
    expect(seenBy("a")).toMatchObject({ phase: "countdown", startsIn: null });
    expect(seenBy("a").players.map((p) => p.bot)).toEqual([false, false, true]);
    expect(room.hasOpenSeat).toBe(false);
  });

  it("starts at once when four people are in", () => {
    join("a", "b", "c", "d");
    expect(seenBy("a")).toMatchObject({ phase: "countdown", countdown: 3 });
  });

  it("has nobody in charge", () => {
    join("a", "b");
    room.setText("a", "quote-long");
    room.addBot("a", "easy");
    expect(seenBy("a")).toMatchObject({ text: "words-25", players: { length: 2 } });
  });

  it("looks for people again after the race, and stops when everyone has left", () => {
    join("a");
    vi.advanceTimersByTime(MATCH_WAIT_S * 1000 + COUNTDOWN_STEP_MS * 3 + 30_000);
    room.finish("a", STATS);
    room.returnToLobby("a");
    expect(seenBy("a")).toMatchObject({ phase: "lobby", startsIn: MATCH_WAIT_S });
    expect(seenBy("a").players).toHaveLength(1);
    room.disconnect("a", "a-1", true);
    expect(empty).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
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
