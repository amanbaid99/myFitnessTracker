import { describe, expect, it } from "vitest";
import { adjustNextSet, aimForSession, aimNote, hitTarget, repsForHeavier, feelFromRpe, FEEL_RPE, parseWeightStep, stepKg, stepUp } from "./progression";

const set = (weightKg: number | null, reps: number | null, rpe: number | null = null, addedKg = 0) => ({ weightKg, addedKg, reps, rpe });

describe("hitTarget (Aman, 10 Dec: one rep short still counts)", () => {
  it("counts one rep short in total", () => {
    expect(hitTarget([12, 12, 12], 3, 12)).toBe(true);
    expect(hitTarget([11, 12, 12], 3, 12)).toBe(true);
    expect(hitTarget([12, 12, 11], 3, 12)).toBe(true);
  });
  it("not two reps short, not missing sets, not extra sets making up for short ones", () => {
    expect(hitTarget([10, 12, 12], 3, 12)).toBe(false);
    expect(hitTarget([11, 11, 12], 3, 12)).toBe(false);
    expect(hitTarget([12, 12], 3, 12)).toBe(false);
    expect(hitTarget([9, 9, 9, 9], 3, 12)).toBe(false);
  });
  it("reps above target do not cover a short set", () => {
    expect(hitTarget([14, 12, 10], 3, 12)).toBe(false);
  });
});

