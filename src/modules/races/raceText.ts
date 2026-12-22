import { QUOTE_LENGTH_RANGES, QUOTES } from "../../data/quotes.js";
import { WORD_CORPUS } from "../../data/wordCorpus.js";
import { generateWords } from "../../utils/generateWords.js";

/** Same values as RACE_TEXTS in the frontend. */
export const RACE_TEXTS = [
  "words-25",
  "words-50",
  "quote-short",
  "quote-medium",
  "quote-long",
] as const;

export type RaceText = (typeof RACE_TEXTS)[number];

export const isRaceText = (value: unknown): value is RaceText =>
  RACE_TEXTS.includes(value as RaceText);

export interface GeneratedText {
  words: string[];
  source?: string;
}

/** Picks a new text. `previous` is left out, so a rematch gets another quote. */
export function makeRaceText(type: RaceText, previous?: string): GeneratedText {
  const [kind, size] = type.split("-");
  if (kind === "words") return { words: generateWords(WORD_CORPUS, Number(size)) };

  const [min, max] = QUOTE_LENGTH_RANGES[size as keyof typeof QUOTE_LENGTH_RANGES];
  const pool = QUOTES.filter(
    (q) => q.text.length >= min && q.text.length <= max && q.text !== previous
  );
  const quote = pool[Math.floor(Math.random() * pool.length)];
  return { words: quote.text.split(/\s+/), source: quote.source };
}
