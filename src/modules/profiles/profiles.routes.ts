import { Router, type RequestHandler } from "express";
import { ok } from "../../utils/http.js";
import { limitPerMinute } from "../../utils/rateLimit.js";
import { optionalAuth, requireAccount, requireAuth } from "../auth/auth.middleware.js";
import { parseHandle } from "./handle.js";
import {
  addFriend,
  deleteProfile,
  ownProfile,
  publicProfile,
  removeFriend,
  saveHandle,
} from "./profiles.repository.js";

const router = Router();
const account: RequestHandler[] = [requireAuth, requireAccount, limitPerMinute(60)];
const handleIn = (body: unknown) => parseHandle((body as { handle?: unknown } | undefined)?.handle);

/** GET /api/profiles/me — your stats, badges and friends. */
router.get("/me", ...account, async (req, res) => {
  res.json(ok(await ownProfile(req.user!.id)));
});

/** PUT /api/profiles/me — body { handle }. Makes the profile public. */
router.put("/me", ...account, async (req, res) => {
  await saveHandle(req.user!, handleIn(req.body));
  res.json(ok(await ownProfile(req.user!.id)));
});

/** DELETE /api/profiles/me — makes the profile private and removes friends. */
router.delete("/me", ...account, async (req, res) => {
  await deleteProfile(req.user!.id);
  res.json(ok(await ownProfile(req.user!.id)));
});

/** POST /api/profiles/friends — body { handle }. Asks, or accepts. */
router.post("/friends", ...account, limitPerMinute(20), async (req, res) => {
  await addFriend(req.user!.id, handleIn(req.body));
  res.json(ok(await ownProfile(req.user!.id)));
});

/** DELETE /api/profiles/friends/:handle — unfriend, decline or take back. */
router.delete("/friends/:handle", ...account, async (req, res) => {
  await removeFriend(req.user!.id, parseHandle(req.params.handle));
  res.json(ok(await ownProfile(req.user!.id)));
});

/** GET /api/profiles/:handle — anyone can look, signed in or not. */
router.get("/:handle", optionalAuth, limitPerMinute(60), async (req, res) => {
  res.json(ok(await publicProfile(parseHandle(req.params.handle), req.user?.id)));
});

export default router;
