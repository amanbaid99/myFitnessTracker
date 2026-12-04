import { describe, expect, it } from "vitest";
import { countsForWeeklyGoal, defaultTitle, pickerList, problem, recentExerciseIds, quickSets, setsFromLastTime, startTime, suggestedMinutes, totalSets, withAddedSet, type QuickEntry, type QuickSetEntry } from "./quick-log";

const set = (amount: number | null, weight: number | null = null, feel: QuickSetEntry["feel"] = null, key = `s${amount}-${weight}`): QuickSetEntry => ({ key, amount, weight, feel });
const entry = (over: Partial<QuickEntry> = {}): QuickEntry => ({
  key: "a",
  exerciseId: "push",
  name: "Push Ups",
  equipment: "bodyweight",
  tracking: "reps",
  sets: [set(20, null, "hard"), set(20, null, "hard"), set(20, null, "hard")],
  ...over,
});
const NOW = new Date(2026, 10, 8, 19, 0);

describe("quick log", () => {
  it("names the log from its exercises", () => {
    expect(defaultTitle([entry()])).toBe("Push Ups");
    expect(defaultTitle([entry(), entry({ name: "Pull Ups" })])).toBe("Push Ups and Pull Ups");
    expect(defaultTitle([entry(), entry({ name: "Pull Ups" }), entry({ name: "Dips" })])).toBe("Push Ups and 2 more");
    expect(defaultTitle([])).toBe("Workout");
  });
  it("suggests a length and works out the start", () => {
    expect(suggestedMinutes([entry()])).toBe(6);
    expect(suggestedMinutes([entry({ sets: [set(5)] })])).toBe(5);
    expect(totalSets([entry(), entry({ sets: [set(5)] })])).toBe(4);
    expect(startTime({ kind: "now" }, 10, NOW)?.getTime()).toBe(NOW.getTime() - 600_000);
    expect(startTime({ kind: "earlier", local: "2026-11-08T07:30" }, 10, NOW)?.getHours()).toBe(7);
    expect(startTime({ kind: "earlier", local: "" }, 10, NOW)).toBeNull();
  });
  it("explains what is missing before saving, naming the set", () => {
    expect(problem([entry()], { kind: "now" }, 10, NOW)).toBeNull();
    expect(problem([], { kind: "now" }, 10, NOW)).toBe("Add at least one exercise.");
    expect(problem([entry({ name: " " })], { kind: "now" }, 10, NOW)).toBe("Name each exercise.");
    expect(problem([entry({ sets: [] })], { kind: "now" }, 10, NOW)).toBe("Add a set for Push Ups.");
    expect(problem([entry({ sets: [set(10), set(null)] })], { kind: "now" }, 10, NOW)).toBe("Enter the reps for set 2 of Push Ups.");
    expect(problem([entry({ sets: [set(null)] })], { kind: "now" }, 10, NOW)).toBe("Enter the reps for Push Ups.");
    expect(problem([entry({ tracking: "time", sets: [set(null)], name: "Plank" })], { kind: "now" }, 10, NOW)).toBe("Enter the seconds held for Plank.");
    expect(problem([entry({ loadMode: "assisted", name: "Pull Up", sets: [set(8, 20), set(6)] })], { kind: "now" }, 10, NOW)).toBe("Enter assistance for set 2 of Pull Up, or 0 for bodyweight.");
    expect(problem([entry({ sets: Array.from({ length: 21 }, () => set(5)) })], { kind: "now" }, 10, NOW)).toBe("Log up to 20 sets for Push Ups.");
    expect(problem([entry()], { kind: "now" }, 0, NOW)).toMatch(/how long/);
    expect(problem([entry()], { kind: "earlier", local: "2026-11-08T21:00" }, 10, NOW)).toBe("That time is in the future.");
  });
  it("saves each set with its own reps, weight and feel", () => {
    const sets = quickSets(
      [
        entry({ sets: [set(12, null, "good"), set(10, null, "hard"), set(8)] }),
        entry({ key: "b", exerciseId: null, name: "Chest Press", equipment: "machine", sets: [set(10, 40), set(8, 45, "max")] }),
        entry({ key: "c", exerciseId: "plank", tracking: "time", sets: [set(45, null, "good")] }),
        entry({ key: "d", exerciseId: "apu", loadMode: "assisted", sets: [set(8, 20), set(6, 0)] }),
      ],
      new Map([["b", "new-press"]]),
      "lb",
    );
    expect(sets).toEqual([
      { exercise_id: "push", set_no: 1, weight_kg: null, reps: 12, duration_sec: null, rpe: 7.5 },
      { exercise_id: "push", set_no: 2, weight_kg: null, reps: 10, duration_sec: null, rpe: 9 },
      { exercise_id: "push", set_no: 3, weight_kg: null, reps: 8, duration_sec: null, rpe: null },
      { exercise_id: "new-press", set_no: 1, weight_kg: 18.14, reps: 10, duration_sec: null, rpe: null },
      { exercise_id: "new-press", set_no: 2, weight_kg: 20.41, reps: 8, duration_sec: null, rpe: 10 },
      { exercise_id: "plank", set_no: 1, weight_kg: null, reps: null, duration_sec: 45, rpe: 7.5 },
      { exercise_id: "apu", set_no: 1, weight_kg: null, assistance_kg: 9.07, reps: 8, duration_sec: null, rpe: null },
      { exercise_id: "apu", set_no: 2, weight_kg: null, assistance_kg: 0, reps: 6, duration_sec: null, rpe: null },
    ]);
  });
  it("adds a set as a copy of the last one, without its feel", () => {
    expect(withAddedSet([set(10, 40, "hard")], "n")).toEqual([set(10, 40, "hard"), { key: "n", amount: 10, weight: 40, feel: null }]);
    expect(withAddedSet([], "n")).toEqual([{ key: "n", amount: null, weight: null, feel: null }]);
    const full = Array.from({ length: 20 }, () => set(5));
    expect(withAddedSet(full, "n")).toBe(full);
  });
  it("starts from last time's sets, in the user's units", () => {
    const rows = [
      { weightKg: 40, addedKg: 2.5, reps: 10, durationSec: null, assistanceKg: null },
      { weightKg: null, reps: 8, durationSec: null, assistanceKg: 20 },
    ];
    expect(setsFromLastTime(rows, { tracking: "reps", assisted: false, units: "kg" }, (i) => `k${i}`)).toEqual([
      { key: "k0", amount: 10, weight: 42.5, feel: null },
      { key: "k1", amount: 8, weight: null, feel: null },
    ]);
    expect(setsFromLastTime(rows, { tracking: "reps", assisted: true, units: "kg" }, (i) => `k${i}`).map((s) => s.weight)).toEqual([null, 20]);
    expect(setsFromLastTime([{ weightKg: null, reps: null, durationSec: 45, assistanceKg: null }], { tracking: "time", assisted: false, units: "kg" }, () => "t")[0].amount).toBe(45);
  });
  it("counts for the weekly goal only with 6 or more sets", () => {
    expect([countsForWeeklyGoal(5), countsForWeeklyGoal(6)]).toEqual([false, true]);
  });
});

