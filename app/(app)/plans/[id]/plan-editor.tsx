"use client";

import { SupersetSheet } from "@/components/superset-sheet";
import { pairFor, supersetLabel, saveSuperset, type SupersetState } from "@/lib/supersets";
import { AddDayForm } from "@/components/plan/add-day";
import { addPlanDay, setRoutineOptional } from "@/lib/optional-days";
import { DaySettingsSheet } from "@/components/plan/day-settings-sheet";
import { planDayGroups } from "@/lib/plan-day-order";
import { MASK } from "@/lib/mask";
import { confirmDialog } from "@/components/confirm-dialog";
import Link from "next/link";
import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, ArrowUpDown, ChevronRight, Flame, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Exercise, Plan, Routine, RoutineExercise } from "@/lib/data";
import { createClient } from "@/lib/supabase/client";
import { track, type PlanEditKind } from "@/lib/analytics";
import { MakeActiveButton } from "../plan-actions";
import { AddExercise } from "@/components/plan/add-exercise";
import { ExerciseSheet, type ExerciseEdits } from "@/components/plan/exercise-sheet";
import { PrepSheet } from "@/components/plan/prep-sheet";
import { ReorderSheet } from "@/components/plan/reorder-sheet";
import { useTip } from "@/components/guide/guide-provider";
import { defaultTargets, slots } from "@/lib/default-targets";
import { formatTarget } from "@/lib/tracking";
import {
  addExercise,
  friendlyError,
  moveExercise,
  reorderExercises,
  removeExercise,
  saveExerciseEdits,
  swapExercise,
  addAlternate,
  removeAlternate,
} from "@/lib/routine-edits";

type Result = { error: { message: string; code?: string } | null } | void;
/** Saves one change; `change` names it for the plan_edited event. */
type Run = (fn: () => PromiseLike<Result>, markCustom: boolean, change: PlanEditKind) => Promise<string | null>;

/**
 * Edits a plan in place. Every change saves straight away; a structural
 * change (days, exercises, targets) to a template plan marks it custom.
 */
