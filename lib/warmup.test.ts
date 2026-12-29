import { describe, expect, it } from "vitest";
import { roundToIncrement, warmupSets, warmupWeight } from "./warmup";

describe("warmupSets (first exercise only: 50%, 75%, then working sets)", () => {
  it("Incline Bench Press at 15 kg, first exercise: 7.5 x 10, 12.5 x 5", () => {
    expect(
      warmupSets({ lastWorkingWeightKg: 15, targetReps: 10, isFirstExercise: true, equipment: "machine" }),
    ).toEqual([
      { label: "W1", weightKg: 7.5, reps: 10 },
      { label: "W2", weightKg: 12.5, reps: 5 },
    ]);
  });

  it("Leg Press at 105 kg: 52.5 x 10, 80 x 5", () => {
    expect(
      warmupSets({ lastWorkingWeightKg: 105, targetReps: 8, isFirstExercise: true, equipment: "machine" }).map((w) => w.weightKg),
    ).toEqual([52.5, 80]);
  });

  it("rounds to 2.5 kg steps: 65 kg gives 32.5 and 50 (not 48.75)", () => {
    expect(
      warmupSets({ lastWorkingWeightKg: 65, targetReps: 10, isFirstExercise: true, equipment: "machine" }).map((w) => w.weightKg),
    ).toEqual([32.5, 50]);
  });

  it("light weights: at least one step on the same ladder, never more than the working weight", () => {
    // 4 kg in 2.5 steps: the ladder is 4, 1.5; 1.5 is below one step.
    expect(
      warmupSets({ lastWorkingWeightKg: 4, targetReps: 15, isFirstExercise: true, equipment: "cable" }).map((w) => w.weightKg),
    ).toEqual([4, 4]);
    expect(
      warmupSets({ lastWorkingWeightKg: 2, targetReps: 15, isFirstExercise: true, equipment: "cable" }).map((w) => w.weightKg),
    ).toEqual([2, 2]);
  });

  it("rounds to the exercise's weight step", () => {
    expect(
      warmupSets({ lastWorkingWeightKg: 21.25, targetReps: 10, isFirstExercise: true, equipment: "cable", weightStepKg: 1.25 })
        .map((w) => w.weightKg),
    ).toEqual([11.25, 16.25]);
    expect(
      warmupSets({ lastWorkingWeightKg: 105, targetReps: 8, isFirstExercise: true, equipment: "barbell", weightStepKg: 5 })
        .map((w) => w.weightKg),
    ).toEqual([55, 80]);
  });

  it("no ramp-up sets after the first exercise", () => {
    expect(warmupSets({ lastWorkingWeightKg: 1.25, targetReps: 20, isFirstExercise: false, equipment: "cable" })).toEqual([]);
    expect(warmupSets({ lastWorkingWeightKg: 105, targetReps: 8, isFirstExercise: false, equipment: "machine" })).toEqual([]);
  });

  it("first exercise with no previous weight or bodyweight: one blank set at target reps", () => {
    const blank = [{ label: "W1", weightKg: null, reps: 12 }];
    expect(warmupSets({ lastWorkingWeightKg: null, targetReps: 12, isFirstExercise: true, equipment: "dumbbell" })).toEqual(blank);
    expect(warmupSets({ lastWorkingWeightKg: 10, targetReps: 12, isFirstExercise: true, equipment: "bodyweight" })).toEqual(blank);
  });

  it("a custom template overrides the ramp, and warm-ups can be switched off", () => {
    expect(
      warmupSets({
        lastWorkingWeightKg: 100, targetReps: 5, isFirstExercise: true, equipment: "barbell",
        template: [{ pct: 40, reps: 8 }],
      }),
    ).toEqual([{ label: "W1", weightKg: 40, reps: 8 }]);
    expect(
      warmupSets({ lastWorkingWeightKg: 100, targetReps: 5, isFirstExercise: true, equipment: "barbell", warmupEnabled: false }),
    ).toEqual([]);
  });
});

describe("roundToIncrement", () => {
  it("rounds to the nearest 2.5 kg, never below 0", () => {
    expect(roundToIncrement(48.75)).toBe(50);
    expect(roundToIncrement(11.2)).toBe(10);
    expect(roundToIncrement(12.75)).toBe(12.5);
    expect(roundToIncrement(0.5)).toBe(0);
    expect(roundToIncrement(-3)).toBe(0);
  });
});

describe("warmupWeight (same ladder as the working weight, Aman 10 Dec)", () => {
  it("pulldown at 27 kg in 3.5 kg steps warms up at 13 and 20", () => {
    expect(warmupWeight(27, 50, 3.5)).toBe(13);
    expect(warmupWeight(27, 75, 3.5)).toBe(20);
    expect(
      warmupSets({ lastWorkingWeightKg: 27, targetReps: 10, isFirstExercise: true, equipment: "cable", weightStepKg: 3.5 }).map((w) => w.weightKg),
    ).toEqual([13, 20]);
  });
  it("keeps plate weights on 2.5 steps as before", () => {
    expect(warmupWeight(60, 50, 2.5)).toBe(30);
    expect(warmupWeight(65, 75, 2.5)).toBe(50);
    expect(warmupWeight(15, 75, 2.5)).toBe(12.5);
  });
  it("handles fractional steps without float noise", () => {
    expect(warmupWeight(23.75, 50, 1.25)).toBe(12.5);
    expect(warmupWeight(22.5, 75, 4.5)).toBe(18);
  });
  it("never goes above the working weight or below one step", () => {
    expect(warmupWeight(5, 50, 3.5)).toBe(5);
    expect(warmupWeight(9.5, 10, 3.5)).toBe(6);
  });
});

describe("Warm-up set choices (Edit plan)", () => {
  it("reads the saved fields as Off, 1, 2 or 3", async () => {
    const { warmupChoice, WARMUP_PRESETS } = await import("./warmup");
    expect(warmupChoice(false, null)).toBe(0);
    expect(warmupChoice(true, null)).toBe(2);
    expect(warmupChoice(true, [{ pct: 60, reps: 8 }])).toBe(1);
    expect(warmupChoice(true, WARMUP_PRESETS[3])).toBe(3);
    expect(warmupChoice(true, [...WARMUP_PRESETS[3], { pct: 90, reps: 1 }])).toBe(3);
  });
  it("saves 2 as the standard ramp and gives the sets it promises", async () => {
    const { warmupFromChoice, warmupSets } = await import("./warmup");
    expect(warmupFromChoice(2)).toEqual({ warmupEnabled: true, warmupTemplate: null });
    expect(warmupFromChoice(0).warmupEnabled).toBe(false);
    for (const n of [1, 2, 3] as const) {
      const f = warmupFromChoice(n);
      expect(warmupSets({ lastWorkingWeightKg: 40, targetReps: 8, isFirstExercise: true, equipment: "machine", warmupEnabled: f.warmupEnabled, template: f.warmupTemplate })).toHaveLength(n);
    }
  });
});