describe("aimForSession", () => {
  it("11, 12, 12 on 3 x 12 goes up a step (Aman, 10 Dec)", () => {
    const aim = aimForSession({ lastSets: [set(40, 11), set(40, 12), set(40, 12)], targetSets: 3, targetReps: 12, equipment: "barbell" });
    expect(aim).toMatchObject({ weightKg: 42.5, readyToIncrease: true, reason: "Within a rep of every target last time" });
  });

  it("11, 12, 12 that felt hard stays at the weight and aims for the target", () => {
    const aim = aimForSession({ lastSets: [set(40, 11, 9), set(40, 12, 9), set(40, 12, 9)], targetSets: 3, targetReps: 12, equipment: "barbell" });
    expect(aim).toMatchObject({ weightKg: 40, reps: 12, readyToIncrease: false });
  });

  it("10, 12, 12 stays at the weight", () => {
    const aim = aimForSession({ lastSets: [set(40, 10), set(40, 12), set(40, 12)], targetSets: 3, targetReps: 12, equipment: "barbell" });
    expect(aim).toMatchObject({ weightKg: 40, reps: 11, readyToIncrease: false });
  });

  it("rep-only exercises take reps from the top weight, not a lighter set (Aman, 17 Nov)", () => {
    // Walking lunge saved as Other: 10 kg x 20, then 12.5 kg x 15, target 3 x 20.
    const aim = aimForSession({ lastSets: [set(10, 20), set(12.5, 15)], targetSets: 3, targetReps: 20, equipment: "other" });
    expect(aim).toMatchObject({ weightKg: 12.5, reps: 16, reason: "Your top weight last time, one more rep" });
    expect(aimForSession({ lastSets: [set(null, 12), set(null, 10)], targetSets: 3, targetReps: 10, equipment: "bodyweight" })?.reps).toBe(13);
  });
  it("builds from the heaviest weight when it went up during the session", () => {
    // Aman's incline press: 12.5 x 12, then 15 x 9 and 15 x 10, target 3 x 12.
    const aim = aimForSession({ lastSets: [set(12.5, 12), set(15, 9), set(15, 10)], targetSets: 3, targetReps: 12, equipment: "dumbbell" });
    expect(aim).toMatchObject({ weightKg: 15, reps: 10, reason: "Your top weight last time, one more rep", readyToIncrease: false });
  });

  it("adds a step on top of the heaviest weight when every set hit, with reps that should feel Good", () => {
    const aim = aimForSession({ lastSets: [set(12.5, 12), set(15, 12), set(15, 12)], targetSets: 3, targetReps: 12, equipment: "dumbbell" });
    expect(aim).toMatchObject({ weightKg: 17.5, reps: 8, readyToIncrease: true });
  });

  it("uses how the top sets felt, not a lighter first set", () => {
    const aim = aimForSession({ lastSets: [set(12.5, 12, 6), set(15, 12, 9.5), set(15, 12, 9.5)], targetSets: 3, targetReps: 12, equipment: "dumbbell" });
    expect(aim).toMatchObject({ weightKg: 15, reps: 12 });
  });

  it("returns null with no history", () => {
    expect(aimForSession({ lastSets: [], targetSets: 3, targetReps: 10, equipment: "machine" })).toBeNull();
  });

  it("hit every target, no feel recorded: add a step, fewer reps", () => {
    const aim = aimForSession({ lastSets: [set(15, 10), set(15, 10), set(15, 11)], targetSets: 3, targetReps: 10, equipment: "machine" });
    expect(aim).toMatchObject({ weightKg: 17.5, reps: 7, readyToIncrease: true });
  });

  it("a big jump drops the reps to the floor; a small one drops about one", () => {
    expect(aimForSession({ lastSets: [set(5, 12), set(5, 12), set(5, 12)], targetSets: 3, targetReps: 12, equipment: "dumbbell" }))
      .toMatchObject({ weightKg: 7.5, reps: 8 });
    expect(aimForSession({ lastSets: [set(80, 6), set(80, 6), set(80, 6)], targetSets: 3, targetReps: 6, equipment: "barbell" }))
      .toMatchObject({ weightKg: 82.5, reps: 5 });
  });

  it("takes the add-on off and moves the main weight up a full step (Aman, 5 Nov)", () => {
    // 50 kg + 3.75 kg clip on a 7.5 kg stack: next is 57.5 kg, no clip.
    const aim = aimForSession({ lastSets: [set(50, 10, 7.5, 3.75), set(50, 10, 7.5, 3.75), set(50, 10, 7.5, 3.75)], targetSets: 3, targetReps: 10, equipment: "machine", weightStepKg: 7.5 });
    expect(aim).toMatchObject({ weightKg: 57.5, addedKg: 0, readyToIncrease: true });
    expect(aim!.reason).toContain("add-on off");
  });

  it("an add-on of a full step or more still lands heavier than before", () => {
    // 35 kg + 3.75 kg on a 1.25 kg step (38.75 total): next is 40 kg, no add-on.
    const aim = aimForSession({ lastSets: [set(35, 12, 7.5, 3.75), set(35, 12, 7.5, 3.75), set(35, 12, 7.5, 3.75)], targetSets: 3, targetReps: 12, equipment: "cable", weightStepKg: 1.25 });
    expect(aim).toMatchObject({ weightKg: 40, addedKg: 0, reps: 11 });
  });

  it("keeps the add-on when the weight does not go up", () => {
    const aim = aimForSession({ lastSets: [set(50, 10, 9, 3.75), set(50, 9, 9, 3.75), set(50, 8, 9, 3.75)], targetSets: 3, targetReps: 10, equipment: "machine", weightStepKg: 7.5 });
    expect(aim).toMatchObject({ weightKg: 50, addedKg: 3.75 });
  });

  it("hit targets but it felt hard or max: repeat the weight", () => {
    const aim = aimForSession({ lastSets: [set(15, 10, 7.5), set(15, 10, 9), set(15, 10, 9)], targetSets: 3, targetReps: 10, equipment: "machine" });
    expect(aim).toMatchObject({ weightKg: 15, reps: 10, readyToIncrease: true });
  });

  it("missed reps: same weight, one more rep than the weakest set, capped at target", () => {
    const aim = aimForSession({ lastSets: [set(15, 8), set(15, 7), set(15, 6)], targetSets: 3, targetReps: 10, equipment: "machine" });
    expect(aim).toMatchObject({ weightKg: 15, reps: 7, readyToIncrease: false });
  });

  it("the Sheet import (one set only) never counts as all targets hit", () => {
    const aim = aimForSession({ lastSets: [set(15, 8)], targetSets: 3, targetReps: 10, equipment: "machine" });
    expect(aim).toMatchObject({ weightKg: 15, reps: 9, readyToIncrease: false });
  });

  it("bodyweight and fixed weights progress by reps", () => {
    expect(aimForSession({ lastSets: [set(null, 10)], targetSets: 3, targetReps: 15, equipment: "bodyweight" }))
      .toMatchObject({ weightKg: null, reps: 11 });
    expect(aimForSession({ lastSets: [set(15, 12), set(15, 12)], targetSets: 2, targetReps: 12, equipment: "other" }))
      .toMatchObject({ weightKg: 15, reps: 13 });
  });

  it("ignores sets with no reps recorded", () => {
    expect(aimForSession({ lastSets: [set(15, null)], targetSets: 2, targetReps: 12, equipment: "other" })).toBeNull();
  });
});

