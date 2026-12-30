import { Router } from "express";
import { ok } from "../../utils/http.js";
import { limitPerMinute } from "../../utils/rateLimit.js";
import { optionalAuth, requireAccount, requireAuth } from "../auth/auth.middleware.js";
import { finishAttempt, startAttempt } from "./attempts.js";
import { leaderboard, saveScore } from "./daily.repository.js";
import { dailyWords, dayOf } from "./dailyText.js";

const router = Router();

/** GET /api/daily — today's text and leaderboard. Works signed out. */
router.get("/", optionalAuth, async (req, res) => {
  const day = dayOf(Date.now());
  res.json(ok({ day, words: dailyWords(day), board: await leaderboard(day, req.user?.id) }));
});

/** POST /api/daily/start — starts the server's clock for a run that counts. */
router.post("/start", requireAuth, requireAccount, limitPerMinute(30), (req, res) => {
  res.json(ok(startAttempt(req.user!.id)));
});

/** POST /api/daily/finish — body { keys: [[ms, 0 or 1], ...] }. */
router.post("/finish", requireAuth, requireAccount, limitPerMinute(30), async (req, res) => {
  const user = req.user!;
  const score = finishAttempt(user.id, (req.body as { keys?: unknown } | undefined)?.keys);
  await saveScore(user, score);
  res.json(ok({ score, board: await leaderboard(score.day, user.id) }));
});

export default router;
