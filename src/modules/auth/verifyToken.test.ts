import type { DecodedIdToken } from "firebase-admin/auth";
import { describe, expect, it } from "vitest";
import { toAuthUser, verifyToken } from "./verifyToken.js";

const token = (fields: object, provider = "password") =>
  ({ uid: "u1", firebase: { sign_in_provider: provider }, ...fields }) as unknown as DecodedIdToken;

describe("toAuthUser", () => {
  it("uses the display name", () => {
    expect(toAuthUser(token({ name: " Sam " }))).toEqual({ id: "u1", name: "Sam", isGuest: false });
  });

  it("never shows part of an email address as a name", () => {
    expect(toAuthUser(token({ email: "secret.person@example.com" })).name).toBe("Player");
  });

  it("knows guests", () => {
    expect(toAuthUser(token({}, "anonymous"))).toEqual({ id: "u1", name: "Guest", isGuest: true });
  });
});

describe("verifyToken", () => {
  it("returns null for something that is not a token", async () => {
    expect(await verifyToken("nonsense")).toBeNull();
  });
});
