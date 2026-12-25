/**
 * Builds what the logger shows for one workout: for each exercise, its
 * warm-up rows then its working rows, pre-filled with this session's aim
 * (last session's numbers when there is no aim) and merged with anything
 * already logged in this workout (so a workout can be resumed). Last
 * session's sets come along for reference. Pure, so it is unit tested.
 */

import { assistedTarget } from "./assistance";
import { aimForSession, type Aim } from "./progression";
import { DEFAULT_RAMP, warmupSets, warmupWeight, WARMUP_INCREMENT_KG, type WarmupStep } from "./warmup";

export interface SessionSet {
  assistanceKg?: number | null;
  id: string;
  exerciseId: string;
  setNo: number;
  /** A drop set shares its parent working set's number (2026-12-01). */
  setType: "warmup" | "working" | "drop";
  weightKg: number | null;
  addedKg: number;
  reps: number | null;
  /** Seconds held, for a timed exercise. */
  durationSec?: number | null;
  rpe: number | null;
}

export interface SessionExerciseInput {
  exercise: {
    id: string;
    name: string;
    equipment: string;
    warmupEnabled: boolean;
    warmupTemplate: WarmupStep[] | null;
    weightStepKg?: number;
    /** "time": logged as seconds held, and targetReps is the target in seconds. */
    tracking?: "reps" | "time";
    loadMode?: "standard" | "assisted";
    defaultAssistanceKg?: number;
  };
  targetSets: number;
  targetReps: number;
  restSec: number | null;
}

export interface Row {
  assistanceKg?: number | null;
  /** Assisted, bodyweight or weighted as picked on screen (set-mode.ts); not saved. */
  setMode?: import("./set-mode").SetMode | null;
  /** Omitted for this workout only; never saved as a logged set. */
  skipped?: boolean;
  key: string;
  setType: "warmup" | "working" | "drop";
  setNo: number;
  label: string; // "W1", "1" or "D" for a drop set
  weightKg: number | null;
  addedKg: number;
  reps: number | null;
  /** Seconds to hold, for a timed exercise (reps stay empty). */
  durationSec?: number | null;
  logged: SessionSet | null;
  /** The weight was typed by hand, so it is not overwritten automatically. */
  weightEdited?: boolean;
  /** The reps were changed by hand, so they are not overwritten automatically. */
  repsEdited?: boolean;
}

/**
 * After a working set is logged, later working sets not yet logged take its
 * weight (base and add-on): go up to 17.5 kg on set 2 and set 3 follows.
 * When that changes a set's weight, it takes the reps just done too, since
 * the planned reps were for the old weight: 15 kg x 10 on set 2 makes set 3
 * 15 kg x 10, not 15 kg x 12. Weights or reps changed by hand are kept. How
 * the set felt can then adjust the next one (adjustNextSet: Easy adds).
 */
export function carryWeightForward(
  working: Row[],
  done: { setNo: number; weightKg: number | null; addedKg: number; reps?: number | null; durationSec?: number | null; assistanceKg?: number | null },
): Row[] {
  return working.map((r) => {
    if (r.setNo <= done.setNo || r.logged) return r;
    // Assisted rows have independent targets, including bodyweight transitions.
    if (done.assistanceKg != null || r.assistanceKg != null) return r;
    // A timed set: later sets take the time just held, unless changed by hand.
    if (done.durationSec != null && !r.repsEdited) r = { ...r, durationSec: done.durationSec };
    if (r.weightEdited) return r;
    const loadChanged = r.weightKg !== done.weightKg || r.addedKg !== done.addedKg;
    const reps = loadChanged && !r.repsEdited && done.reps != null ? done.reps : r.reps;
    return { ...r, weightKg: done.weightKg, addedKg: done.addedKg, reps };
  });
}

