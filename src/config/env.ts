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
  JWT_SECRET: required("JWT_SECRET"),
} as const;
