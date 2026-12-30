import { describe, expect, it } from "vitest";
import { MAX_BATCH, parseSync } from "./parseSync.js";

const TEST = {
  id: "run-1",
  date: Date.UTC(2026, 11, 1),
  day: "2026-12-01",
  configKey: "time-30-",
  label: "time 30s",
  wpm: 60.5,
  raw: 62,
  accuracy: 97.1,
  consistency: 80,
  duration: 30,
  chars: { correct: 150, incorrect: 2, extra: 0, missed: 0 },
  keys: { a: { hits: 10, misses: 1 } },
};
const parse = (patch: object) => parseSync({ results: [{ ...TEST, ...patch }] }).results[0];

describe("parseSync", () => {
  it("reads a test and drops unknown fields", () => {
    expect(parse({ userId: "someone-else" })).toEqual({ ...TEST, date: new Date(TEST.date) });
    expect(parse({ keys: undefined })).not.toHaveProperty("keys");
  });

  it("reads the cursor and the delete time", () => {
    expect(parseSync({ results: [], since: 5, clearBefore: 7 })).toEqual({
      results: [],
      since: new Date(5),
      clearBefore: new Date(7),
    });
    expect(parseSync({ results: [] })).toMatchObject({ since: null, clearBefore: null });
  });

  it.each([
    { wpm: -1 },
    { wpm: NaN },
    { wpm: "60" },
    { accuracy: 101 },
    { id: "" },
    { id: "x".repeat(81) },
    { day: "yesterday" },
    { date: Date.now() * 2 },
    { chars: null },
    { chars: { correct: 1 } },
    { keys: { a: 1 } },
    { keys: { "a very long key": { hits: 1, misses: 1 } } },
  ])("leaves out a test with %j and keeps the rest", (patch) => {
    const { results } = parseSync({ results: [{ ...TEST, ...patch }, TEST] });
    expect(results).toHaveLength(1);
    expect(results[0].wpm).toBe(TEST.wpm);
  });

  it("refuses anything that is not a request", () => {
    for (const body of [undefined, null, [], {}, { results: "x" }]) {
      expect(() => parseSync(body)).toThrow("Invalid");
    }
    expect(() => parseSync({ results: Array(MAX_BATCH + 1).fill(TEST) })).toThrow("Invalid");
  });
});
