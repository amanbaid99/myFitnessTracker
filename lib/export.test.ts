import { describe, expect, it } from "vitest";
import { bodyWeightsCsv, csvCell, exportFileName, localStamp, safeTimeZone, workoutsCsv, type ExportSet } from "./export";
import { parseImport } from "./import/formats";

const set = (over: Partial<ExportSet>): ExportSet => ({
  workoutId: "w1", exerciseId: "bench", setNo: 1, setType: "working", weightKg: 60, addedKg: 0, reps: 8,
  durationSec: null, assistanceKg: null, rpe: null, loggedAt: "2026-06-02T12:40:00Z", ...over,
});
const names = new Map([["bench", "Barbell Bench Press"], ["pullup", "Pull-up"], ["plank", "Plank"]]);

describe("csvCell", () => {
  it("quotes commas, quotes and new lines", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(null)).toBe("");
    expect(csvCell(12.5)).toBe("12.5");
  });
  it("defuses text a spreadsheet would run as a formula", () => {
    expect(csvCell("=SUM(A1)", true)).toBe("'=SUM(A1)");
    expect(csvCell("@cmd", true)).toBe("'@cmd");
    expect(csvCell("Push day", true)).toBe("Push day");
  });
});

describe("time zone", () => {
  it("falls back to UTC for an unknown zone", () => {
    expect(safeTimeZone("Not/AZone")).toBe("UTC");
    expect(safeTimeZone(null)).toBe("UTC");
    expect(safeTimeZone("Asia/Kolkata")).toBe("Asia/Kolkata");
  });
  it("writes local date and time", () => {
    expect(localStamp("2026-06-02T12:35:00Z", "Asia/Kolkata")).toBe("2026-06-02 18:05");
    expect(localStamp("2026-06-02T23:30:00Z", "Asia/Kolkata")).toBe("2026-06-03 05:00");
  });
});

describe("workoutsCsv", () => {
  const workouts = [
    { id: "w2", name: "Pull", startedAt: "2026-06-04T12:00:00Z", endedAt: "2026-06-04T13:00:00Z" },
    { id: "w1", name: "Push, heavy", startedAt: "2026-06-02T12:35:00Z", endedAt: "2026-06-02T13:47:00Z" },
  ];
  const sets = [
    set({ setNo: 2, loggedAt: "2026-06-02T12:45:00Z", weightKg: 60, addedKg: 2.5, rpe: 8 }),
    set({ setType: "warmup", weightKg: 30, reps: 10, loggedAt: "2026-06-02T12:38:00Z" }),
    set({ workoutId: "w2", exerciseId: "pullup", weightKg: null, addedKg: 10, reps: 6 }),
    set({ workoutId: "w2", exerciseId: "pullup", setNo: 2, weightKg: null, addedKg: 0, assistanceKg: 20, reps: 8, loggedAt: "2026-06-04T12:10:00Z" }),
    set({ workoutId: "w2", exerciseId: "plank", weightKg: null, reps: null, durationSec: 45, loggedAt: "2026-06-04T12:20:00Z" }),
    set({ workoutId: "open", reps: 5 }),
  ];
  const csv = workoutsCsv(workouts, sets, names, "kg", "Asia/Kolkata");
  const lines = csv.trim().split("\r\n");

  it("lists workouts oldest first and sets in logged order, leaving out unfinished workouts", () => {
    expect(lines[0]).toBe("Date,Workout,Duration (min),Exercise,Type,Set,Weight,Added weight,Assistance,Unit,Reps,Seconds,RPE");
    expect(lines.slice(1)).toEqual([
      '2026-06-02 18:05,"Push, heavy",72,Barbell Bench Press,warmup,1,30,,,kg,10,,',
      '2026-06-02 18:05,"Push, heavy",72,Barbell Bench Press,working,2,62.5,,,kg,8,,8',
      "2026-06-04 17:30,Pull,60,Pull-up,working,1,,10,,kg,6,,",
      "2026-06-04 17:30,Pull,60,Pull-up,working,2,,,20,kg,8,,",
      "2026-06-04 17:30,Pull,60,Plank,working,1,,,,kg,,45,",
    ]);
  });

  it("shows weights in pounds for lb users", () => {
    const lb = workoutsCsv([workouts[1]], [set({})], names, "lb", "UTC");
    expect(lb.split("\r\n")[1]).toContain(",132.3,,,lb,8,");
  });

  it("is read back by the Repd import", () => {
    const parsed = parseImport(csv);
    if ("error" in parsed) throw new Error(parsed.error);
    expect(parsed.format).toBe("template");
    expect(parsed.fileUnit).toBe("kg");
    expect(parsed.workouts).toHaveLength(2);
    expect(parsed.workouts[0].sets.map((s) => [s.exercise, s.setType, s.weight, s.reps])).toEqual([
      ["Barbell Bench Press", "warmup", 30, 10],
      ["Barbell Bench Press", "working", 62.5, 8],
    ]);
    expect(parsed.workouts[1].sets.at(-1)).toMatchObject({ exercise: "Plank", durationSec: 45, reps: null });
  });
});

describe("bodyWeightsCsv", () => {
  it("lists days oldest first in the person's unit", () => {
    expect(bodyWeightsCsv([{ day: "2026-06-03", weightKg: 80 }, { day: "2026-06-01", weightKg: 80.4 }], "kg")).toBe("Date,Weight,Unit\r\n2026-06-01,80.4,kg\r\n2026-06-03,80,kg\r\n");
  });
});

it("names files by kind and day", () => {
  expect(exportFileName("body-weight", "2026-12-25")).toBe("repd-body-weight-2026-12-25.csv");
});
