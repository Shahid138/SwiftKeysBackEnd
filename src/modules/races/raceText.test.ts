import { describe, expect, it } from "vitest";
import { isRaceText, makeRaceText, RACE_TEXTS } from "./raceText.js";

describe("makeRaceText", () => {
  it("makes the number of words asked for", () => {
    expect(makeRaceText("words-25").words).toHaveLength(25);
    expect(makeRaceText("words-50").words).toHaveLength(50);
  });

  it.each(RACE_TEXTS)("has a text for %s and another one for a rematch", (type) => {
    const first = makeRaceText(type).words.join(" ");
    expect(first).not.toBe("");
    for (let i = 0; i < 20; i++) expect(makeRaceText(type, first).words.join(" ")).not.toBe(first);
  });

  it("says where a quote is from", () => {
    expect(makeRaceText("quote-short").source).toBeTruthy();
  });
});

describe("isRaceText", () => {
  it("rejects anything else", () => {
    for (const bad of ["words-9999", "", null, 25, {}]) expect(isRaceText(bad)).toBe(false);
  });
});
