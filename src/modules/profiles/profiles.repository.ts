import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import type { AuthUser } from "../../types/global.js";
import { HttpError } from "../../utils/http.js";
import { upsertUser } from "../users/users.repository.js";
import { badgesFor, longestStreak, type Badge, type ProfileStats } from "./badges.js";

const MAX_FRIENDS = 100;
const WEEK_MS = 7 * 24 * 60 * 60_000;
/** Shorter runs say little about speed. */
const MIN_SPEED_SECONDS = 15;

export type Relation = "you" | "friends" | "sent" | "received" | "none";

export interface PublicProfile {
  handle: string;
  name: string;
  joined: number;
  stats: ProfileStats;
  badges: Badge[];
}

export interface Friend {
  handle: string;
  name: string;
  bestWpm: number;
  /** Tests in the last 7 days. */
  week: number;
}

/** Everything the profile page of the signed-in person shows. */
export interface OwnProfile {
  /** Null until they pick a handle, which makes the profile public. */
  handle: string | null;
  stats: ProfileStats;
  badges: Badge[];
  friends: Friend[];
  received: { handle: string; name: string }[];
  sent: { handle: string; name: string }[];
}

/** One row per pair of people, whoever asked. */
const pair = (a: string, b: string) =>
  a < b ? { userAId: a, userBId: b } : { userAId: b, userBId: a };

const withUser = (userId: string) => ({ OR: [{ userAId: userId }, { userBId: userId }] });

async function statsOf(userId: string): Promise<ProfileStats> {
  const [totals, best, spotless, days, races, wins, dailies] = await Promise.all([
    prisma.testResult.aggregate({ where: { userId }, _count: true, _sum: { duration: true } }),
    prisma.testResult.aggregate({
      where: { userId, duration: { gte: MIN_SPEED_SECONDS } },
      _max: { wpm: true },
    }),
    prisma.testResult.findFirst({
      where: { userId, accuracy: 100, duration: { gte: 30 } },
      select: { id: true },
    }),
    prisma.testResult.findMany({ where: { userId }, distinct: ["day"], select: { day: true } }),
    prisma.raceResult.count({ where: { userId } }),
    prisma.raceResult.count({ where: { userId, place: 1 } }),
    prisma.dailyResult.count({ where: { userId } }),
  ]);
  return {
    tests: totals._count,
    seconds: Math.round(totals._sum.duration ?? 0),
    bestWpm: Math.round(best._max.wpm ?? 0),
    spotless: spotless !== null,
    longestStreak: longestStreak(days.map((d) => d.day)),
    races,
    wins,
    dailies,
  };
}

async function findProfile(handle: string) {
  const profile = await prisma.profile.findUnique({ where: { handle }, include: { user: true } });
  if (!profile) throw HttpError.notFound("There is no profile with this handle.");
  return profile;
}

export async function ownProfile(userId: string): Promise<OwnProfile> {
  const [profile, stats, links] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    statsOf(userId),
    prisma.friendship.findMany({ where: withUser(userId) }),
  ]);
  const ids = links.map((l) => (l.userAId === userId ? l.userBId : l.userAId));
  const [profiles, bests, weeks] = ids.length
    ? await Promise.all([
        prisma.profile.findMany({ where: { userId: { in: ids } }, include: { user: true } }),
        prisma.testResult.groupBy({
          by: ["userId"],
          where: { userId: { in: ids }, duration: { gte: MIN_SPEED_SECONDS } },
          _max: { wpm: true },
        }),
        prisma.testResult.groupBy({
          by: ["userId"],
          where: { userId: { in: ids }, date: { gte: new Date(Date.now() - WEEK_MS) } },
          _count: true,
        }),
      ])
    : [[], [], []];

  const own: OwnProfile = {
    handle: profile?.handle ?? null,
    stats,
    badges: badgesFor(stats),
    friends: [],
    received: [],
    sent: [],
  };
  for (const link of links) {
    const id = link.userAId === userId ? link.userBId : link.userAId;
    const other = profiles.find((p) => p.userId === id);
    if (!other) continue;
    const person = { handle: other.handle, name: other.user.name };
    if (!link.acceptedAt) {
      (link.requestedById === userId ? own.sent : own.received).push(person);
      continue;
    }
    own.friends.push({
      ...person,
      bestWpm: Math.round(bests.find((b) => b.userId === id)?._max.wpm ?? 0),
      week: weeks.find((w) => w.userId === id)?._count ?? 0,
    });
  }
  own.friends.sort((a, b) => b.bestWpm - a.bestWpm);
  return own;
}

/** Makes the profile public, or changes its address. */
export async function saveHandle(user: AuthUser, handle: string): Promise<void> {
  try {
    await prisma.$transaction([
      upsertUser(user),
      prisma.profile.upsert({
        where: { userId: user.id },
        create: { userId: user.id, handle },
        update: { handle },
      }),
    ]);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw HttpError.conflict("That handle is taken. Try another.");
    }
    throw err;
  }
}

/** Makes the profile private again. Friends know each other by handle, so those go too. */
export async function deleteProfile(userId: string): Promise<void> {
  await prisma.$transaction([
    prisma.friendship.deleteMany({ where: withUser(userId) }),
    prisma.profile.deleteMany({ where: { userId } }),
  ]);
}

/** A profile as others see it. Never includes the account id or email address. */
export async function publicProfile(
  handle: string,
  viewerId?: string
): Promise<{ profile: PublicProfile; relation: Relation | null }> {
  const { userId, user } = await findProfile(handle);
  const [stats, link] = await Promise.all([
    statsOf(userId),
    viewerId && viewerId !== userId
      ? prisma.friendship.findUnique({ where: { userAId_userBId: pair(viewerId, userId) } })
      : null,
  ]);
  const relation = !viewerId
    ? null
    : viewerId === userId
      ? "you"
      : !link
        ? "none"
        : link.acceptedAt
          ? "friends"
          : link.requestedById === viewerId
            ? "sent"
            : "received";
  return {
    profile: {
      handle,
      name: user.name,
      joined: user.createdAt.getTime(),
      stats,
      badges: badgesFor(stats),
    },
    relation,
  };
}

/** Asks someone to be friends, or accepts if they asked first. */
export async function addFriend(userId: string, handle: string): Promise<void> {
  const [mine, other, count] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    findProfile(handle),
    prisma.friendship.count({ where: withUser(userId) }),
  ]);
  if (!mine) throw HttpError.badRequest("Pick a handle first, so your friend can see who asks.");
  if (other.userId === userId) throw HttpError.badRequest("That is your own handle.");

  const key = pair(userId, other.userId);
  const accepted = await prisma.friendship.updateMany({
    where: { ...key, requestedById: other.userId, acceptedAt: null },
    data: { acceptedAt: new Date() },
  });
  if (accepted.count) return;
  if (count >= MAX_FRIENDS) {
    throw HttpError.badRequest(`You can have up to ${MAX_FRIENDS} friends and requests.`);
  }
  await prisma.friendship.createMany({
    data: [{ ...key, requestedById: userId }],
    skipDuplicates: true, // asked already
  });
}

/** Ends a friendship, declines a request or takes one back. */
export async function removeFriend(userId: string, handle: string): Promise<void> {
  const other = await findProfile(handle);
  await prisma.friendship.deleteMany({ where: pair(userId, other.userId) });
}
