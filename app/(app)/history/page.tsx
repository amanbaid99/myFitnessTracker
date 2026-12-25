import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataError } from "@/components/data-error";
import { MonthCalendar } from "@/components/history/month-calendar";
import { HistoryTimeline } from "@/components/history/history-timeline";
import { getHistoryDetails } from "@/lib/history-data";
import { ScreenHeader } from "@/components/screen-header";
import { getAllFinishedWorkouts, load } from "@/lib/data";
import { HISTORY_PAGE } from "@/lib/history";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "History" };

export default async function HistoryPage() {
  const supabase = await createClient();
  const result = await load(async () => {
    const workouts = await getAllFinishedWorkouts(supabase);
    // Only the first batch's counts load here; the list asks for the rest as they scroll into view.
    const { details, unavailable } = await getHistoryDetails(supabase, workouts.slice(0, HISTORY_PAGE).map((w) => w.id));
    return { unavailable, workouts: workouts.map(({ id, routineName, startedAt, endedAt, source }) => ({ id, routineName, startedAt, endedAt, source, workingSets: details.get(id)?.workingSets ?? null, recapReady: details.get(id)?.recapReady ?? null })) };
  });

  return (
    <>
      <ScreenHeader title="History" subtitle="Your training, one session at a time." />
      {result.error === null && result.data.workouts.length > 0 && <MonthCalendar workouts={result.data.workouts} />}
      <Button asChild variant="outline" className="mb-4 w-full"><Link href="/log"><Plus /> Log a workout</Link></Button>
      {result.error !== null ? (
        <DataError message={result.error} />
      ) : <HistoryTimeline workouts={result.data.workouts} metadataUnavailable={result.data.unavailable} />}

    </>
  );
}
