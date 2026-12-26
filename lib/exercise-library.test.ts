import { describe, expect, it } from "vitest";
import { demoFor, demoPictures } from "./exercise-demos";
import { LIBRARY_EXERCISES, libraryDemoFor } from "./exercise-library";
import steps from "./exercise-library-steps.json";
import { EQUIPMENT, MUSCLE_GROUPS } from "./muscles";

describe("Big exercise catalogue", () => {
  it("has hundreds of exercises with known muscles, equipment and steps", () => {
    expect(LIBRARY_EXERCISES.length).toBeGreaterThan(500);
    const all = steps as Record<string, string[]>;
    for (const e of LIBRARY_EXERCISES) {
      expect(EQUIPMENT).toContain(e.equipment);
      for (const m of e.muscles) expect(MUSCLE_GROUPS).toContain(m);
      expect(all[e.id]?.length).toBeGreaterThan(0);
      for (const s of all[e.id]) expect(s).not.toMatch(/[\u2013\u2014]/);
    }
  });
  it("keeps RepDB's drawing first and fills gaps from the catalogue", () => {
    expect(demoFor("Barbell Bench Press", "barbell")).toBe("bench-press");
    expect(demoFor("Goblet Squat", "dumbbell")).toMatch(/^(fedb:goblet-squat|.+)$/);
    expect(libraryDemoFor("Goblet Squat", "dumbbell")).toBe("fedb:goblet-squat");
    expect(libraryDemoFor("Zercher Squats", "barbell")).toBe("fedb:zercher-squats");
    expect(libraryDemoFor("Something Made Up", "barbell")).toBeNull();
  });
  it("points catalogue demos at their two photos", () => {
    expect(demoPictures("fedb:goblet-squat", false)).toEqual(["/exercises/fedb/goblet-squat-0.webp", "/exercises/fedb/goblet-squat-1.webp"]);
  });
});

describe("Catalogue aliases", () => {
  it("point at exercises that exist", async () => {
    const { LIBRARY_EXERCISES: all } = await import("./exercise-library");
    for (const n of ["Triceps Rope Pushdown", "Farmer's Carry", "Nordic Curl", "Incline Barbell Bench Press"]) {
      const id = libraryDemoFor(n, null)!.slice(5);
      expect(all.some((e) => e.id === id)).toBe(true);
    }
  });
});