export interface SessionExercise {
  exerciseId: string;
  warmups: Row[];
  working: Row[];
  aim: Aim | null;
  /** Drop sets added after working sets in this workout (2026-12-01), each under its parent by setNo. */
  drops?: Row[];
  /** Last session's working sets, in order, shown for reference. */
  last: { weightKg: number | null; addedKg: number; reps: number | null; durationSec?: number | null; assistanceKg?: number | null }[];
}

export function buildSession(
  items: SessionExerciseInput[],
  previous: Map<string, SessionSet[]>,
  logged: SessionSet[],
): SessionExercise[] {
  return items.map((item, index) => withDrops(buildExercise(item, index), logged));
  function buildExercise(item: SessionExerciseInput, index: number): SessionExercise {
    const id = item.exercise.id;
    const prev = (previous.get(id) ?? []).filter((s) => s.setType === "working" && (item.exercise.loadMode === "assisted" || s.assistanceKg == null));
    const mine = logged.filter((s) => s.exerciseId === id);
    const find = (type: "warmup" | "working", no: number) =>
      mine.find((s) => s.setType === type && s.setNo === no) ?? null;
    if (item.exercise.loadMode === "assisted") return assistedExercise(item, prev, mine);
    if (item.exercise.tracking === "time") return timedExercise(item, prev, mine);

    const aim = aimForSession({
      lastSets: prev.filter(s => s.assistanceKg == null).map((s) => ({ weightKg: s.weightKg, addedKg: s.addedKg, reps: s.reps, rpe: s.rpe })),
      targetSets: item.targetSets,
      targetReps: item.targetReps,
      equipment: item.exercise.equipment,
      weightStepKg: item.exercise.weightStepKg,
    });

    // Ramp up towards today's working weight: the aim if there is one.
    const warmupPlan = warmupSets({
      lastWorkingWeightKg: aim?.weightKg ?? prev[0]?.weightKg ?? null,
      targetReps: item.targetReps,
      isFirstExercise: index === 0,
      equipment: item.exercise.equipment,
      warmupEnabled: item.exercise.warmupEnabled,
      template: item.exercise.warmupTemplate,
      weightStepKg: item.exercise.weightStepKg,
    });
    // Warm-ups added by hand (Add warm-up) come back when a workout is resumed.
    const warmupCount = Math.max(warmupPlan.length, ...mine.filter((s) => s.setType === "warmup").map((s) => s.setNo), 0);
    const warmups: Row[] = Array.from({ length: warmupCount }, (_, i) => {
      const w = warmupPlan[i];
      const done = find("warmup", i + 1);
      return {
        key: `${id}-w${i + 1}`,
        setType: "warmup",
        setNo: i + 1,
        label: `W${i + 1}`,
        weightKg: done ? done.weightKg : (w?.weightKg ?? null),
        addedKg: done ? done.addedKg : 0,
        reps: done ? done.reps : (w?.reps ?? item.targetReps),
        logged: done,
      };
    });

    const loggedWorking = mine.filter((s) => s.setType === "working");
    const count = Math.max(item.targetSets, ...loggedWorking.map((s) => s.setNo), 0);
    const working: Row[] = Array.from({ length: count }, (_, i) => {
      const no = i + 1;
      const done = find("working", no);
      // Every working set starts at the aim; without one (no usable
      // history), at the same set last session.
      const source = aim ?? prev[i] ?? prev[prev.length - 1];
      return {
        key: `${id}-s${no}`,
        setType: "working",
        setNo: no,
        label: String(no),
        assistanceKg: done?.assistanceKg ?? null,
        weightKg: done ? done.weightKg : (source?.weightKg ?? null),
        addedKg: done ? done.addedKg : (source?.addedKg ?? 0),
        reps: done ? done.reps : (source?.reps ?? item.targetReps),
        logged: done,
      };
    });

    const last = prev.map((s) => ({ weightKg: s.weightKg, addedKg: s.addedKg, reps: s.reps }));
    return { exerciseId: id, warmups, working, aim, last };
  }
}

/**
 * Drop sets already logged in this workout, back on screen under their
 * parent set after a reload, in the order they were logged. Pure.
 */
