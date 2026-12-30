export interface ProfileStats {
  tests: number;
  /** Seconds spent typing. */
  seconds: number;
  /** Best speed in a run of at least 15 seconds. */
  bestWpm: number;
  /** Has a run of at least 30 seconds without a mistake. */
  spotless: boolean;
  longestStreak: number;
  races: number;
  wins: number;
  dailies: number;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  earned: boolean;
}

type Rule = [id: string, name: string, description: string, earned: (s: ProfileStats) => boolean];

const RULES: Rule[] = [
  ["first-test", "First keys", "Finish a test", (s) => s.tests >= 1],
  ["tests-100", "Hundred up", "Finish 100 tests", (s) => s.tests >= 100],
  ["hour", "Full hour", "Type for an hour in total", (s) => s.seconds >= 3600],
  ["wpm-50", "Quick", "Reach 50 wpm", (s) => s.bestWpm >= 50],
  ["wpm-75", "Fast", "Reach 75 wpm", (s) => s.bestWpm >= 75],
  ["wpm-100", "Lightning", "Reach 100 wpm", (s) => s.bestWpm >= 100],
  ["spotless", "Spotless", "Type 30 seconds without a mistake", (s) => s.spotless],
  ["streak-7", "Full week", "Type 7 days in a row", (s) => s.longestStreak >= 7],
  ["streak-30", "Full month", "Type 30 days in a row", (s) => s.longestStreak >= 30],
  ["win", "Winner", "Win a race", (s) => s.wins >= 1],
  ["daily-7", "Regular", "Play 7 daily challenges", (s) => s.dailies >= 7],
];

export const badgesFor = (stats: ProfileStats): Badge[] =>
  RULES.map(([id, name, description, earned]) => ({
    id,
    name,
    description,
    earned: earned(stats),
  }));

const DAY_MS = 24 * 60 * 60_000;

/** The most days in a row. Days look like "2026-12-30", in any order. */
export function longestStreak(days: string[]): number {
  let longest = 0;
  let run = 0;
  let previous = NaN;
  for (const day of [...new Set(days)].sort()) {
    const at = Date.parse(day);
    run = at - previous === DAY_MS ? run + 1 : 1;
    previous = at;
    longest = Math.max(longest, run);
  }
  return longest;
}
