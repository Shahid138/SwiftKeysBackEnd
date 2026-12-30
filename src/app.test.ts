import { Prisma } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import app from "./app.js";
import { saveHandle } from "./modules/profiles/profiles.repository.js";
import { recentRaces, type RecentRace } from "./modules/races/races.repository.js";

const USER = { id: "u1", name: "Sam", isGuest: false };
const GUEST = { id: "g1", name: "Guest", isGuest: true };
const BOARD = { top: [], players: 0, you: null };
const RACE: RecentRace = { id: "r1", date: 1, against: ["Kim"], place: 1, players: 2, wpm: 60 };

vi.mock("./modules/auth/verifyToken.js", () => ({
  verifyToken: async (token: string) =>
    token === "good" ? USER : token === "guest" ? GUEST : null,
}));
vi.mock("./modules/daily/daily.repository.js", () => ({
  leaderboard: vi.fn(async () => BOARD),
  saveScore: vi.fn(async () => {}),
}));
vi.mock("./modules/results/results.repository.js", () => ({
  syncResults: vi.fn(async () => ({ results: [], days: {}, clearedAt: null, cursor: 1 })),
}));
vi.mock("./modules/profiles/profiles.repository.js", () => ({
  ownProfile: vi.fn(async () => ({ handle: "sam" })),
  publicProfile: vi.fn(async (handle: string, viewer?: string) => ({ handle, viewer })),
  saveHandle: vi.fn(async () => {}),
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

describe("daily challenge", () => {
  it("shows the text and leaderboard signed out, or with a token that has run out", async () => {
    const res = await request(app).get("/api/daily");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ words: { length: 30 }, board: BOARD });
    expect((await request(app).get("/api/daily").set("Authorization", "Bearer bad")).status).toBe(
      200
    );
  });

  it("gives the same text to someone who starts a run", async () => {
    const { body: today } = await request(app).get("/api/daily");
    const res = await request(app).post("/api/daily/start").set("Authorization", "Bearer good");
    expect(res.body.data).toEqual({ day: today.data.day, words: today.data.words });
  });

  it("refuses a run that was made up", async () => {
    await request(app).post("/api/daily/start").set("Authorization", "Bearer good");
    const res = await request(app)
      .post("/api/daily/finish")
      .set("Authorization", "Bearer good")
      .send({ keys: [[100, 1]] });
    expect(res.status).toBe(400);
  });
});

describe.each(["/api/daily/start", "/api/daily/finish", "/api/results/sync"])("POST %s", (path) => {
  it("needs an account", async () => {
    expect((await request(app).post(path)).status).toBe(401);
    const res = await request(app).post(path).set("Authorization", "Bearer guest");
    expect(res.status).toBe(403);
    expect(res.body.message).toBe("Create an account to save this.");
  });
});

describe("profiles", () => {
  it("shows a public profile to anyone, whatever the case of the handle", async () => {
    const res = await request(app).get("/api/profiles/Sam_1");
    expect(res.body.data).toEqual({ handle: "sam_1" });
  });

  it.each(["ab", "with space", "admin", 7, undefined])("refuses the handle %j", async (handle) => {
    const res = await request(app)
      .put("/api/profiles/me")
      .set("Authorization", "Bearer good")
      .send({ handle });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(saveHandle).not.toHaveBeenCalled();
  });

  it("saves a handle, but not for guests", async () => {
    const put = (token: string) =>
      request(app)
        .put("/api/profiles/me")
        .set("Authorization", `Bearer ${token}`)
        .send({ handle: " Sam " });
    expect((await put("guest")).status).toBe(403);
    expect((await put("good")).status).toBe(200);
    expect(saveHandle).toHaveBeenCalledExactlyOnceWith(USER, "sam");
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