function withDrops(ex: SessionExercise, logged: SessionSet[]): SessionExercise {
  const drops = logged.filter((s) => s.exerciseId === ex.exerciseId && s.setType === "drop");
  if (!drops.length) return ex;
  const seen = new Map<number, number>();
  return {
    ...ex,
    drops: drops.map((s) => {
      const n = (seen.get(s.setNo) ?? 0) + 1;
      seen.set(s.setNo, n);
      return { key: `${ex.exerciseId}-d${s.setNo}-${n}`, setType: "drop", setNo: s.setNo, label: "D", weightKg: s.weightKg, addedKg: s.addedKg, reps: s.reps, logged: s };
    }),
  };
}

/** Drop sets fit exercises logged as weight and reps; not timed holds or assisted machines. Pure. */
export function canDrop(exercise: Pick<SessionExerciseInput["exercise"], "tracking" | "loadMode">): boolean {
  return (exercise.tracking ?? "reps") === "reps" && exercise.loadMode !== "assisted";
}

/**
 * Reps to aim for on a drop set (Aman, 6 Dec: a lighter weight should mean
 * more reps). Epley says how many reps the lighter weight allows fresh; a
 * drop set comes with no rest, so it takes only part of that gain: half
 * after an Easy or Good set, a quarter after Hard or after an earlier drop,
 * none after Max, about a third when the feel is unknown. Never fewer reps
 * than the set before, never more than half again. Pure.
 */
export function dropReps(o: { fromKg: number | null; reps: number; rpe: number | null; toKg: number | null; afterDrop: boolean }): number {
  const { fromKg, reps, rpe, toKg } = o;
  if (fromKg === null || toKg === null || fromKg <= 0 || toKg <= 0 || toKg >= fromKg || reps <= 0) return reps;
  const fresh = 30 * ((fromKg * (1 + reps / 30)) / toKg - 1);
  const share = o.afterDrop ? 0.25 : rpe === null ? 0.35 : rpe >= 10 ? 0 : rpe > 8 ? 0.25 : 0.5;
  const extra = Math.min(Math.round((fresh - reps) * share), Math.floor(reps / 2));
  return reps + Math.max(0, extra);
}

/**
 * A new drop set straight after a logged working set (Aman, 1 Dec): about
 * 20% lighter than the set before it (the parent, or the last drop for a
 * double drop), rounded down to the exercise's weight step, with more reps
 * to match (dropReps). Bodyweight stays bodyweight. Pure.
 */
export function nextDropRow(exerciseId: string, parent: Row, drops: Row[], weightStepKg = 2.5): Row {
  const mine = drops.filter((d) => d.setNo === parent.setNo);
  const before = mine.at(-1) ?? parent;
  const source = before.logged ?? before;
  const base = source.weightKg;
  const step = weightStepKg > 0 ? weightStepKg : 2.5;
  let weightKg: number | null = null;
  if (base !== null && base > 0) {
    weightKg = Math.floor((base * 0.8) / step) * step;
    if (weightKg >= base) weightKg = base - step;
    weightKg = Math.max(0, Math.round(weightKg * 100) / 100);
  }
  return {
    key: `${exerciseId}-d${parent.setNo}-${mine.length + 1}-new`,
    setType: "drop",
    setNo: parent.setNo,
    label: "D",
    weightKg,
    addedKg: 0,
    reps: dropReps({
      fromKg: base === null ? null : base + (source.addedKg ?? 0),
      reps: source.reps ?? parent.reps ?? 0,
      rpe: before.logged?.rpe ?? null,
      toKg: weightKg,
      afterDrop: before !== parent,
    }),
    logged: null,
  };
}

/**
 * A warm-up set added by hand to any exercise ("Add warm-up"): the first at
 * 50% of the first working set for 10 reps, the second at 75% for 5, after
 * that the same as the last one. Rounded to the exercise's weight step,
 * never below one step. Bodyweight or no weight yet: weight left blank.
 * Pure.
 */
