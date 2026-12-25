import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { withOptionalHistoryCols } from "@/lib/history-cols";
import { bodyWeightsCsv, exportFileName, localStamp, safeTimeZone, workoutsCsv, type ExportKind, type ExportSet, type ExportWorkout } from "@/lib/export";

// Always the person's own, current data; never cached.
export const dynamic = "force-dynamic";

const PAGE = 1000;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Every row a paged query returns, PAGE at a time (PostgREST caps each answer). */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return out;
  }
}

async function workoutsFile(supabase: SupabaseClient, units: "kg" | "lb", tz: string) {
  const workoutRows = await all<Record<string, unknown>>(async (from, to) => {
    const res = await withOptionalHistoryCols("id, started_at, ended_at, source, routines(name)", (cols) =>
      supabase.from("workouts").select(cols).not("ended_at", "is", null).is("cancelled_at", null).order("started_at").order("id").range(from, to));
    return { data: res.data as unknown as Record<string, unknown>[] | null, error: res.error };
  });
  const workouts: ExportWorkout[] = workoutRows.map((w) => {
    const title = (w.title as string | null | undefined) ?? (w.workout_customizations as { name: string } | null)?.name ?? (w.routines as { name: string } | null)?.name;
    return {
      id: w.id as string,
      name: title ?? (w.source === "baseline" ? "Starting weights" : w.source === "sheet_import" ? "Imported workout" : "Workout"),
      startedAt: w.started_at as string,
      endedAt: w.ended_at as string,
    };
  });
  const finished = new Set(workouts.map((w) => w.id));
  const setRows = await all<Record<string, unknown>>((from, to) =>
    supabase.from("sets").select("*").is("deleted_at", null).order("logged_at").order("id").range(from, to));
  const sets: ExportSet[] = setRows
    .filter((s) => finished.has(s.workout_id as string))
    .map((s) => ({
      workoutId: s.workout_id as string,
      exerciseId: s.exercise_id as string,
      setNo: Number(s.set_no),
      setType: s.set_type as ExportSet["setType"],
      weightKg: num(s.weight_kg),
      addedKg: num(s.added_kg) ?? 0,
      reps: num(s.reps),
      durationSec: num(s.duration_sec),
      assistanceKg: num(s.assistance_kg),
      rpe: num(s.rpe),
      loggedAt: s.logged_at as string,
    }));
  const ids = [...new Set(sets.map((s) => s.exerciseId))];
  const names = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from("exercises").select("id, name").in("id", ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    for (const e of data ?? []) names.set(e.id as string, e.name as string);
  }
  return workoutsCsv(workouts, sets, names, units, tz);
}

async function bodyWeightFile(supabase: SupabaseClient, units: "kg" | "lb") {
  const rows = await all<{ measured_on: string; weight_kg: number }>((from, to) =>
    supabase.from("body_weights").select("measured_on, weight_kg").order("measured_on").range(from, to));
  return bodyWeightsCsv(rows.map((r) => ({ day: r.measured_on, weightKg: Number(r.weight_kg) })), units);
}

/** GET /api/export?kind=workouts|body-weight&tz=Area/City: the signed-in person's data as CSV. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const kind: ExportKind | null = params.get("kind") === "workouts" ? "workouts" : params.get("kind") === "body-weight" ? "body-weight" : null;
  if (!kind) return new Response("Unknown export.", { status: 400 });
  const tz = safeTimeZone(params.get("tz"));
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return new Response("Sign in to export your data.", { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("units").eq("id", userId).maybeSingle();
  const units = profile?.units === "lb" ? "lb" : "kg";
  try {
    const csv = kind === "workouts" ? await workoutsFile(supabase, units, tz) : await bodyWeightFile(supabase, units);
    const day = localStamp(new Date().toISOString(), tz).slice(0, 10);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFileName(kind, day)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("Could not read your data. Try again.", { status: 500 });
  }
}
