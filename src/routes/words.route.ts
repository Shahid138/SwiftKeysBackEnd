import { Router } from "express";
import { WORD_CORPUS } from "../data/wordCorpus";
import { generateWords } from "../utils/generateWords";

const router = Router();

const ALLOWED_COUNTS = new Set([15, 30, 60, 120]);

router.get("/", (req, res) => {
  const count = Number(req.query.count);
  console.log(Number);

  if (!ALLOWED_COUNTS.has(count)) {
    return res.status(400).json({
      error: "Invalid word count. Allowed: 15, 30, 60, 120",
    });
  }

  const words = generateWords(WORD_CORPUS, count);
  res.json({ count, words });
});

export default router;
// use when you need words from backend