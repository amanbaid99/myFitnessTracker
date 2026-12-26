import { describe, expect, it } from "vitest";
import { COMMON_EXERCISES } from "./common-exercises";
import { EQUIPMENT, MUSCLE_GROUPS } from "./muscles";
import { exerciseCatalog } from "./plan-draft";

describe("Standard exercise list", () => {
  it("uses known muscles and equipment, each name once", () => {
    const names = COMMON_EXERCISES.map((c) => c.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    for (const c of COMMON_EXERCISES) {
      expect(c.muscles.length).toBeGreaterThan(0);
      for (const m of c.muscles) expect(MUSCLE_GROUPS).toContain(m);
      expect(EQUIPMENT).toContain(c.equipment);
    }
  });
  it("puts Goblet Squat in the pickers before anyone has used it", () => {
    const goblet = exerciseCatalog([], "gym").find((e) => e.name === "Goblet Squat");
    expect(goblet).toMatchObject({ equipment: "dumbbell", muscleGroups: ["quads", "glutes"] });
    expect(goblet?.id.startsWith("template:")).toBe(true);
  });
  it("keeps each setup to its equipment", () => {
    expect(exerciseCatalog([], "dumbbells").some((e) => e.equipment === "machine")).toBe(false);
    expect(exerciseCatalog([], "dumbbells").some((e) => e.name === "Goblet Squat")).toBe(true);
  });
});
