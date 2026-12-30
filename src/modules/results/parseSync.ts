import { HttpError } from "../../utils/http.js";

/** Same as SYNC_BATCH in the frontend. Keeps a request under Express's 100 kB limit. */
export const MAX_BATCH = 20;

export interface TestInput {
  id: string;
  date: Date;
  day: string;
  configKey: string;
  label: string;
  wpm: number;
  raw: number;
  accuracy: number;
  consistency: number;
  duration: number;
  chars: Record<string, number>;
  keys?: Record<string, { hits: number; misses: number }>;
}

export interface SyncRequest {
  results: TestInput[];
  /** The cursor from the last answer, or null for everything. */
  since: Date | null;
  /** Delete tests up to this moment first. */
  clearBefore: Date | null;
}

type Fields = Record<string, unknown>;

const isObject = (v: unknown): v is Fields =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function check(valid: boolean, name: string): asserts valid {
  if (!valid) throw HttpError.badRequest(`Invalid ${name}`);
}

function text(from: Fields, name: string, max = 80): string {
  const v = from[name];
  check(typeof v === "string" && v.length > 0 && v.length <= max, name);
  return v;
}

function number(from: Fields, name: string, max: number): number {
  const v = from[name];
  check(typeof v === "number" && v >= 0 && v <= max, name);
  return v;
}

/** Milliseconds to a date. A little into the future is fine: clocks differ. */
function moment(value: unknown, name: string): Date {
  const latest = Date.now() + 24 * 60 * 60_000;
  check(typeof value === "number" && value >= 0 && value <= latest, name);
  return new Date(value);
}

function parseTest(value: unknown): TestInput {
  check(isObject(value), "result");
  const { chars, keys } = value;
  check(isObject(chars), "chars");
  const day = text(value, "day", 10);
  check(/^\d{4}-\d{2}-\d{2}$/.test(day), "day");

  const test: TestInput = {
    id: text(value, "id"),
    date: moment(value.date, "date"),
    day,
    configKey: text(value, "configKey"),
    label: text(value, "label"),
    wpm: number(value, "wpm", 1000),
    raw: number(value, "raw", 10_000),
    accuracy: number(value, "accuracy", 100),
    consistency: number(value, "consistency", 100),
    duration: number(value, "duration", 86_400),
    chars: Object.fromEntries(
      ["correct", "incorrect", "extra", "missed"].map((name) => [name, number(chars, name, 1e6)])
    ),
  };
  if (keys !== undefined) {
    check(isObject(keys) && Object.keys(keys).length <= 100, "keys");
    test.keys = Object.fromEntries(
      Object.entries(keys).map(([key, c]) => {
        check(key.length <= 8 && isObject(c), "keys");
        return [key, { hits: number(c, "hits", 1e6), misses: number(c, "misses", 1e6) }];
      })
    );
  }
  return test;
}

/**
 * One damaged test must not keep the others from being saved, so it is left
 * out. The device still has it.
 */
function parseTests(values: unknown[]): TestInput[] {
  return values.flatMap((value) => {
    try {
      return [parseTest(value)];
    } catch (err) {
      if (err instanceof HttpError) return [];
      throw err;
    }
  });
}

/** Checks a request from a device. Only known fields get through. */
export function parseSync(body: unknown): SyncRequest {
  check(isObject(body), "request");
  const { results, since, clearBefore } = body;
  check(Array.isArray(results) && results.length <= MAX_BATCH, "results");
  return {
    results: parseTests(results),
    since: since == null ? null : moment(since, "since"),
    clearBefore: clearBefore == null ? null : moment(clearBefore, "clearBefore"),
  };
}
