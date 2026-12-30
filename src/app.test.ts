import { Prisma } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import app from "./app.js";
import { recentRaces, type RecentRace } from "./modules/races/races.repository.js";

const USER = { id: "u1", name: "Sam", isGuest: false };
const GUEST = { id: "g1", name: "Guest", isGuest: true };
const RACE: RecentRace = { id: "r1", date: 1, against: ["Kim"], place: 1, players: 2, wpm: 60 };

vi.mock("./modules/auth/verifyToken.js", () => ({
  verifyToken: async (token: string) =>
    token === "good" ? USER : token === "guest" ? GUEST : null,
}));
vi.mock("./modules/results/results.repository.js", () => ({
  syncResults: vi.fn(async () => ({ results: [], days: {}, clearedAt: null, cursor: 1 })),
}));
vi.mock("./modules/races/races.repository.js", () => ({
  recentRaces: vi.fn(async () => [RACE]),
}));

describe("GET /health", () => {
  it("reports ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { status: "ok" } });
  });
});

describe("GET /api/words", () => {
  it("returns the requested number of words", async () => {
    const res = await request(app).get("/api/words?count=30");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.count).toBe(30);
    expect(res.body.data.words).toHaveLength(30);
  });

  it.each(["7", "abc", ""])("rejects count=%j with 400", async (count) => {
    const res = await request(app).get(`/api/words?count=${count}`);
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Invalid word count/);
  });
});

describe.each(["/api/auth/me", "/api/races/recent"])("GET %s", (path) => {
  it("returns 401 without a token", async () => {
    const res = await request(app).get(path);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: "Authentication required" });
  });

  it("returns 401 for a token Firebase does not accept", async () => {
    const res = await request(app).get(path).set("Authorization", "Bearer bad");
    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Invalid or expired token");
  });
});

describe("signed in", () => {
  it("returns the user", async () => {
    const res = await request(app).get("/api/auth/me").set("Authorization", "Bearer good");
    expect(res.body).toEqual({ success: true, data: { user: USER } });
  });

  it("returns their recent races", async () => {
    const res = await request(app).get("/api/races/recent").set("Authorization", "Bearer good");
    expect(res.body).toEqual({ success: true, data: { races: [RACE] } });
  });
});

describe.each(["/api/results/sync"])("POST %s", (path) => {
  it("needs an account", async () => {
    expect((await request(app).post(path)).status).toBe(401);
    const res = await request(app).post(path).set("Authorization", "Bearer guest");
    expect(res.status).toBe(403);
    expect(res.body.message).toBe("Create an account to save this.");
  });
});

describe("errors", () => {
  it("returns 503 with a message when the database is down", async () => {
    const down = new Prisma.PrismaClientInitializationError("secret-host refused", "5.9.1");
    vi.mocked(recentRaces).mockRejectedValueOnce(down);
    const res = await request(app).get("/api/races/recent").set("Authorization", "Bearer good");
    expect(res.status).toBe(503);
    expect(res.body.message).toBe("The database is not answering. Try again in a moment.");
  });

  it("returns 404 JSON for unknown routes", async () => {
    const res = await request(app).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: "Route not found" });
  });

  it("returns 400 for malformed JSON bodies", async () => {
    const res = await request(app)
      .post("/api/words")
      .set("Content-Type", "application/json")
      .send("{bad json");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: "Invalid JSON body" });
  });
});
