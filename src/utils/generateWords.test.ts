import { describe, expect, it } from "vitest";
import { generateWords } from "./generateWords.js";

describe("generateWords", () => {
  const corpus = ["a", "b", "c", "d", "e"];

  it("returns the requested number of unique corpus words", () => {
    const words = generateWords(corpus, 3);
    expect(words).toHaveLength(3);
    expect(new Set(words).size).toBe(3);
    words.forEach((w) => expect(corpus).toContain(w));
  });

  it("does not mutate the corpus", () => {
    const copy = [...corpus];
    generateWords(corpus, 5);
    expect(corpus).toEqual(copy);
  });

  it("rejects invalid counts", () => {
    expect(() => generateWords(corpus, 0)).toThrow("Invalid word count");
    expect(() => generateWords(corpus, 6)).toThrow("exceeds corpus size");
  });
});
