import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { errorHandler } from "../middleware/error.js";
import { limitPerMinute, RateLimiter } from "./rateLimit.js";

describe("RateLimiter", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("allows the limit, says how long to wait, then starts over", () => {
    const limiter = new RateLimiter(2, 10_000);
    expect([limiter.take("a"), limiter.take("a")]).toEqual([0, 0]);
    vi.advanceTimersByTime(4000);
    expect(limiter.take("a")).toBe(6);
    vi.advanceTimersByTime(6000);
    expect(limiter.take("a")).toBe(0);
  });

  it("counts each key by itself", () => {
    const limiter = new RateLimiter(1, 10_000);
    limiter.take("a");
    expect(limiter.take("b")).toBe(0);
  });
});

it("answers 429 with a message", async () => {
  const app = express();
  app.get("/", limitPerMinute(1), (_req, res) => void res.json({}));
  app.use(errorHandler);
  expect((await request(app).get("/")).status).toBe(200);
  const res = await request(app).get("/");
  expect(res.status).toBe(429);
  expect(res.body.message).toBe("That was a lot at once. Wait a minute and try again.");
  expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
});

it("does not treat everyone behind an unknown proxy as one person", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const app = express();
  app.get("/", limitPerMinute(1), (_req, res) => void res.json({}));
  const visit = () => request(app).get("/").set("X-Forwarded-For", "203.0.113.7, 10.0.0.1");
  await visit();
  expect((await visit()).status).toBe(200);
  expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("(here: 2)"));
});
