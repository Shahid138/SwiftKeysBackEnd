import { Router } from "express";
import authRoutes from "./modules/auth/auth.routes.js";
import wordsRoutes from "./modules/words/words.routes.js";

/** All API routes, mounted under /api. */
const router = Router();

router.use("/auth", authRoutes);
router.use("/words", wordsRoutes);

export default router;