export function PlanEditor({
  plan,
  supersetState = {},
  routines,
  library,
  defaultRestSec,
  units = "kg",
}: {
  plan: Plan;
  supersetState?: Record<string,SupersetState>;
  routines: Routine[];
  library: Exercise[];
  defaultRestSec: number;
  units?: "kg" | "lb";
}) {
  const router = useRouter();
  const supabase = createClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // First visit: point at the first exercise and say what tapping it does.
  const guideItemId = routines.find((r) => r.exercises.length)?.exercises[0].id ?? null;
  useTip("tip:edit-exercise", guideItemId !== null);

  /** Runs a change; returns an error message or null. */
  const run: Run = async (fn, markCustom, change) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      if (res && res.error) {
        const message = friendlyError(res.error);
        setError(message);
        return message;
      }
      if (markCustom && plan.template && !plan.isCustom) {
        await supabase.from("plans").update({ is_custom: true }).eq("id", plan.id);
      }
      if (change !== "mark_custom") track("plan_edited", { change, template: Boolean(plan.template) });
      router.refresh();
      return null;
    } catch (error) {
      const message = friendlyError({message: error instanceof Error ? error.message : "Could not save the change. Try again."});
      setError(message);
      return message;
    } finally { setBusy(false); }
  };

  async function deletePlan() {
    if (
      !(await confirmDialog({
        title: `Delete "${plan.name}"?`,
        message: "Its days are removed. Logged workouts stay in your history.",
        confirmLabel: "Delete plan",
        destructive: true,
      }))
    )
      return;
    const err = await run(() => supabase.from("plans").delete().eq("id", plan.id), false, "plan_deleted");
    if (!err) router.push("/plans");
  }

  const { regular, optional } = planDayGroups(routines);
  const ordered = [...regular, ...optional];
  const nextSort = routines.length ? Math.max(...routines.map((r) => r.sortOrder)) + 1 : 0;

  return (
    <div aria-busy={busy} className={`${MASK} ${busy ? "pointer-events-none opacity-70" : ""}`}>
      <header className="mb-6 pr-14">
        <div className="flex gap-1">
          {plan.isActive && <Badge variant="accent">Active</Badge>}
          {plan.isCustom && plan.template && <Badge variant="outline">Custom</Badge>}
        </div>
        <h1>
        <InlineName
          label="Plan name"
          value={plan.name}
          className="mt-1 w-full text-2xl font-semibold tracking-tight"
          onSave={(name) => run(() => supabase.from("plans").update({ name }).eq("id", plan.id), false, "plan_renamed")}
        />
        </h1>
        <p className="text-xs text-muted-foreground">
          Tap a name or exercise to edit it. Use Day settings for rotation, order and removal.
        </p>
        <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Plan options</summary>
        <Button asChild variant="outline" className="mt-3 w-full">
          <Link href={`/starting-weights?plan=${plan.id}`}>Add previous records / starting weights</Link>
        </Button>
        {!plan.isActive && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <MakeActiveButton planId={plan.id} />
            <Button variant="outline" onClick={deletePlan}>
              <Trash2 /> Delete plan
            </Button>
          </div>
        )}
        </details>
      </header>

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {error}
        </p>
      )}

      <div className="space-y-5">
        {ordered.map((routine, i) => {
          const group = routine.isOptional ? optional : regular;
          const position = group.findIndex(day => day.id === routine.id);
          return <Fragment key={routine.id}>
          {(i === 0 || i === regular.length) && <h2 className="pt-1 text-sm font-semibold">{routine.isOptional ? "Optional workouts" : "In your rotation"}</h2>}
          <RoutineEditor
            pairing={supersetState[routine.id]}
            units={units}
            key={routine.id}
            routine={routine}
            library={library}
            defaultRestSec={defaultRestSec}
            run={run}
            onMove={(dir) => {
              const other = group[position + dir];
              if (!other) return Promise.resolve(null);
              // Reorder only within this group, matching the displayed days.
              return run(async () => {
                const first = await supabase.from("routines").update({ sort_order: other.sortOrder }).eq("id", routine.id).select("id").single();
                if (first.error) return first;
                return supabase.from("routines").update({ sort_order: routine.sortOrder }).eq("id", other.id).select("id").single();
              }, true, "day_moved");
            }}
            first={position === 0}
            last={position === group.length - 1}
            guideItemId={guideItemId}
          />
          </Fragment>;
        })}
      </div>

      <AddDayForm name={`Day ${routines.length + 1}`} onAdd={(name, optional) => run(() => addPlanDay(supabase, plan.id, name, nextSort, optional), true, "day_added")} />
    </div>
  );
}

