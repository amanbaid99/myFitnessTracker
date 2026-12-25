import type { SupabaseClient } from "@supabase/supabase-js";
import { bodyweightOnlyIds } from "./history";

/** Counts stay in Postgres, with owner RLS on both embedded relationships. */
export async function getHistoryDetails(supabase: SupabaseClient, ids: string[]) {
  if (!ids.length) return { details: new Map<string, { workingSets: number; recapReady: boolean }>(), unavailable: false };
  try {
  const { data, error } = await supabase.from("workouts")
    .select("id,sets(count),insights(count)").in("id", ids)
    .eq("sets.set_type", "working").is("sets.deleted_at", null)
    .eq("insights.kind", "workout_review");
  const details = new Map<string, { workingSets: number; recapReady: boolean }>();
  if (!error) for (const row of data ?? []) details.set(row.id, { workingSets: row.sets[0]?.count ?? 0, recapReady: (row.insights[0]?.count ?? 0) > 0 });
  return { details, unavailable: Boolean(error) };
  } catch { return { details: new Map<string, { workingSets: number; recapReady: boolean }>(), unavailable: true }; }
}

/** Ids of the given workouts done with bodyweight exercises only. Ten workouts per read keeps each under the API's row cap. */
export async function getBodyweightOnly(supabase: SupabaseClient, ids: string[]): Promise<string[]> {
  const rows: { workoutId: string; equipment: string | null }[] = [];
  for (let i = 0; i < ids.length; i += 10) {
    const { data, error } = await supabase.from("sets").select("workout_id, exercises(equipment)")
      .in("workout_id", ids.slice(i, i + 10)).eq("set_type", "working").is("deleted_at", null).limit(1000);
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as unknown as { workout_id: string; exercises: { equipment: string } | null }[]) rows.push({ workoutId: r.workout_id, equipment: r.exercises?.equipment ?? null });
  }
  return [...bodyweightOnlyIds(rows)];
}
