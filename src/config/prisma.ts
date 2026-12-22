import { Prisma, PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();

/** Prisma's codes for a database that can't be reached, timed out or closed the connection. */
const DOWN_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"]);

/** Whether an error means the database is down, for example a paused Supabase project. */
export function isDatabaseDown(err: unknown): err is Error {
  return (
    err instanceof Prisma.PrismaClientInitializationError ||
    (err instanceof Prisma.PrismaClientKnownRequestError && DOWN_CODES.has(err.code))
  );
}
