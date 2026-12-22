import type { ErrorRequestHandler, RequestHandler } from "express";
import { isDatabaseDown } from "../config/prisma.js";
import { fail, HttpError } from "../utils/http.js";

/** Catches requests that matched no route. Register after all routes. */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(HttpError.notFound());
};

/**
 * Turns thrown errors into JSON responses. Register last.
 * Expected errors (HttpError) keep their status and message; anything else is
 * logged and reported as a generic 500 so internal details never leak.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json(fail(err.message));
    return;
  }

  // Malformed JSON bodies from express.json()
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json(fail("Invalid JSON body"));
    return;
  }

  if (isDatabaseDown(err)) {
    console.error("Database not reachable:", err.message);
    res.status(503).json(fail("The database is not answering. Try again in a moment."));
    return;
  }

  console.error("Unhandled error:", err);
  res.status(500).json(fail("Internal server error"));
};
