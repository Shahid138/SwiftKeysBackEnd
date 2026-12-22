import { Router } from "express";
import { ok } from "../../utils/http.js";
import { requireAuth } from "../auth/auth.middleware.js";
import { recentRaces } from "./races.repository.js";

const router = Router();

/** GET /api/races/recent — the signed-in person's last races. */
router.get("/recent", requireAuth, async (req, res) => {
  res.json(ok({ races: await recentRaces(req.user!.id) }));
});

export default router;
