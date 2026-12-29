/**
 * Changes to a day's exercises, shared by the plan editor and the workout
 * screen. Browser Supabase client; RLS keeps every write to the signed-in
 * user's own rows.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { friendlyError as plainError } from "./friendly-error";
import type { ExercisePick } from "@/components/plan/add-exercise";
import type { ExerciseEdits } from "@/components/plan/exercise-sheet";
import type { RoutineExercise } from "./data";
import type { TemplateRoutine } from "./templates";
import { defaultTargets, slots, type Targets } from "./default-targets";
import { defaultTracking } from "./tracking";
import { moveIndex, reorderSlots, sortOrderUpdates } from "./reorder";

export type DbResult = { error: { message: string; code?: string } | null };

/** The exercise id for a pick, creating a new exercise when it is not in the library yet. */
export async function exerciseIdFor(supabase: SupabaseClient, pick: ExercisePick): Promise<{ id: string | null } & DbResult> {
  if (pick.exerciseId) {
    if (pick.muscleGroups !== undefined) {
      const { error } = await supabase.from("exercises").update({ muscle_groups: pick.muscleGroups }).eq("id", pick.exerciseId);
      if (error) return { id: null, error };
    }
    return { id: pick.exerciseId, error: null };
  }
  const { data, error } = await supabase
    .from("exercises")
    .insert({ name: pick.name, equipment: pick.equipment, per_hand: pick.equipment === "dumbbell", ...(pick.muscleGroups !== undefined ? { muscle_groups: pick.muscleGroups } : {}), tracking: pick.tracking ?? defaultTracking(pick.name), ...(pick.loadMode === "assisted" ? {load_mode:"assisted",default_assistance_kg:pick.defaultAssistanceKg ?? 0,weight_step_kg:pick.weightStepKg ?? 5,per_hand:false} : {}) })
    .select("id")
    .single();
  // The insert trigger infers timed holds by name. An explicit choice wins.
  if (!error && data && pick.tracking === "reps" && defaultTracking(pick.name) === "time") {
    const updated = await supabase.from("exercises").update({ tracking: "reps" }).eq("id", data.id);
    if (updated.error) return { id: null, error: updated.error };
  }
  return { id: data?.id ?? null, error };
}

export async function addExercise(
  supabase: SupabaseClient,
  routineId: string,
  items: RoutineExercise[],
  pick: ExercisePick,
  /** Defaults to what the day mostly uses (lib/default-targets). */
  targets?: Targets,
): Promise<DbResult & { exerciseId?: string }> {
  const { id, error } = await exerciseIdFor(supabase, pick);
  if (error || !id) return { error: error ?? { message: "Could not create the exercise." } };
  if (pick.exerciseId && pick.loadMode === "assisted") {
    const configured = await supabase.from("exercises").update({default_assistance_kg:pick.defaultAssistanceKg ?? 0,weight_step_kg:pick.weightStepKg ?? 5}).eq("id",id);
    if (configured.error) return configured;
  }
  const sort = items.length ? Math.max(...items.map((i) => i.sortOrder)) + 1 : 1;
  const t = pick.targets ?? targets ?? defaultTargets(id, slots(items));
  const { error: insertError } = await supabase.from("routine_exercises").insert({
    routine_id: routineId,
    exercise_id: id,
    sort_order: sort,
    target_sets: t.sets,
    target_reps: t.reps,
    rest_sec: t.restSec,
  });
  return { error: insertError, exerciseId: id };
}

/** Replaces the exercise in this slot, keeping its position, sets, reps and rest. */
export async function swapExercise(supabase: SupabaseClient, item: RoutineExercise, pick: ExercisePick): Promise<DbResult> {
  const { id, error } = await exerciseIdFor(supabase, pick);
  if (error || !id) return { error: error ?? { message: "Could not create the exercise." } };
  const res = await supabase.from("routine_exercises").update({ exercise_id: id }).eq("id", item.id);
  // Swapped for one of its alternates: it is the slot's exercise now, not an alternate.
  if (!res.error && item.alternates?.some((a) => a.id === id)) return removeAlternate(supabase, item, id);
  return res;
}

