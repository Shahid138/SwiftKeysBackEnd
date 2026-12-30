import { prisma } from "../../config/prisma.js";
import type { AuthUser } from "../../types/global.js";
import { upsertUser } from "../users/users.repository.js";
import type { SyncRequest } from "./parseSync.js";

/** As many as a device keeps: HISTORY_LIMIT in the frontend. */
const HISTORY_LIMIT = 1000;
/** Look back a little further than asked, for tests that were being saved at that moment. */
const OVERLAP_MS = 60_000;

/** Saves a device's new tests and returns what it has not seen yet. Safe to repeat. */
export async function syncResults(user: AuthUser, { results, since, clearBefore }: SyncRequest) {
  const now = new Date();
  const userId = user.id;

  let { historyClearedAt } = await upsertUser(user);
  if (clearBefore && (!historyClearedAt || clearBefore > historyClearedAt)) {
    historyClearedAt = clearBefore;
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { historyClearedAt } }),
      prisma.testResult.deleteMany({ where: { userId, date: { lte: historyClearedAt } } }),
    ]);
  }

  // A device that was offline during a delete must not bring old tests back.
  const kept = results.filter((r) => !historyClearedAt || r.date > historyClearedAt);
  if (kept.length) {
    await prisma.testResult.createMany({
      data: kept.map((r) => ({ ...r, userId, savedAt: now })),
      skipDuplicates: true,
    });
  }

  const [rows, days] = await Promise.all([
    prisma.testResult.findMany({
      where: {
        userId,
        ...(since && { savedAt: { gte: new Date(since.getTime() - OVERLAP_MS) } }),
      },
      orderBy: { date: "desc" },
      take: HISTORY_LIMIT,
    }),
    prisma.testResult.groupBy({ by: ["day"], where: { userId }, _count: true }),
  ]);

  return {
    results: rows.map(({ userId: _user, savedAt: _saved, day: _day, keys, date, ...rest }) => ({
      ...rest,
      date: date.getTime(),
      ...(keys !== null && { keys }),
    })),
    /** Tests per day, for streaks. Covers everything, not only the results above. */
    days: Object.fromEntries(days.map((d) => [d.day, d._count])),
    clearedAt: historyClearedAt?.getTime() ?? null,
    cursor: now.getTime(),
  };
}