describe("repsForHeavier", () => {
  it("aims for reps that feel Good at the new weight, within the floor and the target (Aman, 17 Nov)", () => {
    // Hip adduction: 30 + 3.75 kg x 15 felt easy, stack goes to 37.5 kg.
    expect(repsForHeavier(33.75, 15, 37.5, 15, 4)).toBe(12);
    // Easy small barbell jump keeps the reps.
    expect(repsForHeavier(80, 6, 82.5, 6, 4)).toBe(6);
    // A big dumbbell jump stops at two-thirds of the target.
    expect(repsForHeavier(12.5, 10, 15, 10, 4)).toBe(7);
    // Never above the reps just done or the target; no jump keeps them.
    expect(repsForHeavier(20, 8, 20, 12)).toBe(8);
    expect(repsForHeavier(10, 20, 10.5, 12, 4)).toBe(12);
  });
});

describe("adjustNextSet", () => {
  const planned = { weightKg: 15, reps: 10 };
  const base = { planned, targetReps: 10, equipment: "machine" };
  it("easy at target reps: next set goes up a step, with reps that should feel Good", () => {
    expect(adjustNextSet({ ...base, done: { weightKg: 15, reps: 10 }, feel: "easy" })).toEqual({ weightKg: 17.5, reps: 7, addedKg: 0 });
    expect(adjustNextSet({ ...base, planned: { weightKg: 12.5, reps: 10 }, done: { weightKg: 12.5, reps: 10 }, feel: "easy", equipment: "dumbbell" }))
      .toEqual({ weightKg: 15, reps: 7, addedKg: 0 });
  });
  it("easy below target reps: one more rep, same weight", () => {
    expect(adjustNextSet({ ...base, planned: { weightKg: 15, reps: 8 }, done: { weightKg: 15, reps: 8 }, feel: "easy" }))
      .toEqual({ weightKg: 15, reps: 9 });
  });
  it("max: keep weight, match the reps just done", () => {
    expect(adjustNextSet({ ...base, done: { weightKg: 15, reps: 8 }, feel: "max" })).toEqual({ weightKg: 15, reps: 8 });
  });
  it("good or hard at the plan: unchanged", () => {
    expect(adjustNextSet({ ...base, done: { weightKg: 15, reps: 10 }, feel: "good" })).toEqual(planned);
    expect(adjustNextSet({ ...base, done: { weightKg: 15, reps: 10 }, feel: "hard" })).toEqual(planned);
  });
  it("beat the plan (aimed for 7, did 8, target 12): easy 9, good 8, hard stays 7", () => {
    const beat = { planned: { weightKg: 20, reps: 7 }, targetReps: 12, equipment: "machine", done: { weightKg: 20, reps: 8 } };
    expect(adjustNextSet({ ...beat, feel: "easy" })).toEqual({ weightKg: 20, reps: 9 });
    expect(adjustNextSet({ ...beat, feel: "good" })).toEqual({ weightKg: 20, reps: 8 });
    expect(adjustNextSet({ ...beat, feel: "hard" })).toEqual({ weightKg: 20, reps: 7 });
  });
  it("good below the plan, or at another weight, keeps the plan", () => {
    expect(adjustNextSet({ ...base, done: { weightKg: 15, reps: 8 }, feel: "good" })).toEqual(planned);
    expect(adjustNextSet({ ...base, done: { weightKg: 12.5, reps: 12 }, feel: "good" })).toEqual(planned);
  });
  it("easy on bodyweight at target: one more rep", () => {
    expect(
      adjustNextSet({ planned: { weightKg: null, reps: 15 }, targetReps: 15, done: { weightKg: null, reps: 15 }, feel: "easy", equipment: "bodyweight" }),
    ).toEqual({ weightKg: null, reps: 16 });
  });
});