/** Adds another exercise this slot can be done as (Pull-up for Lat Pulldown). */
export async function addAlternate(supabase: SupabaseClient, item: RoutineExercise, pick: ExercisePick): Promise<DbResult> {
  const { id, error } = await exerciseIdFor(supabase, pick);
  if (error || !id) return { error: error ?? { message: "Could not create the exercise." } };
  if (id === item.exercise.id || item.alternates?.some((a) => a.id === id)) return { error: null };
  return supabase.from("routine_exercise_alternates").insert({
    routine_exercise_id: item.id,
    exercise_id: id,
    sort_order: item.alternates?.length ?? 0,
  });
}

export function removeAlternate(supabase: SupabaseClient, item: Pick<RoutineExercise, "id">, exerciseId: string): PromiseLike<DbResult> {
  return supabase.from("routine_exercise_alternates").delete().eq("routine_exercise_id", item.id).eq("exercise_id", exerciseId);
}

export function removeExercise(supabase: SupabaseClient, item: RoutineExercise): PromiseLike<DbResult> {
  return supabase.from("routine_exercises").delete().eq("id", item.id);
}

export async function moveExercise(
  supabase: SupabaseClient,
  items: RoutineExercise[],
  item: RoutineExercise,
  dir: -1 | 1,
): Promise<DbResult> {
  const from = items.indexOf(item);
  if (!items[from + dir]) return { error: null };
  // Through reorderExercises so days with repeated sort orders still move (swapping equal values did nothing).
  return reorderExercises(supabase, items, moveIndex(items.map((i) => i.id), from, from + dir));
}

/** Saves a whole new order from the Reorder sheet, writing only the rows that moved. */
export async function reorderExercises(
  supabase: SupabaseClient,
  items: RoutineExercise[],
  orderedIds: string[],
): Promise<DbResult> {
  const updates = sortOrderUpdates(items, orderedIds);
  const results = await Promise.all(
    updates.map((u) => supabase.from("routine_exercises").update({ sort_order: u.sortOrder }).eq("id", u.id)),
  );
  return results.find((r) => r.error) ?? { error: null };
}

/** One exercise slot of a customized workout (workout_customizations.items). */
type CustomItem = { id: string; exerciseId: string; targetSets: number; targetReps: number; restSec: number | null; alternateIds?: string[] };

/**
 * Changes a customized workout's exercises. They live in
 * workout_customizations.items, not in the plan, so the plan-row writes
 * (routine_exercises) matched no rows and nothing changed. The revision
 * check stops a stale screen from overwriting a newer edit, and an update
 * that changes no row is reported instead of passing silently.
 */
async function editCustomItems(
  supabase: SupabaseClient,
  workoutId: string,
  change: (items: CustomItem[]) => CustomItem[],
): Promise<DbResult> {
  const { data, error } = await supabase
    .from("workout_customizations")
    .select("items, revision")
    .eq("workout_id", workoutId)
    .maybeSingle();
  if (error) return { error };
  if (!data) return { error: { message: "This workout is no longer available. Refresh and try again." } };
  const row = data as { items: CustomItem[]; revision: number };
  const res = await supabase
    .from("workout_customizations")
    .update({ items: change(row.items), revision: row.revision + 1 })
    .eq("workout_id", workoutId)
    .eq("revision", row.revision)
    .select("workout_id");
  if (res.error) return { error: res.error };
  if (!res.data?.length) return { error: { message: "The workout changed. Close this and try again." } };
  return { error: null };
}

/** Reorders a customized workout. */
export function reorderCustomWorkout(supabase: SupabaseClient, workoutId: string, orderedIds: string[]): Promise<DbResult> {
  return editCustomItems(supabase, workoutId, (items) => reorderSlots(items, orderedIds));
}