export function nextWarmupRow(
  exerciseId: string,
  warmups: Row[],
  working: Row[],
  opts: { targetReps: number; equipment: string; weightStepKg?: number },
): Row {
  const no = (warmups[warmups.length - 1]?.setNo ?? 0) + 1;
  const base = { key: `${exerciseId}-w${no}`, setType: "warmup" as const, setNo: no, label: `W${no}`, addedKg: 0, logged: null };
  if (working[0]?.assistanceKg != null) return { ...base, weightKg: null, assistanceKg: warmups.at(-1)?.assistanceKg ?? working[0].assistanceKg, reps: opts.targetReps };
  const top = working[0]?.weightKg ?? null;
  if (top === null || top <= 0 || opts.equipment === "bodyweight") {
    return { ...base, weightKg: null, reps: warmups[warmups.length - 1]?.reps ?? opts.targetReps };
  }
  const last = warmups[warmups.length - 1];
  if (no > DEFAULT_RAMP.length && last) return { ...base, weightKg: last.weightKg, reps: last.reps };
  const step = DEFAULT_RAMP[Math.min(no, DEFAULT_RAMP.length) - 1];
  const inc = opts.weightStepKg && opts.weightStepKg > 0 ? opts.weightStepKg : WARMUP_INCREMENT_KG;
  return { ...base, weightKg: warmupWeight(top, step.pct, inc), reps: step.reps };
}

/**
 * A timed exercise (plank): no ramp-up and no aim; each set starts at the
 * time held in the same set last session, else the plan's target seconds,
 * and keeps any weight used last time (a weighted plank). Hand-added
 * warm-ups that were logged come back.
 */
function timedExercise(item: SessionExerciseInput, prev: SessionSet[], mine: SessionSet[]): SessionExercise {
  const id = item.exercise.id;
  const find = (type: "warmup" | "working", no: number) => mine.find((s) => s.setType === type && s.setNo === no) ?? null;
  const warmupNos = mine.filter((s) => s.setType === "warmup").map((s) => s.setNo);
  const warmups: Row[] = Array.from({ length: Math.max(0, ...warmupNos) }, (_, i) => {
    const done = find("warmup", i + 1);
    return {
      key: `${id}-w${i + 1}`,
      setType: "warmup",
      setNo: i + 1,
      label: `W${i + 1}`,
      weightKg: done?.weightKg ?? null,
      addedKg: done?.addedKg ?? 0,
      reps: null,
      durationSec: done?.durationSec ?? Math.max(5, Math.round(item.targetReps / 2)),
      logged: done,
    };
  });
  const loggedWorking = mine.filter((s) => s.setType === "working");
  const count = Math.max(item.targetSets, ...loggedWorking.map((s) => s.setNo), 0);
  const working: Row[] = Array.from({ length: count }, (_, i) => {
    const no = i + 1;
    const done = find("working", no);
    const source = prev[i] ?? prev[prev.length - 1];
    return {
      key: `${id}-s${no}`,
      setType: "working",
      setNo: no,
      label: String(no),
      weightKg: done ? done.weightKg : (source?.weightKg ?? null),
      addedKg: done ? done.addedKg : (source?.addedKg ?? 0),
      reps: null,
      durationSec: done ? (done.durationSec ?? null) : (source?.durationSec ?? item.targetReps),
      logged: done,
    };
  });
  const last = prev.map((s) => ({ weightKg: s.weightKg, addedKg: s.addedKg, reps: s.reps, durationSec: s.durationSec ?? null }));
  return { exerciseId: id, warmups, working, aim: null, last };
}

/**
 * The order the logger shows a workout's exercises in (indexes into the
 * day's list): the ones started this workout first, in the order they were
 * started, then the rest as planned. Do Pec Deck while the cable for
 * Lateral Raise is busy and Pec Deck moves above it, so Lateral Raise is
 * next and not missed. Pure.
 */
