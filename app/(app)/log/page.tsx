import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { ScreenHeader } from "@/components/screen-header";
import { QuickLogForm } from "@/components/quick-log/quick-log-form";
import { recentExerciseIds } from "@/lib/quick-log";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Log a workout" };

/** Log a workout done outside the logger, from Today or History. */
export default async function LogPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const [profile, exercises, recent] = await Promise.all([
    supabase.from("profiles").select("units").eq("id", claims?.claims.sub ?? "").maybeSingle(),
    supabase.from("exercises").select("*").is("archived_at", null).order("name"),
    // The picker lists what was done lately first; an error just means no Recent section.
    supabase.from("sets").select("exercise_id").is("deleted_at", null).order("logged_at", { ascending: false }).limit(300),
  ]);
  return (
    <>
      <BackLink fallback="/" label="Today" />
      <ScreenHeader title="Log a workout" subtitle="Something you did outside a planned workout, like push-ups at home." />
      <QuickLogForm
        recentIds={recentExerciseIds((recent.data ?? []) as { exercise_id: string }[])}
        units={profile.data?.units === "lb" ? "lb" : "kg"}
        library={(exercises.data ?? []).map((e) => ({ id: e.id as string, name: e.name as string, equipment: e.equipment as string, loadMode: e.load_mode === "assisted" ? "assisted" : "standard", tracking: e.tracking === "time" ? "time" : "reps" }))}
      />
    </>
  );
}