/** Sets, reps and rest for one slot of a customized workout. */
export function saveCustomSlot(
  supabase: SupabaseClient,
  workoutId: string,
  slotId: string,
  slot: { targetSets: number; targetReps: number; restSec: number | null },
): Promise<DbResult> {
  return editCustomItems(supabase, workoutId, (items) => {
    if (!items.some((i) => i.id === slotId)) throw new Error("This exercise is no longer in the workout. Refresh and try again.");
    return items.map((i) => (i.id === slotId ? { ...i, ...slot } : i));
  });
}

/** Adds or removes an alternate on one slot of a customized workout. */
export async function editCustomAlternate(
  supabase: SupabaseClient,
  workoutId: string,
  item: Pick<RoutineExercise, "id" | "exercise">,
  change: { add: ExercisePick } | { remove: string },
): Promise<DbResult> {
  let exerciseId: string;
  if ("add" in change) {
    const { id, error } = await exerciseIdFor(supabase, change.add);
    if (error || !id) return { error: error ?? { message: "Could not create the exercise." } };
    if (id === item.exercise.id) return { error: null };
    exerciseId = id;
  } else exerciseId = change.remove;
  return editCustomItems(supabase, workoutId, (items) =>
    items.map((i) => {
      if (i.id !== item.id) return i;
      const rest = (i.alternateIds ?? []).filter((a) => a !== exerciseId);
      return { ...i, alternateIds: "add" in change ? [...rest, exerciseId] : rest };
    }),
  );
}

/** Replaces the exercise in one slot of a customized workout (server checks for logged sets). */
export async function swapCustomExercise(
  supabase: SupabaseClient,
  workoutId: string,
  item: Pick<RoutineExercise, "id" | "exercise">,
  pick: ExercisePick,
): Promise<DbResult> {
  const { id, error } = await exerciseIdFor(supabase, pick);
  if (error || !id) return { error: error ?? { message: "Could not create the exercise." } };
  return supabase.rpc("replace_custom_workout_exercise", { p_workout: workoutId, p_slot: item.id, p_previous: item.exercise.id, p_exercise: id });
}

/** Removes one unlogged slot from a customized workout. */
export function removeCustomExercise(supabase: SupabaseClient, workoutId: string, item: Pick<RoutineExercise, "id">): PromiseLike<DbResult> {
  return supabase.rpc("remove_custom_workout_exercise", { p_workout: workoutId, p_slot: item.id });
}

/**
 * Saves the edit sheet: the exercise itself (name, equipment, seat, muscles;
 * not a plan change) and this day's slot (sets, reps, rest; a plan change).
 * Returns whether the slot changed, so callers can mark a template custom.
 */
