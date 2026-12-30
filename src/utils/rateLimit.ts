import type { Request, RequestHandler } from "express";
import { env } from "../config/env.js";
import { HttpError } from "./http.js";

/** Counts uses per key in fixed windows. In memory, which is enough for one server. */
export class RateLimiter {
  private readonly uses = new Map<string, { count: number; resetsAt: number }>();
  private nextSweep = 0;

  constructor(
    private readonly max: number,
    private readonly windowMs: number
  ) {}

  /** Seconds to wait, or 0 if this use is allowed. */
  take(key: string): number {
    const now = Date.now();
    this.sweep(now);
    let use = this.uses.get(key);
    if (!use || use.resetsAt <= now) {
      use = { count: 0, resetsAt: now + this.windowMs };
      this.uses.set(key, use);
    }
    use.count += 1;
    return use.count <= this.max ? 0 : Math.ceil((use.resetsAt - now) / 1000);
  }

  /** Forgets old windows, so the map does not grow forever. */
  private sweep(now: number): void {
    if (now < this.nextSweep) return;
    this.nextSweep = now + this.windowMs;
    for (const [key, { resetsAt }] of this.uses) if (resetsAt <= now) this.uses.delete(key);
  }
}

let warned = false;

/**
 * The caller's address, or null when only the address of a proxy is known:
 * limiting that would treat all visitors as one person.
 */
const byAddress = (req: Request): string | null => {
  const forwarded = req.get("x-forwarded-for");
  if (forwarded && !env.TRUST_PROXY) {
    if (!warned) {
      const hops = forwarded.split(",").length;
      console.warn(`Limits per address are off. Behind a proxy, set TRUST_PROXY (here: ${hops}).`);
      warned = true;
    }
    return null;
  }
  const ip = req.ip ?? "";
  // One person can have a whole /64 of IPv6 addresses, so those count as one.
  return ip.includes(":") && !ip.includes(".") ? ip.split(":").slice(0, 4).join(":") : ip;
};

/**
 * Answers 429 after `max` requests a minute from one person. Put it after
 * requireAuth to count by account; before that it counts by address.
 */
export function limitPerMinute(max: number): RequestHandler {
  const limiter = new RateLimiter(max, 60_000);
  return (req, res, next) => {
    const key = req.user?.id ?? byAddress(req);
    const wait = key === null ? 0 : limiter.take(key);
    if (!wait) return next();
    res.set("Retry-After", String(wait));
    next(HttpError.tooMany());
  };
}
