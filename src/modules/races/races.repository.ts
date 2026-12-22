import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import type { FinishedRace } from "./raceRoom.js";

const RECENT_LIMIT = 10;

/** Matches RecentRace in the frontend. */
export interface RecentRace {
  id: string;
  date: number;
  against: string[];
  place: number;
  players: number;
  wpm: number;
}

const RETRY_DELAYS_MS = [2_000, 10_000, 30_000];

/** Saves a race, trying again for a while when the database is not answering. */
export async function saveRace(
  race: FinishedRace,
  insert: typeof insertRace = insertRace
): Promise<void> {
  const id = randomUUID(); // the same every time, so a retry can't save it twice
  for (const delay of [...RETRY_DELAYS_MS, null]) {
    try {
      return await insert(id, race);
    } catch (err) {
      const alreadySaved =
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
      if (alreadySaved) return;
      if (delay === null) throw err;
      console.warn(`Could not save a race, trying again in ${delay / 1000}s`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

async function insertRace(id: string, { results, ...race }: FinishedRace): Promise<void> {
  await prisma.$transaction([
    ...results.map(({ user: { id, name, isGuest } }) =>
      prisma.user.upsert({
        where: { id },
        create: { id, name, isGuest },
        update: { name, isGuest },
      })
    ),
    prisma.race.create({
      data: {
        id,
        ...race,
        results: {
          create: results.map(({ user, place, wpm, stats }) => ({
            userId: user.id,
            place,
            wpm,
            ...stats,
          })),
        },
      },
    }),
  ]);
}

/** The races this person finished, newest first. */
export async function recentRaces(userId: string): Promise<RecentRace[]> {
  const rows = await prisma.raceResult.findMany({
    where: { userId, place: { not: null } },
    orderBy: { race: { finishedAt: "desc" } },
    take: RECENT_LIMIT,
    include: { race: { include: { results: { include: { user: true } } } } },
  });
  return rows.map(({ race, place, wpm }) => ({
    id: race.id,
    date: race.finishedAt.getTime(),
    against: race.results.filter((r) => r.userId !== userId).map((r) => r.user.name),
    place: place!,
    players: race.results.length,
    wpm,
  }));
}
