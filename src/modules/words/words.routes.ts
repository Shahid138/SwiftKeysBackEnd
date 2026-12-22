import { Router } from "express";
import { WORD_CORPUS } from "../../data/wordCorpus.js";
import { generateWords } from "../../utils/generateWords.js";
import { HttpError, ok } from "../../utils/http.js";

const ALLOWED_COUNTS = [15, 30, 60, 120];

const router = Router();

/** GET /api/words?count=30 — random words for a typing test. */
router.get("/", (req, res) => {
  const count = Number(req.query.count);

  if (!ALLOWED_COUNTS.includes(count)) {
    throw HttpError.badRequest(`Invalid word count. Allowed: ${ALLOWED_COUNTS.join(", ")}`);
  }

  res.json(ok({ count, words: generateWords(WORD_CORPUS, count) }));
});

export default router;
