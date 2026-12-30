import type { RequestHandler } from "express";
import { HttpError } from "../../utils/http.js";
import { verifyToken } from "./verifyToken.js";

/** Reads `Authorization: Bearer <token>` and returns the token, if any. */
function bearerToken(header: string | undefined): string | null {
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

/** Rejects the request with 401 unless it carries a valid ID token; sets `req.user`. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token = bearerToken(req.headers.authorization);
  if (!token) throw HttpError.unauthorized();

  const user = await verifyToken(token);
  if (!user) throw HttpError.unauthorized("Invalid or expired token");

  req.user = user;
  next();
};

/** For routes that work signed out: sets `req.user` when there is a valid token. */
export const optionalAuth: RequestHandler = async (req, _res, next) => {
  const token = bearerToken(req.headers.authorization);
  req.user = (token && (await verifyToken(token))) || undefined;
  next();
};

/** Rejects guests with 403. Use after requireAuth. */
export const requireAccount: RequestHandler = (req, _res, next) => {
  if (req.user?.isGuest) throw HttpError.forbidden("Create an account to save this.");
  next();
};
