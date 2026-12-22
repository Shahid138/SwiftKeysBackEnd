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

export async function saveRace({ results, ...race }: FinishedRace): Promise<void> {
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
