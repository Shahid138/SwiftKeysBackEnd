import { Router } from "express";
import authRoutes from "./modules/auth/auth.routes.js";
import dailyRoutes from "./modules/daily/daily.routes.js";
import raceRoutes from "./modules/races/races.routes.js";
import resultsRoutes from "./modules/results/results.routes.js";
import wordsRoutes from "./modules/words/words.routes.js";

/** All API routes, mounted under /api. */
const router = Router();

router.use("/auth", authRoutes);
router.use("/daily", dailyRoutes);
router.use("/races", raceRoutes);
router.use("/results", resultsRoutes);
router.use("/words", wordsRoutes);

export default router;