describe("feel and steps", () => {
  it("round-trips feel through rpe", () => {
    for (const feel of ["easy", "good", "hard", "max"] as const) expect(feelFromRpe(FEEL_RPE[feel])).toBe(feel);
    expect(feelFromRpe(null)).toBeNull();
  });
  it("steps by 2.5 kg for any loaded equipment unless the exercise says otherwise", () => {
    expect([stepKg("barbell"), stepKg("machine"), stepKg("cable"), stepKg("dumbbell"), stepKg("bodyweight"), stepKg("other")])
      .toEqual([2.5, 2.5, 2.5, 2.5, null, null]);
    expect([stepKg("cable", 1.25), stepKg("barbell", 5), stepKg("bodyweight", 1.25)]).toEqual([1.25, 5, null]);
  });
  it("uses the exercise's weight step for the aim and an easy set", () => {
    const lastSets = [10, 10, 10].map((reps) => ({ weightKg: 20, addedKg: 0, reps, rpe: 7 }));
    expect(aimForSession({ lastSets, targetSets: 3, targetReps: 10, equipment: "cable", weightStepKg: 1.25 })?.weightKg).toBe(21.25);
    expect(aimForSession({ lastSets, targetSets: 3, targetReps: 10, equipment: "cable" })?.weightKg).toBe(22.5);
    expect(
      adjustNextSet({
        done: { weightKg: 20, reps: 10 },
        planned: { weightKg: 20, reps: 10 },
        targetReps: 10,
        feel: "easy",
        equipment: "machine",
        weightStepKg: 5,
      }).weightKg,
    ).toBe(25);
  });
});

describe("parseWeightStep", () => {
  it("reads a typed step in kg, with a comma or a point", () => {
    expect(parseWeightStep("1.5")).toBe(1.5);
    expect(parseWeightStep(" 0,25 ")).toBe(0.25);
    expect(parseWeightStep("3.755")).toBe(3.76);
    expect(parseWeightStep("20")).toBe(20);
  });
  it("rejects empty, zero, negative, too large and non-numbers", () => {
    for (const bad of ["", " ", "0", "0.001", "-1", "20.5", "abc"]) expect(parseWeightStep(bad)).toBeNull();
  });
});

describe("stepUp and Easy with an add-on", () => {
  it("drops the add-on and steps the main weight", () => {
    expect(stepUp(50, 3.75, 7.5)).toEqual({ weightKg: 57.5, addedKg: 0 });
    expect(stepUp(50, 0, 7.5)).toEqual({ weightKg: 57.5, addedKg: 0 });
    expect(stepUp(50, 7.5, 7.5)).toEqual({ weightKg: 65, addedKg: 0 });
  });
  it("Easy at target with a clip on: next set is a full step up without the clip", () => {
    const next = adjustNextSet({ done: { weightKg: 50, reps: 10, addedKg: 3.75 }, planned: { weightKg: 50, reps: 10 }, targetReps: 10, feel: "easy", equipment: "machine", weightStepKg: 7.5 });
    expect(next).toMatchObject({ weightKg: 57.5, addedKg: 0 });
  });
  it("Good and Hard leave the add-on alone", () => {
    const next = adjustNextSet({ done: { weightKg: 50, reps: 10, addedKg: 3.75 }, planned: { weightKg: 50, reps: 10 }, targetReps: 10, feel: "hard", equipment: "machine", weightStepKg: 7.5 });
    expect(next.addedKg).toBeUndefined();
  });
});

describe("aimNote", () => {
  const show = (kg: number) => `${kg} kg`;
  it("explains a weight increase with fewer reps", () => {
    const aim = aimForSession({ lastSets: [80, 80, 80, 80].map((w) => ({ weightKg: w, addedKg: 0, reps: 6, rpe: 7.5 })), targetSets: 4, targetReps: 6, equipment: "barbell" })!;
    expect(aimNote(aim, 80, 6, show)).toBe(`Hit every target and it felt manageable, so up 2.5 kg. Aim for ${aim.reps} reps at the heavier weight, then build back to 6.`);
  });
  it("leaves out the reps part when the reps stay at target", () => {
    expect(aimNote({ weightKg: 82.5, addedKg: 0, reps: 6, reason: "You hit every target last time", readyToIncrease: true }, 80, 6, show)).toBe("You hit every target last time, so up 2.5 kg.");
  });
  it("gives the reason alone when the weight stays", () => {
    expect(aimNote({ weightKg: 80, addedKg: 0, reps: 6, reason: "Same weight, one more rep", readyToIncrease: false }, 80, 6, show)).toBe("Same weight, one more rep.");
    expect(aimNote({ weightKg: null, addedKg: 0, reps: 9, reason: "One more rep than your best set last time", readyToIncrease: false }, null, 10, show)).toBe("One more rep than your best set last time.");
  });
  it("is null with no aim", () => {
    expect(aimNote(null, 80, 6, show)).toBeNull();
  });
});