export function workoutOrder(count: number, started: number[]): number[] {
  const first = [...new Set(started)].filter((i) => i >= 0 && i < count);
  return [...first, ...Array.from({ length: count }, (_, i) => i).filter((i) => !first.includes(i))];
}

/**
 * The day's new order when Up or Down is tapped during a workout, or null
 * when the exercise cannot move. Started exercises sit at the top in the
 * order they were started (workoutOrder), so they stay put, and the rest
 * move past each other, skipping started ones, so the move shows on screen.
 */
export function workoutMove(ids: readonly string[], started: ReadonlySet<string>, id: string, dir: -1 | 1): string[] | null {
  const from = ids.indexOf(id);
  if (from < 0 || started.has(id)) return null;
  let to = from + dir;
  while (to >= 0 && to < ids.length && started.has(ids[to])) to += dir;
  if (to < 0 || to >= ids.length) return null;
  const next = ids.slice();
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}

/** Indexes of the exercises with sets in this workout, in the order their first set was logged. */
export function startedIndexes(exerciseIds: string[], loggedInOrder: { exerciseId: string }[]): number[] {
  const seen: number[] = [];
  for (const s of loggedInOrder) {
    const i = exerciseIds.indexOf(s.exerciseId);
    if (i >= 0 && !seen.includes(i)) seen.push(i);
  }
  return seen;
}

/** An exercise is done when it has working sets and all are logged. */
export function isExerciseDone(ex: Pick<SessionExercise, "working">): boolean {
  return ex.working.length > 0 && ex.working.every((r) => r.logged || r.skipped);
}

/**
 * Which exercise the logger opens: the first unfinished one after `from`,
 * wrapping round to earlier ones skipped out of order; null when all are
 * done. `from = -1` finds the first unfinished exercise.
 */
export function nextOpenExercise(exercises: Pick<SessionExercise, "exerciseId" | "working">[], from = -1): string | null {
  const n = exercises.length;
  for (let step = 1; step <= n; step++) {
    const i = (((from + step) % n) + n) % n;
    if (from >= 0 && i === from) continue;
    if (!isExerciseDone(exercises[i])) return exercises[i].exerciseId;
  }
  return null;
}

/** Machine assistance is configured in positive kg. Warm-ups are editable help, not % load ramps. */
function assistedExercise(item: SessionExerciseInput, previous: SessionSet[], mine: SessionSet[]): SessionExercise {
  const id = item.exercise.id;
  // Weighted sets (belt or vest, no help) sit alongside assisted ones (set-mode.ts).
  const weighted = (s: SessionSet) => s.assistanceKg == null && s.weightKg === null && s.addedKg > 0;
  const prev = previous.filter(s => s.assistanceKg != null || weighted(s));
  const make = (type: "warmup" | "working", no: number, reps: number): Row => {
    const done = mine.find(s => s.setType === type && s.setNo === no) ?? null;
    const key = `${id}-${type === "warmup" ? "w" : "s"}${no}`, label = type === "warmup" ? `W${no}` : String(no);
    const before = type === "working" ? prev.find(s => s.setNo === no) : undefined;
    if (done ? weighted(done) : before && weighted(before))
      return { key, setType: type, setNo: no, label, weightKg: null, addedKg: (done ?? before)!.addedKg, assistanceKg: null, reps: done ? done.reps : (before?.reps ?? reps), logged: done };
    const target = assistedTarget(before, reps, item.exercise.defaultAssistanceKg ?? 0, item.exercise.weightStepKg ?? 2.5);
    return { key, setType: type, setNo: no, label, weightKg: null, addedKg: 0, assistanceKg: done ? (done.assistanceKg ?? 0) : target.assistanceKg, reps: done ? done.reps : target.reps, logged: done };
  };
  const warmupPlan = item.exercise.warmupEnabled ? (item.exercise.warmupTemplate ?? []) : [];
  const warmupCount = Math.max(warmupPlan.length, 0, ...mine.filter(s => s.setType === "warmup").map(s => s.setNo));
  const count = Math.max(item.targetSets, 0, ...mine.filter(s => s.setType === "working").map(s => s.setNo));
  return { exerciseId: id, aim: null, warmups: Array.from({length: warmupCount}, (_, i) => make("warmup", i + 1, warmupPlan[i]?.reps ?? item.targetReps)), working: Array.from({length: count}, (_, i) => make("working", i + 1, item.targetReps)), last: prev.map(s => ({weightKg: null, addedKg: s.assistanceKg == null ? s.addedKg : 0, reps: s.reps, assistanceKg: s.assistanceKg ?? null})) };
}

