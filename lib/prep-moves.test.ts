import { describe, expect, it } from "vitest";
import { PREP_MOVES, prepSuggestions } from "./prep-moves";

describe("Warm-up and cool-down picks", () => {
  it("are plain, unique lines", () => {
    const texts = PREP_MOVES.map((m) => m.text.toLowerCase());
    expect(new Set(texts).size).toBe(texts.length);
    for (const m of PREP_MOVES) expect(m.text).not.toMatch(/[\u2013\u2014]/);
  });
  it("suggest the right kind first with nothing typed, and match every word", () => {
    expect(prepSuggestions("cooldown", "", [], 3).every((t) => PREP_MOVES.find((m) => m.text === t)?.for === "cooldown")).toBe(true);
    expect(prepSuggestions("warmup", "leg swing", [])).toEqual(["Leg swings forward and back, 10 each leg", "Leg swings side to side, 10 each leg"]);
    expect(prepSuggestions("warmup", "leg swing", ["Leg swings side to side, 10 each leg"])).toEqual(["Leg swings forward and back, 10 each leg"]);
    expect(prepSuggestions("warmup", "zzz", [])).toEqual([]);
  });
});
