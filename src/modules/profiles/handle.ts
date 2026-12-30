import { HttpError } from "../../utils/http.js";

/** Names that would look official. */
const RESERVED = ["admin", "administrator", "moderator", "official", "support", "swiftkeys"];

/** The name in a profile's address. Checked again in the frontend, for quick hints. */
export function parseHandle(value: unknown): string {
  const handle = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
    throw HttpError.badRequest("Use 3 to 20 letters, numbers or underscores.");
  }
  if (RESERVED.includes(handle)) throw HttpError.conflict("That handle is taken. Try another.");
  return handle;
}
