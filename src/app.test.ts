import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "./app.js";

const sign = (payload: object, secret = "test-secret", options: jwt.SignOptions = {}) =>
  jwt.sign(payload, secret, { expiresIn: "1h", ...options });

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

describe("GET /api/auth/me", () => {
  it("returns 401 without a token", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: "Authentication required" });
  });

  it("returns 401 for a token signed with the wrong secret", async () => {
    const token = sign({ sub: "u1", email: "a@b.c" }, "wrong-secret");
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Invalid or expired token");
  });

  it("returns 401 for an expired token", async () => {
    const token = sign({ sub: "u1", email: "a@b.c" }, "test-secret", { expiresIn: -10 });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("returns 401 for a token missing required claims", async () => {
    const token = sign({ email: "a@b.c" });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("returns the user for a valid token", async () => {
    const token = sign({ sub: "u1", email: "a@b.c" });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { user: { id: "u1", email: "a@b.c" } } });
  });
});

describe("errors", () => {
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