export async function saveExerciseEdits(
  supabase: SupabaseClient,
  item: RoutineExercise,
  edits: ExerciseEdits,
  /** Set for a slot of a customized workout: its sets, reps and rest live there, not in the plan. */
  customWorkoutId?: string,
): Promise<DbResult & { slotChanged: boolean }> {
  const e = item.exercise;
  const x = edits.exercise;
  const exerciseChanged =
    x.name !== e.name ||
    x.equipment !== e.equipment ||
    x.machineSetting !== e.machineSetting ||
    x.perHand !== e.perHand ||
    x.weightStepKg !== e.weightStepKg ||
    x.tracking !== e.tracking ||
    (x.loadMode ?? "standard") !== (e.loadMode ?? "standard") ||
    (x.defaultAssistanceKg ?? 0) !== (e.defaultAssistanceKg ?? 0) ||
    x.muscleGroups.join() !== e.muscleGroups.join() ||
    (x.warmupEnabled !== undefined && (x.warmupEnabled !== e.warmupEnabled || JSON.stringify(x.warmupTemplate ?? null) !== JSON.stringify(e.warmupTemplate ?? null)));
  const slotChanged =
    edits.slot.targetSets !== item.targetSets ||
    edits.slot.targetReps !== item.targetReps ||
    edits.slot.restSec !== item.restSec;

  if (exerciseChanged) {
    const { error } = await supabase
      .from("exercises")
      .update({
        name: x.name,
        equipment: x.equipment,
        machine_setting: x.machineSetting,
        per_hand: x.perHand,
        weight_step_kg: x.weightStepKg,
        muscle_groups: x.muscleGroups,
        tracking: x.tracking,
        ...(x.warmupEnabled !== undefined ? { warmup_enabled: x.warmupEnabled, warmup_template: x.warmupTemplate ?? null } : {}),
        ...((x.loadMode === "assisted" || e.loadMode === "assisted") ? {load_mode: x.loadMode ?? "standard", default_assistance_kg: x.defaultAssistanceKg ?? 0} : {}),
      })
      .eq("id", e.id);
    if (error) return { error, slotChanged: false };
  }
  if (slotChanged && customWorkoutId) {
    const { error } = await saveCustomSlot(supabase, customWorkoutId, item.id, edits.slot);
    if (error) return { error, slotChanged: true };
  } else if (slotChanged) {
    const { error } = await supabase
      .from("routine_exercises")
      .update({ target_sets: edits.slot.targetSets, target_reps: edits.slot.targetReps, rest_sec: edits.slot.restSec })
      .eq("id", item.id);
    if (error) return { error, slotChanged: true };
  }
  return { error: null, slotChanged };
}

/** A structural edit to a template plan makes it the user's custom plan. */
export async function markCustom(
  supabase: SupabaseClient,
  plan: { id: string; template: string | null; isCustom: boolean },
): Promise<void> {
  if (plan.template && !plan.isCustom) await supabase.from("plans").update({ is_custom: true }).eq("id", plan.id);
}

export function friendlyError(error: { message: string; code?: string }): string {
  if (error.code === "23505" || /duplicate key|exercises_user_name_live_idx/i.test(error.message)) {
    return "You already have an exercise with that name. Pick a different name.";
  }
  return plainError(error.message, "Could not save the change. Try again.");
}

/** Materialize explicitly configured new draft exercises before create_plan reuses them.
 * Existing exercises keep their shared tracking type. Retrying is safe by name.
 */
export async function prepareDraftExercises(supabase: SupabaseClient, days: TemplateRoutine[]): Promise<DbResult> {
  const configured = days.flatMap((d) => d.exercises).filter((e) => e.tracking !== undefined || e.musclesConfirmed);
  if (!configured.length) return { error: null };
  const { data, error } = await supabase.from("exercises").select("id,name").is("archived_at", null);
  if (error) return { error };
  const known = new Set((data ?? []).map((e) => e.name.toLowerCase()));
  const knownIds = new Map((data ?? []).map((e) => [e.name.toLowerCase(), e.id]));
  for (const e of configured) {
    if (known.has(e.name.toLowerCase())) {
      const existingId = knownIds.get(e.name.toLowerCase());
      if (e.musclesConfirmed && existingId) {
        const result = await supabase.from("exercises").update({ muscle_groups: e.muscle_groups }).eq("id", existingId);
        if (result.error) return result;
      }
      continue;
    }
    const made = await exerciseIdFor(supabase, { exerciseId: null, name: e.name, equipment: e.equipment, tracking: e.tracking });
    if (made.error || !made.id) return { error: made.error ?? { message: "Could not create the exercise." } };
    const metadata = await supabase.from("exercises").update({ muscle_groups: e.muscle_groups, per_hand: e.per_hand }).eq("id", made.id);
    if (metadata.error) return metadata;
    known.add(e.name.toLowerCase());
    knownIds.set(e.name.toLowerCase(), made.id);
  }
  return { error: null };
}