function RoutineEditor({
  pairing,
  units = "kg",
  routine,
  library,
  defaultRestSec,
  run,
  onMove,
  first,
  last,
  guideItemId,
}: {
  routine: Routine;
  pairing?: SupersetState;
  library: Exercise[];
  defaultRestSec: number;
  units?: "kg" | "lb";
  run: Run;
  onMove: (dir: -1 | 1) => Promise<string | null>;
  first: boolean;
  last: boolean;
  guideItemId: string | null;
}) {
  const supabase = createClient();
  const [pairSlot,setPairSlot]=useState<string|null>(null);
  const pairState=pairing;
  const [adding, setAdding] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prepOpen, setPrepOpen] = useState(false);
  const items = routine.exercises;
  const custom = Boolean(routine.warmup || routine.cooldown);
  const editingIndex = items.findIndex((i) => i.id === editing);
  const editingItem = editingIndex === -1 ? null : items[editingIndex];

  async function move(item: RoutineExercise, dir: -1 | 1) {
    await run(() => moveExercise(supabase, items, item, dir), true, "exercise_moved");
  }

  async function remove(item: RoutineExercise) {
    if (
      !(await confirmDialog({
        title: `Remove ${item.exercise.name}?`,
        message: `It comes out of ${routine.name}. Its history is kept.`,
        confirmLabel: "Remove",
        destructive: true,
      }))
    )
      return;
    const err = await run(() => removeExercise(supabase, item), true, "exercise_removed");
    if (!err) setEditing(null);
  }

  async function save(item: RoutineExercise, edits: ExerciseEdits): Promise<string | null> {
    // Exercise-level edits (name, seat, muscles) do not mark a template custom; slot edits do.
    let slotChanged = false;
    const err = await run(async () => {
      const res = await saveExerciseEdits(supabase, item, edits);
      slotChanged = res.slotChanged;
      return res;
    }, false, "exercise_edited");
    if (err || !slotChanged) return err;
    // Marks a template custom; the edit itself was already counted.
    return run(async () => ({ error: null }), true, "mark_custom");
  }

  async function deleteRoutine() {
    if (
      !(await confirmDialog({
        title: `Remove ${routine.name}?`,
        message: "It comes out of this plan. Logged workouts stay in your history.",
        confirmLabel: "Remove day",
        destructive: true,
      }))
    )
      return;
    await run(() => supabase.from("routines").delete().eq("id", routine.id), true, "day_removed");
  }

  return (
    <section id={routine.id} className="scroll-mt-6 overflow-hidden rounded-2xl border bg-card">
      <div className="flex items-center gap-1 border-b py-1 pl-4 pr-1">
        <InlineName
          label="Day name"
          value={routine.name}
          className="min-w-0 flex-1 text-lg font-semibold"
          onSave={(name) => run(() => supabase.from("routines").update({ name }).eq("id", routine.id), true, "day_renamed")}
        />
        {routine.isOptional && <Badge variant="outline" className="mr-3 shrink-0">Optional</Badge>}
      </div>
      <button type="button" onClick={() => setSettingsOpen(true)} className="flex min-h-11 w-full items-center justify-between gap-3 border-b px-4 py-3 text-left text-sm text-muted-foreground">
        <span>Day settings</span><ChevronRight className="size-4 shrink-0" aria-hidden />
      </button>
      {settingsOpen && <DaySettingsSheet
        name={routine.name}
        optional={Boolean(routine.isOptional)}
        first={first}
        last={last}
        onSave={value => run(() => setRoutineOptional(supabase, routine.id, value), true, "day_optional")}
        onMove={onMove}
        onRemove={() => { setSettingsOpen(false); void deleteRoutine(); }}
        onClose={() => setSettingsOpen(false)}
      />}


      <ol className="divide-y">
        {items.map((item, i) => {
          const details = [
            item.exercise.machineSetting ? `Seat ${item.exercise.machineSetting}` : null,
            item.exercise.muscleGroups.slice(0, 2).join(", ") || null,
          ].filter(Boolean);
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setEditing(item.id)}
                data-guide={item.id === guideItemId ? "tip:edit-exercise" : undefined}
                className="grid min-h-16 w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left active:bg-muted"
              >
                <span className="w-5 shrink-0 text-center text-xs text-muted-foreground tabular-nums">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block break-words font-medium">{item.exercise.name}</span>
                  {pairFor(pairState?.pairs??[],item.id)&&<span className="block text-xs font-medium text-primary">Superset {supersetLabel(pairState?.pairs??[],item.id)}</span>}
                  {item.alternates && item.alternates.length > 0 && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <ArrowLeftRight className="size-3 shrink-0" aria-hidden />
                      <span className="truncate">or {item.alternates.map((a) => a.name).join(", or ")}</span>
                    </span>
                  )}
                  {details.length > 0 && (
                    <span className="block truncate text-xs text-muted-foreground">{details.join(" · ")}</span>
                  )}
                </span>
                <span className="flex items-center gap-2">
                <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-sm tabular-nums">
                  {formatTarget(item.targetSets, item.targetReps, item.exercise.tracking)}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="border-t p-2">
        {adding ? (
          <AddExercise
            units={units}
            library={library}
            targetsFor={(id) => defaultTargets(id, slots(items))}
            existingIds={items.map((i) => i.exercise.id)}
            onCancel={() => setAdding(false)}
            onAdd={async (pick) => {
              const err = await run(() => addExercise(supabase, routine.id, items, pick), true, "exercise_added");
              if (!err) setAdding(false);
            }}
          />
        ) : (
          <div className={items.length > 1 ? "grid grid-cols-2 gap-2" : undefined}>
            <Button variant="ghost" className="w-full" onClick={() => setAdding(true)}>
              <Plus /> Add exercise
            </Button>
            {items.length > 1 && (
              <Button variant="ghost" className="w-full" onClick={() => setReordering(true)}>
                <ArrowUpDown /> Reorder
              </Button>
            )}
          </div>
        )}
      </div>

      {reordering && (
        <ReorderSheet
          items={items.map((item) => ({
            id: item.id,
            name: item.exercise.name,
            detail: [formatTarget(item.targetSets, item.targetReps, item.exercise.tracking), pairFor(pairState?.pairs ?? [], item.id) ? `Superset ${supersetLabel(pairState?.pairs ?? [], item.id)}` : null].filter(Boolean).join(" · "),
          }))}
          hint={(pairState?.pairs ?? []).some((p) => items.some((i) => i.id === p.first)) ? "Supersets stay together when you work out." : undefined}
          onSave={(ids) => run(() => reorderExercises(supabase, items, ids), true, "exercises_reordered")}
          onClose={() => setReordering(false)}
        />
      )}

      <button
        type="button"
        onClick={() => setPrepOpen(true)}
        className="flex min-h-14 w-full items-center gap-3 border-t px-4 py-3 text-left active:bg-muted"
      >
        <Flame className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="min-w-[min(100%,8rem)] flex-1">
          <span className="block text-sm font-medium">Warm-up & cool-down</span>
          <span className="block truncate text-xs text-muted-foreground">
            {custom ? "Your own" : "Automatic, from this day's exercises"}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>

      {prepOpen && (
        <PrepSheet
          dayName={routine.name}
          exercises={items.map((i) => ({ name: i.exercise.name, muscleGroups: i.exercise.muscleGroups }))}
          warmup={routine.warmup}
          cooldown={routine.cooldown}
          // Warm-ups do not change the plan's structure, so a template stays a template.
          onSave={(warmup, cooldown) => run(() => supabase.from("routines").update({ warmup, cooldown }).eq("id", routine.id), false, "day_prep")}
          onClose={() => setPrepOpen(false)}
        />
      )}

      {pairSlot&&<SupersetSheet scope="plan" first={pairSlot} items={items.map(i=>({id:i.id,name:i.exercise.name}))} pairs={pairState?.pairs??[]} defaultRest={defaultRestSec} onClose={()=>setPairSlot(null)} onSave={change=>run(()=>saveSuperset(supabase,"routine",routine.id,change), true, "superset")}/>}
      {editingItem && (
        <ExerciseSheet
            units={units}
          onSuperset={pairState?.available?()=>{setPairSlot(editingItem.id);setEditing(null);}:undefined}
          key={editingItem.id}
          item={editingItem}
          recordHref={`/starting-weights?exercise=${editingItem.exercise.id}&plan=${routine.planId}`}
          defaultRestSec={defaultRestSec}
          canMoveUp={editingIndex > 0}
          canMoveDown={editingIndex < items.length - 1}
          onSave={(edits) => save(editingItem, edits)}
          onMove={(dir) => move(editingItem, dir)}
          onRemove={() => remove(editingItem)}
          library={library}
          existingIds={items.flatMap((i) => [i.exercise.id, ...(i.alternates ?? []).map((a) => a.id)])}
          onSwap={async (pick) => {
            const err = await run(() => swapExercise(supabase, editingItem, pick), true, "exercise_swapped");
            if (!err) setEditing(null);
            return err;
          }}
          onAddAlternate={(pick) => run(() => addAlternate(supabase, editingItem, pick), true, "alternate_added")}
          onRemoveAlternate={(exerciseId) => run(() => removeAlternate(supabase, editingItem, exerciseId), true, "alternate_removed")}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

/** A name that turns into an input on tap and saves on blur or Enter. */
function InlineName({
  label,
  value,
  className,
  onSave,
}: {
  label: string;
  value: string;
  className?: string;
  onSave: (v: string) => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  async function commit() {
    setEditing(false);
    const v = draft.trim();
    if (v && v !== value) await onSave(v);
    else setDraft(value);
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={`flex min-h-11 items-center gap-2 text-left ${className ?? ""}`}
        aria-label={`${label}: ${value}. Tap to rename`}
      >
        <span className="min-w-0 break-words">{value}</span>
        <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    );
  }
  return (
    <Input
      aria-label={label}
      autoFocus
      value={draft}
      maxLength={60}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(value);
          setEditing(false);
        }
      }}
      className={className}
    />
  );
}
