import { analysisDetail, plainWords } from "./analysis-review";
import { analysisWeek, previousWeek } from "./analysis-week";
import { newestWeeklyReview, type WeeklyReview } from "./insights";
import { reviewParts } from "./review-preview";

export type OverviewSnapshot = WeeklyReview & { period_start: string };
export interface HomeTrainingOverview {
  /** The week's headline, in plain words. */
  title: string;
  /** The one thing to do next, when the analysis has one. */
  next: string | null;
  periodStart: string;
  coveredThrough?: string;
}

/**
 * Today's preview of the weekly analysis (Aman, 25 Dec; replaces the
 * four-week overview of 12 Nov): the newest saved analysis for this week,
 * else last week's. India-time weeks, like the analysis itself. Pure.
 */
export function homeTrainingOverview(rows: OverviewSnapshot[], nowIso: string): HomeTrainingOverview | null {
  const current = analysisWeek(nowIso);
  for (const week of [current, previousWeek(current)]) {
    const latest = newestWeeklyReview(rows.filter(r => r.period_start === week.start && r.title?.trim() && r.summary?.trim()));
    if (!latest) continue;
    const title = latest.title.trim();
    const next = analysisDetail(latest.details?.analysis)?.nextFocus ?? reviewParts(latest.summary).focus;
    return { title: plainWords(title), next: next ? plainWords(next) : null, periodStart: week.start, coveredThrough: latest.details?.coveredThrough };
  }
  return null;
}

export function trainingOverviewEmpty(o: { failed: boolean; hasWorkout: boolean }): string {
  if (o.failed) return "Couldn't load your weekly analysis.";
  return o.hasWorkout ? "Your weekly analysis is on its way." : "Your weekly analysis appears after your first workout of the week.";
}
