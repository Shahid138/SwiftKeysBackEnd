import { initializeApp } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { env } from "../../config/env.js";
import { HttpError } from "../../utils/http.js";
import type { AuthUser } from "../../types/global.js";

const NAME_MAX = 20;

// Checking ID tokens only needs the project id and Google's public keys, so
// there is no service account to keep secret.
const auth = getAuth(initializeApp({ projectId: env.FIREBASE_PROJECT_ID }));

/** Never falls back to the email address, because other players see this name. */
export function toAuthUser(token: DecodedIdToken): AuthUser {
  const isGuest = token.firebase.sign_in_provider === "anonymous";
  const name = typeof token.name === "string" ? token.name.trim().slice(0, NAME_MAX) : "";
  return { id: token.uid, name: name || (isGuest ? "Guest" : "Player"), isGuest };
}

/**
 * Firebase uses one error code for a bad token and for not reaching Google, so
 * only the message tells them apart.
 */
export const isOutage = (err: unknown): boolean =>
  err instanceof Error && /^Error (while making request|fetching)/.test(err.message);

/**
 * The person a Firebase ID token belongs to, or null if it is not valid.
 * Throws a 503 when it can't be checked, so nobody is told to sign in again for that.
 */
export async function verifyToken(token: string): Promise<AuthUser | null> {
  try {
    return toAuthUser(await auth.verifyIdToken(token));
  } catch (err) {
    if (!isOutage(err)) return null; // expired, malformed or from another project
    console.error("Could not check a sign-in:", err);
    throw HttpError.unavailable("We can't check your sign-in right now. Try again in a moment.");
  }
}
