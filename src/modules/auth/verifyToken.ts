import { initializeApp } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { env } from "../../config/env.js";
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

/** The person a Firebase ID token belongs to, or null if it is not valid. */
export async function verifyToken(token: string): Promise<AuthUser | null> {
  try {
    return toAuthUser(await auth.verifyIdToken(token));
  } catch {
    return null; // expired, malformed or from another project
  }
}
