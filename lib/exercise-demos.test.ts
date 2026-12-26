import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_IDS, demoFor, demoPictures, readName, type DemoSteps } from "./exercise-demos";
import steps from "./exercise-demo-steps.json";
import { buildTemplate, TEMPLATES } from "./templates";

const all = steps as Record<string, DemoSteps>;

describe("demoFor", () => {
  it("finds a demo through different spellings of the same lift", () => {
    for (const name of ["Pull-Up", "pullups", "Pull ups"]) expect(demoFor(name, "bodyweight")).toBe("pull-up");
    for (const name of ["Dumbbell Biceps Curl", "Dumbell bicep curl", "DB Curls"]) expect(demoFor(name, "dumbbell")).toBe("bicep-curl");
    expect(demoFor("Cable Triceps Pushdown (Straight Bar)", "cable")).toBe("tricep-pushdown");
    expect(demoFor("Cable Triceps Pressdown", "cable")).toBe("tricep-pushdown");
    expect(demoFor("Single arm rows", "dumbbell")).toBe("single-arm-db-row");
    expect(demoFor("RDL", "barbell")).toBe("romanian-deadlift");
    expect(demoFor("T Bar Row", "machine")).toBe("t-bar-row");
    expect(demoFor("Deadbugs (timed)", "bodyweight")).toBe("dead-bug");
  });
  it("shows the equipment the person uses", () => {
    expect(demoFor("Squat", "barbell")).toBe("squat");
    expect(demoFor("Squat", "bodyweight")).toBe("bodyweight-squat");
    expect(demoFor("Lateral Raise", "cable")).toBe("cable-lateral-raise");
    expect(demoFor("Lateral Raise", "dumbbell")).toBe("lateral-raise");
  });
  it("lets equipment in the name win over the saved field", () => {
    expect(demoFor("Smith Machine Bench Press", "machine")).toBe("smith-machine-bench-press");
    expect(demoFor("DB Chest Press", "machine")).toBe("db-bench-press");
  });
  it("shows nothing rather than a guess", () => {
    expect(demoFor("Squat", "machine")).toBeNull(); // hack, Smith or lever?
    expect(demoFor("Squat", "other")).toBeNull(); // several fit
    expect(demoFor("Rope Triceps Extension", "cable")).toBeNull(); // overhead or pushdown?
    // RepDB's drawing is wrong; the big catalogue has the right photos (26 Dec).
    expect(demoFor("Incline Barbell Bench Press", "barbell")).toBe("fedb:barbell-incline-bench-press-medium-grip");
    // RepDB's drawing is wrong (knees bent); the big catalogue's photos fill in (26 Dec).
    expect(demoFor("Hanging Leg Raise", "bodyweight")).toBe("fedb:hanging-leg-raise");
    expect(demoFor("Incline Machine Press", "machine")).toBe("fedb:leverage-incline-chest-press");
    expect(demoFor("My secret move", "machine")).toBeNull();
    expect(demoFor("", null)).toBeNull();
  });
  it("accepts unknown equipment only when a single demo fits", () => {
    expect(demoFor("Bulgarian Squats", "other")).toBe("bulgarian-split-squat");
    expect(demoFor("Face Pull", null)).toBe("face-pull");
  });
  it("covers the built-in plans, apart from the ones left out on purpose", () => {
    const names = (setup: "gym" | "dumbbells" | "bodyweight") => new Map(TEMPLATES.flatMap((t) => [2, 3, 4, 5, 6].flatMap((days) => buildTemplate(t.key, days, setup).flatMap((r) => r.exercises.map((e) => [e.name, demoFor(e.name, e.equipment)] as const)))));
    expect([...names("gym")].filter(([, demo]) => !demo).map(([name]) => name)).toEqual(["Rope Triceps Extension"]);
    // The home setups use some moves with no drawing (a door frame row, a towel curl).
    const home = [...names("dumbbells"), ...names("bodyweight")];
    expect(home.filter(([, demo]) => demo).length / home.length).toBeGreaterThan(0.7);
  });
});

describe("readName", () => {
  it("separates the movement from the equipment", () => {
    expect(readName("Smith Machine Shoulder Press")).toEqual({ key: "press shoulder", kit: "smith" });
    expect(readName("Seated Cable Row")).toEqual({ key: "row seated", kit: "cable" });
  });
});

describe("demo files", () => {
  it("has steps and every picture for each demo, and nothing left over", () => {
    expect(new Set(DEMO_IDS).size).toBe(DEMO_IDS.length);
    expect(Object.keys(all).sort()).toEqual([...DEMO_IDS].sort());
    const wanted = DEMO_IDS.flatMap((id) => demoPictures(id, Boolean(all[id].hold)));
    for (const src of wanted) expect(existsSync(`public${src}`), src).toBe(true);
    expect(readdirSync("public/exercises").filter((f) => f.endsWith(".webp")).length).toBe(wanted.length);
  });
  it("reads as plain English: enough steps, no em dashes", () => {
    for (const [id, d] of Object.entries(all)) {
      expect(d.steps.length, id).toBeGreaterThanOrEqual(2);
      expect([...d.steps, ...d.tips].join(" "), id).not.toMatch(/—|^\s*$/);
    }
  });
});
