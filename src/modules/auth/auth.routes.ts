import { Router } from "express";
import { ok } from "../../utils/http.js";
import { requireAuth } from "./auth.middleware.js";

const router = Router();

/** GET /api/auth/me — the signed-in user. */
router.get("/me", requireAuth, (req, res) => {
  res.json(ok({ user: req.user }));
});

export default router;
