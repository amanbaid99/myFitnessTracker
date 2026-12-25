import Link from "next/link";
import ReactMarkdown from "react-markdown";
import { RotateCcw, Sparkles } from "lucide-react";
import { MuscleMap } from "@/components/anatomy/muscle-map";
import { MD } from "@/components/compact-markdown";
import type { WeekAnalysisState } from "@/lib/analysis-week";
import type { WeeklyReview } from "@/lib/insights";
import { MASK } from "@/lib/mask";
import { reviewParts } from "@/lib/review-preview";
import { analysisDetail, evidenceLabel, plainWords, type AnalysisBasis } from "@/lib/analysis-review";
import { AnalysisDetails, NextStep, WhyDetails } from "@/components/analysis-details";
import { AnalysisRefresh } from "./analysis-refresh";

export const WEEK_MAP_NOTE = "Each working set counts once for the main muscle of its exercise and half for each supporting muscle, Monday to Sunday India time. The most worked muscle is 100% and darkest; the rest are shown against it. Warm-ups and deleted sets do not count. It is a guide, not a measure of muscle activation or growth.";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The message when there is no analysis to show, by state and week. */
function emptyCopy(state: Exclude<WeekAnalysisState, "ready">, last: boolean): { title: string; body: string } {
  if (state === "error") return { title: "Couldn't load the analysis", body: "This is usually a weak connection. Your workouts are safe. Try again in a moment." };
  if (state === "no-workouts") return last
    ? { title: "No workouts last week", body: "There was nothing to analyse for that week." }
    : { title: "No workouts yet this week", body: "Your analysis appears here after your first workout of the week." };
  return last
    ? { title: "No analysis for last week", body: "It is written after each workout analysis, and none was saved for that week." }
    : { title: "Analysis on its way", body: "It is written after your workout analysis finishes, usually within a minute or two." };
}

/**
 * The weekly analysis page body: one card (headline and Next time first,
 * the reasoning behind Why), then the week's body heatmap and a link to the
 * other week. No tabs or four-week card since 25 Dec (Aman).
 */
export function WeekAnalysis({ review, state, workload, range, which, basePath, refresh }: {
  review: WeeklyReview | null;
  state: WeekAnalysisState;
  /** Null when the muscle data could not be loaded. */
  workload: Record<string, number> | null;
  range: string;
  which: "this" | "last";
  /** The page's own path; the other-week link adds ?week=last. */
  basePath: string;
  refresh?: { workoutId: string; weekStart: string; demo?: boolean };
}) {
  const last = which === "last";
  const href = last ? `${basePath}?week=last` : basePath;
  const parts = review && state === "ready" ? reviewParts(review.summary) : null;
  const count = review?.details.workoutCount;
  const empty = state === "ready" ? null : emptyCopy(state, last);
  const analysis = analysisDetail(review?.details.analysis);
  const evidence = (basis: AnalysisBasis | undefined) => basis && <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
    <span className="font-medium">{evidenceLabel(basis)}.</span>{" "}
    {basis.historyAvailable ? `${plural(basis.sessions, "app session")} across ${plural(basis.trainingDays, "training day")}${basis.comparableLifts == null ? "; lift comparisons unavailable" : `; ${plural(basis.comparableLifts, "repeated lift")}`}.` : "Some history could not be loaded; no trend is assumed."}
  </p>;
  return (
    <>
      <header className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight">{last ? "Last week" : "Your week"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{range}</p>
      </header>
      <section aria-label="Weekly analysis" className={`rounded-2xl border bg-card p-5 ${MASK}`}>
        <div className="flex items-center gap-2"><Sparkles className="size-4 text-primary" aria-hidden /><h2 className="text-sm font-semibold">Analysis</h2></div>
        {review && parts ? <>
          <p className="mt-3 text-lg font-semibold leading-snug">{plainWords(review.title)}</p>
          {analysis ? <NextStep text={analysis.nextFocus} /> : parts.focus && <NextStep text={plainWords(parts.focus)} />}
          <WhyDetails>
            {(analysis ? review.summary : parts.body) && <div className="mt-1 text-sm leading-relaxed text-muted-foreground"><ReactMarkdown components={MD} skipHtml>{plainWords(analysis ? review.summary : parts.body)}</ReactMarkdown></div>}
            {analysis && <AnalysisDetails analysis={analysis} withNext={false} />}
            {evidence(review.details.basis)}
          </WhyDetails>
          <p className="mt-1 text-xs text-muted-foreground">Based on {typeof count === "number" ? `${plural(count, "completed workout")}` : "your completed workouts"}. Updated after each workout analysis.</p>
        </> : empty && <div role={state === "error" ? "alert" : "status"}>
          <p className="mt-3 font-medium">{empty.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{empty.body}</p>
          {state === "error" && <Link href={href} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary"><RotateCcw className="size-4" aria-hidden />Try again</Link>}
        </div>}
        {refresh && <AnalysisRefresh key={refresh.weekStart} {...refresh} previousGeneration={review?.details.generatedAt} />}
      </section>
      <div className="mt-4">
        {workload ? <MuscleMap title={last ? "Muscles worked last week" : "Muscles worked this week"} workload={workload} note={WEEK_MAP_NOTE} />
          : <p role="alert" className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">Couldn&apos;t load the muscle map. <Link href={href} className="font-medium text-primary underline underline-offset-4">Try again</Link></p>}
      </div>
      <Link href={last ? basePath : `${basePath}?week=last`} replace className="mt-3 flex min-h-11 items-center justify-center text-sm font-medium text-primary">{last ? "Back to this week" : "See last week"}</Link>
    </>
  );
}
