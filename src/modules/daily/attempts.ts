import { HttpError } from "../../utils/http.js";
import { dailyWords, dayOf } from "./dailyText.js";

/** Same as the countdown in the frontend. The clock starts after it. */
export const COUNTDOWN_MS = 2400;
/** How much slower than the player's own clock the server may be before its clock counts. */
const NETWORK_ALLOWANCE_MS = 2000;
const EXPIRES_MS = 10 * 60_000;
const MAX_WPM = 300;
/** Extra keys for typos. Far more than anyone needs. */
const MAX_KEYS = 3000;
/** Spread of the pauses between keys, compared with their average. People are above 0.3. */
const MIN_RHYTHM_SPREAD = 0.1;

const REFUSED = "We could not accept this run. Start a new one and try again.";

export interface Score {
  day: string;
  wpm: number;
  accuracy: number;
}

/** Running attempts, one per person. Lost on a restart, like race rooms. */
const attempts = new Map<string, { day: string; startedAt: number }>();

export function startAttempt(userId: string, now = Date.now()) {
  for (const [id, a] of attempts) if (now - a.startedAt > EXPIRES_MS) attempts.delete(id);
  const day = dayOf(now);
  attempts.set(userId, { day, startedAt: now });
  return { day, words: dailyWords(day) };
}

/** One key press: milliseconds since the start, and whether it was right (1) or wrong (0). */
type Key = [time: number, ok: 0 | 1];

function parseKeys(value: unknown): Key[] {
  const valid =
    Array.isArray(value) &&
    value.length <= MAX_KEYS &&
    value.every(
      (k, i) =>
        Array.isArray(k) &&
        Number.isFinite(k[0]) &&
        k[0] >= (i ? value[i - 1][0] : 0) &&
        (k[1] === 0 || k[1] === 1)
    );
  if (!valid) throw HttpError.badRequest(REFUSED);
  return value as Key[];
}

function rhythmSpread(keys: Key[]): number {
  const gaps = keys.slice(1).map(([t], i) => t - keys[i][0]);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const variance = gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length;
  return mean > 0 ? Math.sqrt(variance) / mean : 0;
}

/**
 * Works out the score from the key presses. The player's clock is used as long
 * as the server's clock agrees, so a claimed time can gain at most the network
 * allowance. This stops made-up scores, not a program that types like a person.
 */
export function finishAttempt(userId: string, rawKeys: unknown, now = Date.now()): Score {
  const attempt = attempts.get(userId);
  if (!attempt || now - attempt.startedAt > EXPIRES_MS) {
    throw HttpError.badRequest("This run took too long or was already saved. Start a new one.");
  }
  attempts.delete(userId);

  const keys = parseKeys(rawKeys);
  const length = dailyWords(attempt.day).join(" ").length;
  const right = keys.filter(([, ok]) => ok).length;
  if (right < length) throw HttpError.badRequest(REFUSED);

  const claimed = keys[keys.length - 1][0];
  const elapsed = now - attempt.startedAt - COUNTDOWN_MS;
  if (claimed > elapsed + 500) throw HttpError.badRequest(REFUSED); // typed longer than there was time
  const ms = Math.max(claimed, elapsed - NETWORK_ALLOWANCE_MS);
  const wpm = length / 5 / (ms / 60_000);
  if (!(wpm <= MAX_WPM) || rhythmSpread(keys) < MIN_RHYTHM_SPREAD) {
    throw HttpError.badRequest(REFUSED);
  }
  const round1 = (n: number) => Math.round(n * 10) / 10;
  return { day: attempt.day, wpm: round1(wpm), accuracy: round1((right / keys.length) * 100) };
}
