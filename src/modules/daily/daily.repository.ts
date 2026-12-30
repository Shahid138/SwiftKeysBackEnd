import { prisma } from "../../config/prisma.js";
import type { AuthUser } from "../../types/global.js";
import { upsertUser } from "../users/users.repository.js";
import type { Score } from "./attempts.js";

const BOARD_SIZE = 20;

/** Saves a score if it is the person's best of the day. */
export async function saveScore(user: AuthUser, { day, wpm, accuracy }: Score): Promise<void> {
  const score = { wpm, accuracy, achievedAt: new Date() };
  await prisma.$transaction([
    upsertUser(user),
    prisma.dailyResult.createMany({
      data: [{ day, userId: user.id, ...score }],
      skipDuplicates: true,
    }),
    prisma.dailyResult.updateMany({
      where: { day, userId: user.id, wpm: { lt: wpm } },
      data: score,
    }),
  ]);
}

/** The best of the day. Shows names only, never account ids. */
export async function leaderboard(day: string, userId?: string) {
  const [rows, players, mine] = await Promise.all([
    prisma.dailyResult.findMany({
      where: { day },
      orderBy: [{ wpm: "desc" }, { achievedAt: "asc" }],
      take: BOARD_SIZE,
      include: { user: true },
    }),
    prisma.dailyResult.count({ where: { day } }),
    userId ? prisma.dailyResult.findUnique({ where: { day_userId: { day, userId } } }) : null,
  ]);
  // Equal speeds: whoever was first is ahead, the same as in the list.
  const ahead =
    mine &&
    (await prisma.dailyResult.count({
      where: {
        day,
        OR: [{ wpm: { gt: mine.wpm } }, { wpm: mine.wpm, achievedAt: { lt: mine.achievedAt } }],
      },
    }));
  return {
    top: rows.map((r) => ({
      name: r.user.name,
      wpm: r.wpm,
      accuracy: r.accuracy,
      you: r.userId === userId,
    })),
    players,
    you: mine && { rank: ahead! + 1, wpm: mine.wpm, accuracy: mine.accuracy },
  };
}