/**
 * How an open exercise shows its sets. Working sets are always open (Aman,
 * 6 Dec: folding them behind the warm-ups hid what he came to do). Warm-ups
 * show first and fold to one line once they are logged or a working set is;
 * the person can open or fold them by hand. Pure.
 */
export function setsView(
  ex: Pick<SessionExercise, "warmups" | "working">,
  o: { warmupsSkipped: boolean; warmupsShown: boolean; warmupsHidden: boolean },
): { warmups: "none" | "line" | "rows"; working: "rows" } {
  if (o.warmupsSkipped || ex.warmups.length === 0) return { warmups: "none", working: "rows" };
  const warmingUp = ex.warmups.some((r) => !r.logged) && !ex.working.some((r) => r.logged);
  if (!warmingUp) return { warmups: o.warmupsShown ? "rows" : "line", working: "rows" };
  return { warmups: o.warmupsHidden ? "line" : "rows", working: "rows" };
}

/** What the workout screen's bottom button does next. */
export type NextAction =
  | { kind: "log"; exIndex: number; row: Row }
  | { kind: "open"; exIndex: number }
  | { kind: "finish" };

/**
 * The bottom button (Aman, 1 Dec): log the next set of the open exercise,
 * in the order shown (warm-ups while they come first, then working sets);
 * when it is done, open the next unfinished exercise; when all are done,
 * finish. `order` is the exercise order on screen and `views` how each
 * exercise shows its sets (setsView). Pure.
 */
export function nextAction(
  exercises: Pick<SessionExercise, "exerciseId" | "warmups" | "working">[],
  order: number[],
  openIndex: number,
  viewOf: (i: number) => ReturnType<typeof setsView>,
): NextAction {
  if (openIndex >= 0 && exercises[openIndex]) {
    const ex = exercises[openIndex];
    const view = viewOf(openIndex);
    const warmup = view.warmups === "none" ? undefined : ex.warmups.find((r) => !r.logged);
    const working = ex.working.find((r) => !r.logged && !r.skipped);
    // Warm-ups come first while they are open and no working set is logged.
    if (warmup && view.warmups === "rows" && !ex.working.some((r) => r.logged)) return { kind: "log", exIndex: openIndex, row: warmup };
    if (working) return { kind: "log", exIndex: openIndex, row: working };
  }
  const shown = order.map((i) => exercises[i]).filter(Boolean);
  const from = openIndex >= 0 ? order.indexOf(openIndex) : -1;
  const id = nextOpenExercise(shown, from);
  if (id === null) return { kind: "finish" };
  return { kind: "open", exIndex: exercises.findIndex((e) => e.exerciseId === id) };
}

/**
 * The rest bar's "Next" line (design review, 25 Dec): what to do when the
 * rest ends, so the bar answers "then what?". Pure.
 */
export function upNextText(next: NextAction, name: (exIndex: number) => string, setText: (row: Row) => string): string {
  if (next.kind === "finish") return "Next: finish workout";
  if (next.kind === "open") return `Next: ${name(next.exIndex)}`;
  const set = next.row.setType === "warmup" ? `warm-up ${next.row.setNo}` : `set ${next.row.label}`;
  const what = setText(next.row);
  return `Next: ${name(next.exIndex)}, ${set}${what ? ` · ${what}` : ""}`;
}
