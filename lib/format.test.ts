import { describe, expect, it } from "vitest";
import { formatLoad, formatSet, formatSets, settingLabel, showSettingChip, exerciseMeta, splitStat, topSets, lastStat } from "./format";

describe("formatSet", () => {
  it.each([
    [{ weightKg: 15, addedKg: 0, reps: 8 }, "kg", "15 kg × 8"],
    [{ weightKg: 22.5, addedKg: 3.75, reps: 14 }, "kg", "22.5 + 3.75 kg × 14"],
    [{ weightKg: 15, addedKg: 0, reps: null }, "kg", "15 kg × ?"],
    [{ weightKg: null, addedKg: 0, reps: 10 }, "kg", "10 reps"],
    [{ weightKg: null, addedKg: 0, reps: null }, "kg", ""],
    [{ weightKg: 15, addedKg: 0, reps: 8 }, "lb", "33.1 lb × 8"],
  ] as const)("%j in %s", (set, units, text) => {
    expect(formatSet(set, units)).toBe(text);
  });
});

describe("formatLoad", () => {
  it("converts both parts to lb", () => {
    expect(formatLoad(22.5, 3.75, "lb")).toBe("49.6 + 8.3 lb");
    expect(formatLoad(null, 10, "kg")).toBe("Bodyweight + 10 kg");
    expect(formatLoad(null, 0, "kg")).toBe("");
  });
});

describe("formatSets", () => {
  const s = (weightKg: number | null, reps: number | null, addedKg = 0) => ({ weightKg, addedKg, reps });
  it("one load: weight once, then the reps", () => {
    expect(formatSets([s(80, 6), s(80, 6), s(80, 5)], "kg")).toBe("80 kg × 6, 6, 5");
  });
  it("mixed loads: each set in full", () => {
    expect(formatSets([s(80, 6), s(82.5, 5)], "kg")).toBe("80 kg × 6 · 82.5 kg × 5");
    expect(formatSets([s(22.5, 14, 3.75), s(22.5, 12)], "kg")).toBe("22.5 + 3.75 kg × 14 · 22.5 kg × 12");
  });
  it("bodyweight and empty", () => {
    expect(formatSets([s(null, 12), s(null, 10)], "kg")).toBe("12 reps · 10 reps");
    expect(formatSets([], "kg")).toBe("");
  });
});

describe("settingLabel", () => {
  it("numbers read as a seat, words as typed", () => {
    expect(settingLabel("5")).toBe("Seat 5");
    expect(settingLabel(" 4.5 ")).toBe("Seat 4.5");
    expect(settingLabel("pin 7")).toBe("pin 7");
    expect(settingLabel("seat 3, handles 2")).toBe("seat 3, handles 2");
  });
});

describe("showSettingChip", () => {
  it("hides the empty seat chip on free weights only", () => {
    expect(showSettingChip(null, "dumbbell")).toBe(false);
    expect(showSettingChip(null, "barbell")).toBe(false);
    expect(showSettingChip("3", "dumbbell")).toBe(true);
    expect(showSettingChip(null, "machine")).toBe(true);
    expect(showSettingChip(null, "cable")).toBe(true);
  });
});

describe("exerciseMeta", () => {
  it("lists only what applies", () => {
    expect(exerciseMeta({ target: "3 × 10", perHand: true, extra: false })).toEqual(["3 × 10", "per hand"]);
    expect(exerciseMeta({ target: "4 × 6", perHand: false, extra: true })).toEqual(["4 × 6", "this workout only"]);
  });
});

describe("topSets", () => {
  it("keeps only the sets at the heaviest load (Aman, 22 Nov)", () => {
    const sets = [{ weightKg: 22.5, addedKg: 3.75, reps: 20 }, { weightKg: 30, addedKg: 0, reps: 14 }, { weightKg: 30, addedKg: 0, reps: 15 }];
    expect(formatSets(topSets(sets), "kg")).toBe("30 kg × 14, 15");
  });
  it("leaves bodyweight sets alone", () => {
    const sets = [{ weightKg: null, addedKg: 0, reps: 12 }, { weightKg: null, addedKg: 0, reps: 10 }];
    expect(topSets(sets)).toEqual(sets);
  });
});

describe("splitStat", () => {
  it("puts the load over the reps", () => {
    expect(splitStat("80 kg × 6, 6, 5")).toEqual({ main: "80 kg", rest: "× 6, 6, 5" });
    expect(splitStat("Bodyweight × 12")).toEqual({ main: "Bodyweight", rest: "× 12" });
  });
  it("keeps text without a load whole", () => {
    expect(splitStat("12 reps")).toEqual({ main: "12 reps", rest: "" });
    expect(splitStat("0:45, 0:50")).toEqual({ main: "0:45, 0:50", rest: "" });
    expect(splitStat("")).toEqual({ main: "", rest: "" });
  });
});

describe("lastStat", () => {
  it("shows the longest hold for timed sets", () => {
    expect(lastStat([{ weightKg: null, addedKg: 0, reps: null, durationSec: 45 }, { weightKg: null, addedKg: 0, reps: null, durationSec: 40 }], "kg")).toBe("Best 45 s");
  });
  it("shows top sets otherwise, and null with no history", () => {
    expect(lastStat([{ weightKg: 80, addedKg: 0, reps: 6 }, { weightKg: 80, addedKg: 0, reps: 5 }], "kg")).toBe("80 kg × 6, 5");
    expect(lastStat([], "kg")).toBeNull();
  });
});
