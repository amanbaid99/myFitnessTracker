import { describe, expect, it } from "vitest";
import { homeTrainingOverview, trainingOverviewEmpty, type OverviewSnapshot } from "./home-training-overview";

const now = "2026-11-12T06:00:00Z";
const analysis = { highlights: ["Bench reps have stayed repeatable."], watch: "The week is incomplete.", nextFocus: "Follow the next planned target on bench." };
const row = (period_start: string, coveredThrough: string, rich = true): OverviewSnapshot => ({ period_start, title: "A steady e1RM week", summary: "Two workouts done. Bench held its reps. Keep the planned rhythm.", details: { coveredThrough, ...(rich ? { analysis } : {}) } });

describe("Home weekly analysis preview", () => {
  it("shows the week's headline in plain words and its next step", () => {
    const result = homeTrainingOverview([row("2026-11-09", "2026-11-12T05:00:00Z")], now)!;
    expect(result.title).toBe("A steady estimated max week");
    expect(result.next).toBe(analysis.nextFocus);
    expect(result.periodStart).toBe("2026-11-09");
  });
  it("falls back to the summary's last sentence when there is no structured next step", () => {
    expect(homeTrainingOverview([row("2026-11-09", "2026-11-12T05:00:00Z", false)], now)?.next).toBe("Keep the planned rhythm.");
  });
  it("prefers the newest current analysis, then last week's", () => {
    const previous = row("2026-11-02", "2026-11-08T05:00:00Z");
    const older = row("2026-11-09", "2026-11-10T05:00:00Z");
    const newer = row("2026-11-09", "2026-11-12T05:00:00Z");
    expect(homeTrainingOverview([previous, older, newer], now)?.coveredThrough).toBe(newer.details.coveredThrough);
    expect(homeTrainingOverview([previous], now)?.periodStart).toBe("2026-11-02");
    expect(homeTrainingOverview([{ ...newer, title: " " }, previous], now)?.periodStart).toBe("2026-11-02");
  });
  it("shows nothing for older weeks or no rows", () => {
    expect(homeTrainingOverview([row("2026-10-26", "2026-11-01T06:00:00Z")], now)).toBeNull();
    expect(homeTrainingOverview([], now)).toBeNull();
  });
  it("changes weeks at Monday midnight in India, not the device's day", () => {
    const sunday = row("2026-11-02", "2026-11-08T18:00:00Z");
    const monday = row("2026-11-09", "2026-11-09T06:00:00Z");
    expect(homeTrainingOverview([sunday, monday], "2026-11-08T18:29:59Z")?.periodStart).toBe("2026-11-02");
    expect(homeTrainingOverview([sunday, monday], "2026-11-08T18:30:00Z")?.periodStart).toBe("2026-11-09");
  });
  it("has plain empty and error copy", () => {
    expect(trainingOverviewEmpty({ failed: true, hasWorkout: true })).toBe("Couldn't load your weekly analysis.");
    expect(trainingOverviewEmpty({ failed: false, hasWorkout: true })).toContain("on its way");
    expect(trainingOverviewEmpty({ failed: false, hasWorkout: false })).toContain("first workout");
  });
});
