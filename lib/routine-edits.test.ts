import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addExercise, editCustomAlternate, exerciseIdFor, moveExercise, prepareDraftExercises, reorderCustomWorkout, reorderExercises, saveCustomSlot, saveExerciseEdits } from "./routine-edits";
import type { RoutineExercise } from "./data";

function client(existing: { id: string; name: string }[] = []) {
  const writes: { table: string; value: unknown }[] = [];
  const updates: unknown[] = [];
  const from = vi.fn((table: string) => ({
    insert: (value: unknown) => {
      writes.push({ table, value });
      return { error: null, select: () => ({ single: async () => ({ data: { id: "new-id" }, error: null }) }) };
    },
    select: () => ({ is: async () => ({ data: existing, error: null }) }),
    update: (value: unknown) => { updates.push(value); return { eq: async () => ({ error: null }) }; },
  }));
  return { supabase: { from } as unknown as SupabaseClient, writes, updates };
}

describe("exercise addition", () => {
  it("uses chosen slot targets instead of supplied defaults without changing an existing exercise", async () => {
    const { supabase, writes, updates } = client();
    await addExercise(supabase, "day", [], { exerciseId: "known", name: "Bench", equipment: "barbell", targets: { sets: 5, reps: 6, restSec: 120 } }, { sets: 3, reps: 10, restSec: null });
    expect(writes).toEqual([{ table: "routine_exercises", value: { routine_id: "day", exercise_id: "known", sort_order: 1, target_sets: 5, target_reps: 6, rest_sec: 120 } }]);
    expect(updates).toEqual([]);
  });
  it("persists an explicit tracking choice, including reps for a name normally inferred as timed", async () => {
    const { supabase, writes, updates } = client();
    await exerciseIdFor(supabase, { exerciseId: null, name: "Plank repetitions", equipment: "bodyweight", tracking: "reps" });
    expect(writes[0].value).toMatchObject({ tracking: "reps" });
    expect(updates).toEqual([{ tracking: "reps" }]);
  });
  it("prepares a new timed draft exercise once and reuses the user's existing exercise names", async () => {
    const { supabase, writes } = client([{ id: "known", name: "BENCH" }]);
    const ex = { equipment: "bodyweight" as const, muscle_groups: ["core"], per_hand: false, sets: 4, reps: 45, tracking: "time" as const };
    const result = await prepareDraftExercises(supabase, [{ name: "Day", exercises: [{ ...ex, name: "Bench" }, { ...ex, name: "Custom hold" }, { ...ex, name: "Custom hold" }] }]);
    expect(result.error).toBeNull();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ table: "exercises", value: { name: "Custom hold", tracking: "time" } });
  });
});


describe("confirmed muscle mappings", () => {
  it("saves only explicitly supplied groups for existing exercises", async () => {
    const {supabase,updates}=client();
    await exerciseIdFor(supabase,{exerciseId:"known",name:"Hip thrust",equipment:"barbell"});
    expect(updates).toEqual([]);
    await exerciseIdFor(supabase,{exerciseId:"known",name:"Hip thrust",equipment:"barbell",muscleGroups:["glutes","hamstrings"]});
    expect(updates).toEqual([{muscle_groups:["glutes","hamstrings"]}]);
  });
  it("retains confirmed groups when a new custom exercise is created", async () => {
    const {supabase,writes}=client();
    await exerciseIdFor(supabase,{exerciseId:null,name:"Custom row",equipment:"cable",muscleGroups:["upper back","lats"]});
    expect(writes[0].value).toMatchObject({muscle_groups:["upper back","lats"]});
  });
  it("preserves confirmed edits to a known exercise in a draft plan", async () => {
    const {supabase,updates}=client([{id:"known",name:"Custom row"}]);
    await prepareDraftExercises(supabase,[{name:"Day",exercises:[{name:"Custom row",equipment:"cable",muscle_groups:["lats"],musclesConfirmed:true,per_hand:false,sets:3,reps:10}]}]);
    expect(updates).toEqual([{muscle_groups:["lats"]}]);
  });
});

it("keeps a mapping confirmed later in a draft when the exercise was just created", async () => {
  const {supabase,updates}=client();
  const exercise={name:"New row",equipment:"cable" as const,muscle_groups:[],per_hand:false,sets:3,reps:10,tracking:"reps" as const};
  await prepareDraftExercises(supabase,[{name:"A",exercises:[exercise]},{name:"B",exercises:[{...exercise,muscle_groups:["lats"],musclesConfirmed:true}]}]);
  expect(updates.at(-1)).toEqual({muscle_groups:["lats"]});
});

