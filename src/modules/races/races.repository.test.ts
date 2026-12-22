import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FinishedRace } from "./raceRoom.js";
import { saveRace } from "./races.repository.js";

const RACE = { roomCode: "ABCDE", results: [] } as unknown as FinishedRace;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("tries again with the same id until the database answers", async () => {
  const insert = vi.fn(async () => {});
  insert.mockRejectedValueOnce(new Error("down")).mockRejectedValueOnce(new Error("down"));
  const saving = saveRace(RACE, insert);
  await vi.runAllTimersAsync();
  await saving;
  expect(insert).toHaveBeenCalledTimes(3);
  expect(new Set(insert.mock.calls.map((args: unknown[]) => args[0])).size).toBe(1);
});

it("gives up in the end", async () => {
  const saving = saveRace(RACE, () => Promise.reject(new Error("down")));
  const result = expect(saving).rejects.toThrow("down");
  await vi.runAllTimersAsync();
  await result;
});

it("is done when an earlier try did save the race", async () => {
  const duplicate = new Prisma.PrismaClientKnownRequestError("", {
    code: "P2002",
    clientVersion: "5.9.1",
  });
  await expect(saveRace(RACE, () => Promise.reject(duplicate))).resolves.toBeUndefined();
});
