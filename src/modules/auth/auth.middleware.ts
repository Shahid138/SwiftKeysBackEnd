import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { HttpError } from "../../utils/http.js";
import type { AuthUser } from "../../types/global.js";

/** Reads `Authorization: Bearer <token>` and returns the token, if any. */
function bearerToken(header: string | undefined): string | null {
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

/** Verifies the token and returns the user it belongs to, or null if invalid. */
function verifyToken(token: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload === "string" || typeof payload.sub !== "string") return null;
    if (typeof payload.email !== "string") return null;
    return { id: payload.sub, email: payload.email };
  } catch {
    return null; // expired, malformed or wrongly signed
  }
}

/** Rejects the request with 401 unless it carries a valid JWT; sets `req.user`. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const token = bearerToken(req.headers.authorization);
  if (!token) throw HttpError.unauthorized();

  const user = verifyToken(token);
  if (!user) throw HttpError.unauthorized("Invalid or expired token");

  req.user = user;
  next();
};
