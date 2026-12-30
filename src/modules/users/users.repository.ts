import { prisma } from "../../config/prisma.js";
import type { AuthUser } from "../../types/global.js";

/** Everything saved belongs to a user row, so put this first in the transaction. */
export const upsertUser = ({ id, name, isGuest }: AuthUser) =>
  prisma.user.upsert({
    where: { id },
    create: { id, name, isGuest },
    update: { name, isGuest },
  });