it("creates assisted exercise defaults separately while temporary reuse leaves shared defaults alone",async()=>{
 const {supabase,writes,updates}=client();
 await exerciseIdFor(supabase,{exerciseId:null,name:"Assisted dips",equipment:"machine",tracking:"reps",loadMode:"assisted",defaultAssistanceKg:25,weightStepKg:5});
 expect(writes[0].value).toMatchObject({load_mode:"assisted",default_assistance_kg:25,weight_step_kg:5,per_hand:false});
 await exerciseIdFor(supabase,{exerciseId:"existing",name:"Assisted dips",equipment:"machine",loadMode:"assisted",defaultAssistanceKg:10});
 expect(updates).toEqual([]);
});

describe("reordering a day", () => {
  it("writes only the exercises whose position changed", async () => {
    const { supabase, updates } = client();
    const items = [{ id: "a", sortOrder: 1 }, { id: "b", sortOrder: 2 }, { id: "c", sortOrder: 3 }, { id: "d", sortOrder: 4 }] as RoutineExercise[];
    const res = await reorderExercises(supabase, items, ["a", "c", "b", "d"]);
    expect(res.error).toBeNull();
    expect(updates).toEqual([{ sort_order: 2 }, { sort_order: 3 }]);
  });
  it("moves an exercise even when the day has repeated sort orders", async () => {
    const { supabase, updates } = client();
    const items = [{ id: "a", sortOrder: 1 }, { id: "b", sortOrder: 1 }, { id: "c", sortOrder: 1 }] as RoutineExercise[];
    const res = await moveExercise(supabase, items, items[2], -1);
    expect(res.error).toBeNull();
    expect(updates).toEqual([{ sort_order: 2 }, { sort_order: 3 }]);
  });
});

describe("reorderCustomWorkout", () => {
  function custom(updated: unknown[]) {
    const writes: { value: unknown; filters: [string, unknown][] }[] = [];
    const from = vi.fn(() => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { items: [{ id: "s1", exerciseId: "x" }, { id: "s2", exerciseId: "y" }], revision: 3 }, error: null }) }) }),
      update: (value: unknown) => {
        const w = { value, filters: [] as [string, unknown][] };
        writes.push(w);
        const chain = { eq: (k: string, v: unknown) => { w.filters.push([k, v]); return chain; }, select: async () => ({ data: updated, error: null }) };
        return chain;
      },
    }));
    return { supabase: { from } as unknown as SupabaseClient, writes };
  }
  it("writes the new order into the workout's own items, guarded by its revision", async () => {
    const { supabase, writes } = custom([{ workout_id: "w" }]);
    expect(await reorderCustomWorkout(supabase, "w", ["s2", "s1"])).toEqual({ error: null });
    expect(writes[0].value).toEqual({ items: [{ id: "s2", exerciseId: "y" }, { id: "s1", exerciseId: "x" }], revision: 4 });
    expect(writes[0].filters).toEqual([["workout_id", "w"], ["revision", 3]]);
  });
  it("saves sets, reps and rest into the customized workout, not the plan", async () => {
    const { supabase, writes } = custom([{ workout_id: "w" }]);
    expect(await saveCustomSlot(supabase, "w", "s2", { targetSets: 4, targetReps: 8, restSec: 90 })).toEqual({ error: null });
    expect(writes[0].value).toEqual({ items: [{ id: "s1", exerciseId: "x" }, { id: "s2", exerciseId: "y", targetSets: 4, targetReps: 8, restSec: 90 }], revision: 4 });
  });
  it("routes the edit sheet's slot change to the customized workout", async () => {
    const { supabase, writes } = custom([{ workout_id: "w" }]);
    const item = { id: "s1", targetSets: 3, targetReps: 10, restSec: null, exercise: { id: "x", name: "Curl", equipment: "cable", machineSetting: null, perHand: false, weightStepKg: 2.5, tracking: "reps", muscleGroups: ["biceps"] } } as unknown as RoutineExercise;
    const edits = { exercise: { ...item.exercise }, slot: { targetSets: 4, targetReps: 10, restSec: null } } as unknown as Parameters<typeof saveExerciseEdits>[2];
    expect(await saveExerciseEdits(supabase, item, edits, "w")).toEqual({ error: null, slotChanged: true });
    expect(writes[0].value).toMatchObject({ items: [{ id: "s1", targetSets: 4 }, { id: "s2" }] });
  });
  it("removes an alternate from one slot of a customized workout", async () => {
    const { supabase, writes } = custom([{ workout_id: "w" }]);
    const item = { id: "s1", exercise: { id: "x" } } as unknown as RoutineExercise;
    expect(await editCustomAlternate(supabase, "w", item, { remove: "z" })).toEqual({ error: null });
    expect(writes[0].value).toMatchObject({ items: [{ id: "s1", alternateIds: [] }, { id: "s2" }] });
  });
  it("reports an error instead of silently doing nothing when no row changed", async () => {
    const { supabase } = custom([]);
    expect((await reorderCustomWorkout(supabase, "w", ["s2", "s1"])).error).not.toBeNull();
  });
});
