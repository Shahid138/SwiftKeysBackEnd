import { expect, it } from "vitest";
import { badgesFor, longestStreak, type ProfileStats } from "./badges.js";

const NONE: ProfileStats = {
  tests: 0,
  seconds: 0,
  bestWpm: 0,
  spotless: false,
  longestStreak: 0,
  races: 0,
  wins: 0,
  dailies: 0,
};
const earned = (stats: Partial<ProfileStats>) =>
  badgesFor({ ...NONE, ...stats })
    .filter((b) => b.earned)
    .map((b) => b.id);

it("gives badges only for what was reached", () => {
  expect(earned({})).toEqual([]);
  expect(earned({ tests: 1, bestWpm: 75 })).toEqual(["first-test", "wpm-50", "wpm-75"]);
  expect(earned({ wins: 1, dailies: 7, spotless: true })).toEqual(["spotless", "win", "daily-7"]);
});

it("finds the longest streak, in any order and across months", () => {
  expect(longestStreak([])).toBe(0);
  expect(longestStreak(["2026-03-01", "2026-02-27", "2026-02-28", "2026-03-04"])).toBe(3);
  expect(longestStreak(["2026-12-31", "2026-12-31", "2027-01-01"])).toBe(2);
});