describe("quick log exercise picker", () => {
  const lib = [
    { id: "1", name: "Pull Ups", equipment: "bodyweight" },
    { id: "2", name: "Lat Pulldown", equipment: "cable" },
    { id: "3", name: "Chest Press", equipment: "machine" },
    { id: "4", name: "Assisted Pull Up", equipment: "machine" },
  ];
  it("lists recent first, then everything A to Z", () => {
    const r = pickerList(lib, { query: "", equipment: null, recentIds: ["3", "gone", "1"] });
    expect(r.recent.map((e) => e.id)).toEqual(["3", "1"]);
    expect(r.all.map((e) => e.name)).toEqual(["Assisted Pull Up", "Chest Press", "Lat Pulldown", "Pull Ups"]);
    expect(r.exact).toBeNull();
  });
  it("searches by every word, names starting with it first, and hides recent", () => {
    const r = pickerList(lib, { query: "pull", equipment: null, recentIds: ["1"] });
    expect(r.recent).toEqual([]);
    expect(r.all.map((e) => e.name)).toEqual(["Pull Ups", "Assisted Pull Up", "Lat Pulldown"]);
    expect(pickerList(lib, { query: "pull lat", equipment: null, recentIds: [] }).all.map((e) => e.id)).toEqual(["2"]);
    expect(pickerList(lib, { query: " chest press ", equipment: null, recentIds: [] }).exact?.id).toBe("3");
  });
  it("filters by equipment", () => {
    expect(pickerList(lib, { query: "", equipment: "machine", recentIds: ["1"] }).all.map((e) => e.id)).toEqual(["4", "3"]);
  });
  it("keeps the most recent distinct exercises", () => {
    expect(recentExerciseIds([{ exercise_id: "a" }, { exercise_id: "b" }, { exercise_id: "a" }, { exercise_id: "c" }], 2)).toEqual(["a", "b"]);
  });
});
