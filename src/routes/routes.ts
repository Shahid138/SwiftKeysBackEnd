import { Router } from "express";
import authRoutes from "../middleware/auth.routes";
import wordsRouter from "../routes/words.route"

const router = Router();

router.use("/auth", authRoutes);
router.use("/words", wordsRouter);


export default router;