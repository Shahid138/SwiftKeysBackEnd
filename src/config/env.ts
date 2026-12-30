import dotenv from "dotenv";

dotenv.config({ quiet: true });

function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing environment variable: ${key}`);
  return value;
}

function requiredPort(key: string): number {
  const port = Number(required(key));
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Environment variable ${key} must be a valid port number`);
  }
  return port;
}

/** Validated configuration. Importing this fails fast if anything is missing. */
export const env = {
  PORT: requiredPort("PORT"),
  DATABASE_URL: required("DATABASE_URL"),
  FIREBASE_PROJECT_ID: required("FIREBASE_PROJECT_ID"),
  /** Proxies in front of this server. The caller's address is read from that far back. */
  TRUST_PROXY: Number(process.env.TRUST_PROXY ?? 0) || 0,
  /** Web addresses allowed to call this server. Empty in development. */
  CLIENT_ORIGINS: (process.env.CLIENT_ORIGIN ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean),
} as const;
