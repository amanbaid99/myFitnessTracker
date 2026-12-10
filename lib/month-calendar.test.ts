import { describe, expect, it } from "vitest";
import { earliestMonth, hoursText, monthCount, monthGrid, monthMinutes, shiftMonth } from "./month-calendar";

const at = (y: number, m: number, d: number, h = 7) => new Date(y, m, d, h).toISOString();

describe("monthGrid", () => {
  const now = new Date(2026, 11, 10, 12);
  const workouts = [{ id: "a", startedAt: at(2026, 11, 1) }, { id: "b", startedAt: at(2026, 11, 10, 18) }, { id: "c", startedAt: at(2026, 11, 10, 7) }];
  const grid = monthGrid(2026, 11, workouts, now);

  it("covers the month in whole weeks, Monday first", () => {
    expect(grid).toHaveLength(5); // 30 Nov to 3 Jan
    expect(grid[0][0].key).toBe("2026-11-30");
    expect(grid[0][0].inMonth).toBe(false);
    expect(grid[4][6].key).toBe("2027-01-03");
    expect(grid.flat().every((d) => d.date.getDay() === (grid.flat().indexOf(d) % 7 + 1) % 7)).toBe(true);
  });

  it("puts workouts on their day, oldest first, and marks today and future days", () => {
    const day = grid.flat().find((d) => d.key === "2026-12-10")!;
    expect(day.today).toBe(true);
    expect(day.workouts.map((w) => w.id)).toEqual(["c", "b"]);
    expect(grid.flat().find((d) => d.key === "2026-12-01")!.workouts.map((w) => w.id)).toEqual(["a"]);
    expect(grid.flat().find((d) => d.key === "2026-12-11")!.future).toBe(true);
  });
});

describe("month helpers", () => {
  it("counts a month's workouts", () => {
    expect(monthCount(2026, 11, [{ startedAt: at(2026, 11, 1) }, { startedAt: at(2026, 10, 30) }])).toBe(1);
  });
  it("steps across years", () => {
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
  });
  it("finds the earliest month", () => {
    expect(earliestMonth([{ startedAt: at(2026, 8, 5) }, { startedAt: at(2026, 10, 1) }], new Date(2026, 11, 10))).toEqual({ year: 2026, month: 8 });
    expect(earliestMonth([], new Date(2026, 11, 10))).toEqual({ year: 2026, month: 11 });
  });
});

describe("monthMinutes and hoursText", () => {
  const w = (d: number, min: number, source = "app") => ({ startedAt: at(2026, 11, d), endedAt: new Date(Date.parse(at(2026, 11, d)) + min * 60000).toISOString(), source });
  it("sums app workouts in the month only", () => {
    expect(monthMinutes(2026, 11, [w(1, 60), w(2, 72), w(3, 30, "import")])).toBe(132);
    expect(monthMinutes(2026, 10, [w(1, 60)])).toBe(0);
  });
  it("formats hours and minutes", () => {
    expect(hoursText(132)).toBe("2h 12m");
    expect(hoursText(120)).toBe("2h");
    expect(hoursText(45)).toBe("45m");
  });
});
