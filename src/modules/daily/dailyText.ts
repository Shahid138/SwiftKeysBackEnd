import { WORD_CORPUS } from "../../data/wordCorpus.js";

export const DAILY_WORDS = 30;

/** Everyone's day changes at the same moment, so the leaderboard is fair. */
export const dayOf = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** Random numbers that are the same every time for the same seed (mulberry32). */
function seeded(seed: string): () => number {
  let a = 0;
  for (const char of seed) a = (Math.imul(a, 31) + char.charCodeAt(0)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** The words of one day. Nothing is stored: the date is the seed. */
export function dailyWords(day: string): string[] {
  const random = seeded(`swiftkeys-${day}`);
  const pool = [...new Set(WORD_CORPUS)];
  return Array.from(
    { length: DAILY_WORDS },
    () => pool.splice(Math.floor(random() * pool.length), 1)[0]
  );
}
