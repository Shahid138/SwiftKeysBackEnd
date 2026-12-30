import { describe, expect, it } from "vitest";
import { COUNTDOWN_MS, finishAttempt, startAttempt } from "./attempts.js";
import { DAILY_WORDS, dailyWords, dayOf } from "./dailyText.js";

const START = Date.UTC(2026, 11, 30, 12);

/** A run at a steady speed with the uneven pauses of a person. */
function typed(ms: number, typos = 0): [number, 0 | 1][] {
  const right = dailyWords(dayOf(START)).join(" ").length;
  const total = right + typos;
  return Array.from({ length: total }, (_, i) => [
    i === total - 1 ? ms : (ms / total) * (i + (i % 2) * 0.6),
    i < typos ? 0 : 1,
  ]);
}
const run = (keys: unknown, elapsed: number) => {
  startAttempt("u1", START);
  return finishAttempt("u1", keys, START + COUNTDOWN_MS + elapsed);
};
const length = dailyWords(dayOf(START)).join(" ").length;
const wpm = (ms: number) => Math.round((length / 5 / (ms / 60_000)) * 10) / 10;

describe("dailyWords", () => {
  it("is the same all day and different the next", () => {
    expect(dailyWords("2026-12-30")).toEqual(dailyWords("2026-12-30"));
    expect(dailyWords("2026-12-30")).not.toEqual(dailyWords("2026-12-31"));
    expect(new Set(dailyWords("2026-12-30")).size).toBe(DAILY_WORDS);
  });

  it("changes at midnight UTC", () => {
    expect(dayOf(Date.UTC(2026, 11, 30, 23, 59))).toBe("2026-12-30");
    expect(dayOf(Date.UTC(2026, 11, 31))).toBe("2026-12-31");
  });
});

describe("finishAttempt", () => {
  it("scores a run by the player's clock", () => {
    expect(run(typed(30_000), 30_400)).toEqual({
      day: "2026-12-30",
      wpm: wpm(30_000),
      accuracy: 100,
    });
    expect(run(typed(30_000, 10), 30_400).accuracy).toBeLessThan(100);
  });

  it("uses the server's clock when the claimed time is too short", () => {
    expect(run(typed(15_000), 40_000).wpm).toBe(wpm(38_000));
  });

  it("refuses runs that can't be real", () => {
    expect(() => run(typed(30_000), 10_000)).toThrow(); // more typing than time
    expect(() => run(typed(3_000), 3_000)).toThrow(); // too fast
    expect(() => run(typed(30_000).slice(5), 30_000)).toThrow(); // text not finished
    expect(() => run([...typed(30_000)].reverse(), 30_000)).toThrow(); // time runs backwards
    const robot = typed(30_000).map((_, i, all) => [((i + 1) * 30_000) / all.length, 1]);
    expect(() => run(robot, 30_000)).toThrow(); // every pause the same
    for (const bad of [undefined, "x", [], [null], [["1", 1]]]) {
      expect(() => run(bad, 30_000)).toThrow();
    }
  });

  it("counts each start once, and not after ten minutes", () => {
    run(typed(30_000), 30_000);
    expect(() => finishAttempt("u1", typed(30_000), START + 40_000)).toThrow("already saved");
    expect(() => run(typed(30_000), 11 * 60_000)).toThrow("took too long");
  });
});
