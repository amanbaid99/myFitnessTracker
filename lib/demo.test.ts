import { describe, expect, it } from "vitest";
import { demoHistory, demoLastDone, demoProgress, demoSessions, demoWeeklyReview, DEMO_LAST_DONE, DEMO_NEXT_ROUTINE_ID, DEMO_PREVIOUS, DEMO_PRS, DEMO_ROUTINES, demoRoutine } from "./demo";
import { analysisWeek } from "./analysis-week";
import { weekStreak } from "./progress";
import { MUSCLE_GROUPS, EQUIPMENT } from "./muscles";
import { suggestNextRoutineId } from "./rotation";
import { buildSession } from "./session";

const exercises = DEMO_ROUTINES.flatMap((r) => r.exercises.map((e) => e.exercise));

describe("demo data", () => {
  it("uses unique exercise ids and the app's vocabulary", () => {
    expect(new Set(exercises.map((e) => e.id)).size).toBe(exercises.length);
    for (const e of exercises) {
      expect(EQUIPMENT).toContain(e.equipment);
      for (const m of e.muscleGroups) expect(MUSCLE_GROUPS).toContain(m);
    }
  });

  it("has last session sets for every exercise, and a PR for every one counted in reps", () => {
    for (const e of exercises) {
      expect(DEMO_PREVIOUS.get(e.id)?.length).toBeGreaterThan(0);
      expect(DEMO_PRS.has(e.id)).toBe(e.tracking === "reps");
    }
  });

  it("includes a timed plank with times from last session", () => {
    const plank = exercises.find((e) => e.name === "Plank")!;
    expect(plank.tracking).toBe("time");
    expect(DEMO_PREVIOUS.get(plank.id)!.map((s) => s.durationSec)).toEqual([45, 45, 40]);
  });

  it("builds a session with a ramp-up on the first exercise and an aim everywhere", () => {
    for (const routine of DEMO_ROUTINES) {
      const session = buildSession(routine.exercises, DEMO_PREVIOUS, []);
      expect(session[0].warmups.length).toBeGreaterThan(0);
      expect(session.slice(1).every((s) => s.warmups.length === 0)).toBe(true);
      // Timed exercises (the plank) have no aim; they start at last time's holds.
      session.forEach((s, i) => expect(s.aim !== null).toBe(routine.exercises[i].exercise.tracking === "reps"));
    }
  });

  it("puts the least recently trained day next, as the real rotation would", () => {
    const finished = DEMO_ROUTINES.map((r) => ({
      id: `w-${r.id}`,
      routineId: r.id,
      startedAt: DEMO_LAST_DONE.get(r.id)!,
      endedAt: DEMO_LAST_DONE.get(r.id)!,
      source: "app" as const,
    }));
    expect(suggestNextRoutineId(DEMO_ROUTINES, finished)).toBe(DEMO_NEXT_ROUTINE_ID);
    expect(demoRoutine(DEMO_NEXT_ROUTINE_ID)).not.toBeNull();
    expect(demoRoutine("nope")).toBeNull();
  });
});

it("keeps today's sample activity in the past, even before 7am",()=>{
  const now=new Date("2026-11-05T00:01:00Z");
  const data=demoProgress(now);
  expect(data.workoutDates.every(iso=>Date.parse(iso)<=now.getTime())).toBe(true);
  expect(data.muscleRows.every(row=>Date.parse(row.startedAt)<=now.getTime())).toBe(true);
  expect(data.reports.rows.at(-1)?.target).toBe(3);
  expect(data.reports.rows.every((row,i,rows)=>i===0||rows[i-1].week_start<row.week_start)).toBe(true);
});

describe("one sample log for every demo screen", () => {
  // Every weekday, including Monday mornings before the 7am sample time.
  const days = ["2026-12-21T06:00:00Z", "2026-12-22T12:00:00Z", "2026-12-23T12:00:00Z", "2026-12-24T12:00:00Z", "2026-12-25T12:00:00Z", "2026-12-26T12:00:00Z", "2026-12-27T20:00:00Z"].map((d) => new Date(d));

  it.each(days)("Today, History and Progress agree on %s", (now) => {
    const today = demoSessions(now).map((s) => new Date(s.startedAt));
    const history = demoHistory(now).filter((w) => w.source === "app").map((w) => new Date(w.startedAt));
    const progress = demoProgress(now).workoutDates.map((d) => new Date(d));
    expect(weekStreak(history, now)).toBe(weekStreak(today, now));
    expect(weekStreak(progress, now)).toBe(weekStreak(today, now));
    expect(weekStreak(today, now)).toBeGreaterThanOrEqual(9);
    const week = analysisWeek(now.toISOString());
    const thisWeek = today.filter((d) => d.toISOString() >= week.startAt && d.toISOString() < week.nextAt).length;
    expect(thisWeek).toBeGreaterThan(0);
    expect(demoProgress(now).reports.rows.at(-1)?.workouts).toBe(thisWeek);
    expect(demoWeeklyReview(now).details.workoutCount).toBe(thisWeek);
    expect(today.every((d) => d.getTime() <= now.getTime())).toBe(true);
  });

  it("names History entries after the plan's days and keeps Push next", () => {
    const now = days[3];
    const names = new Set(demoHistory(now).map((w) => w.routineName));
    expect([...names].sort()).toEqual(["Legs", "Pull", "Push", "Starting weights"]);
    const last = demoLastDone(now);
    expect(last.get("push")! < last.get("pull")!).toBe(true);
    expect(last.get("pull")! < last.get("legs")!).toBe(true);
  });
});
