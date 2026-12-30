import { Router } from "express";
import { ok } from "../../utils/http.js";
import { limitPerMinute } from "../../utils/rateLimit.js";
import { requireAccount, requireAuth } from "../auth/auth.middleware.js";
import { parseSync } from "./parseSync.js";
import { syncResults } from "./results.repository.js";

const router = Router();

/** POST /api/results/sync — upload new tests and get the ones from other devices. */
router.post("/sync", requireAuth, requireAccount, limitPerMinute(120), async (req, res) => {
  res.json(ok(await syncResults(req.user!, parseSync(req.body))));
});

export default router;
