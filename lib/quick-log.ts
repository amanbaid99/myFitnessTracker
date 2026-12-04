/**
 * Log a workout done outside the logger (push-ups at home): what was done,
 * when, and how it felt, saved in one go. Pure: the form in
 * components/quick-log builds on these.
 */
import { FEEL_RPE, type Feel } from "./progression";
import { fromKg, toKg, type Units } from "./units";

/** One set as entered: its own reps (or seconds), weight and feel. */
export interface QuickSetEntry {
  key: string;
  /** Reps, or seconds for a timed hold. */
  amount: number | null;
  /** Optional, in the user's units. Assistance for an assisted exercise. */
  weight: number | null;
  feel: Feel | null;
}

export interface QuickEntry {
  key: string;
  /** A library exercise, or null for a new one created on save. */
  exerciseId: string | null;
  name: string;
  equipment: string;
  tracking: "reps" | "time";
  loadMode?: "standard" | "assisted";
  sets: QuickSetEntry[];
  /** True once a set was changed by hand, so last time's sets never overwrite it. */
  edited?: boolean;
}

export type When = { kind: "now" } | { kind: "earlier"; local: string };

export const MAX_SETS_PER_ENTRY = 20;
export const MAX_MINUTES = 240;

/** "Push Ups", "Push Ups and Pull Ups", "Push Ups and 2 more". */
export function defaultTitle(entries: Pick<QuickEntry, "name">[]): string {
  const names = [...new Set(entries.map((e) => e.name.trim()).filter(Boolean))];
  if (names.length <= 1) return names[0] ?? "Workout";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]} and ${names.length - 1} more`;
}

/** A sensible length to suggest: about two minutes a set, at least five. */
export function suggestedMinutes(entries: Pick<QuickEntry, "sets">[]): number {
  return Math.min(MAX_MINUTES, Math.max(5, totalSets(entries) * 2));
}

export const totalSets = (entries: Pick<QuickEntry, "sets">[]) => entries.reduce((n, e) => n + e.sets.length, 0);

/** A new set copies the last one's reps and weight, so only what differs needs changing. Feel starts empty. */
export function withAddedSet(sets: QuickSetEntry[], key: string): QuickSetEntry[] {
  if (sets.length >= MAX_SETS_PER_ENTRY) return sets;
  const last = sets.at(-1);
  return [...sets, { key, amount: last?.amount ?? null, weight: last?.weight ?? null, feel: null }];
}

/** The last session's working sets of an exercise, as rows to start from (the logger's prefill). */
export function setsFromLastTime(
  rows: { weightKg: number | null; addedKg?: number; reps: number | null; durationSec?: number | null; assistanceKg?: number | null }[],
  o: { tracking: "reps" | "time"; assisted: boolean; units: Units },
  key: (i: number) => string,
): QuickSetEntry[] {
  return rows.slice(0, MAX_SETS_PER_ENTRY).map((r, i) => {
    const kg = o.assisted ? (r.assistanceKg ?? null) : r.weightKg === null ? null : r.weightKg + (r.addedKg ?? 0);
    const amount = o.tracking === "time" ? r.durationSec : r.reps;
    return { key: key(i), amount: amount ?? null, weight: kg === null ? null : fromKg(kg, o.units), feel: null };
  });
}

/** When it started: just now means it ended now. "earlier" is a local date-time from the form. */
export function startTime(when: When, minutes: number, now: Date): Date | null {
  if (when.kind === "now") return new Date(now.getTime() - minutes * 60_000);
  const m = when.local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return Number.isFinite(d.getTime()) ? d : null;
}

/** What is wrong with the form, in plain words; null when it can be saved. */
export function problem(entries: QuickEntry[], when: When, minutes: number, now: Date): string | null {
  if (!entries.length) return "Add at least one exercise.";
  for (const e of entries) {
    const label = e.name.trim() || "each exercise";
    if (!e.name.trim()) return "Name each exercise.";
    if (e.sets.length < 1) return `Add a set for ${label}.`;
    if (e.sets.length > MAX_SETS_PER_ENTRY) return `Log up to ${MAX_SETS_PER_ENTRY} sets for ${label}.`;
    for (const [i, s] of e.sets.entries()) {
      const where = e.sets.length > 1 ? `set ${i + 1} of ${label}` : label;
      if (s.amount === null || !Number.isFinite(s.amount) || s.amount < 1) return e.tracking === "time" ? `Enter the seconds held for ${where}.` : `Enter the reps for ${where}.`;
      if (e.tracking === "reps" && s.amount > 500) return `Check the reps for ${where}.`;
      if (e.tracking === "time" && s.amount > 3600) return `Check the seconds for ${where}.`;
      if (e.loadMode === "assisted" && s.weight === null) return `Enter assistance for ${where}, or 0 for bodyweight.`;
      if (s.weight !== null && (!Number.isFinite(s.weight) || s.weight < 0 || s.weight > 1000)) return `Check the weight for ${where}.`;
    }
  }
  if (totalSets(entries) > 100) return "Log up to 100 sets at a time.";
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES) return `Enter how long it took, 1 to ${MAX_MINUTES} minutes.`;
  const start = startTime(when, minutes, now);
  if (!start) return "Choose when you did it.";
  if (start.getTime() + minutes * 60_000 > now.getTime() + 5 * 60_000) return "That time is in the future.";
  return null;
}

export interface QuickSet {
  assistance_kg?: number;
  exercise_id: string;
  set_no: number;
  weight_kg: number | null;
  reps: number | null;
  duration_sec: number | null;
  rpe: number | null;
}

/** One saved set per row entered, each with its own values. `ids` gives each entry's exercise (existing or just created). */
export function quickSets(entries: QuickEntry[], ids: ReadonlyMap<string, string>, units: Units): QuickSet[] {
  const setNo = new Map<string, number>();
  return entries.flatMap((e) => {
    const id = ids.get(e.key) ?? e.exerciseId;
    if (!id) return [];
    return e.sets.map((s) => {
      const n = (setNo.get(id) ?? 0) + 1;
      setNo.set(id, n);
      return {
        exercise_id: id,
        set_no: n,
        weight_kg: e.loadMode === "assisted" ? null : s.weight ? toKg(s.weight, units) : null,
        ...(e.loadMode === "assisted" ? { assistance_kg: toKg(s.weight ?? 0, units) } : {}),
        reps: e.tracking === "reps" ? Math.round(s.amount ?? 0) : null,
        duration_sec: e.tracking === "time" ? Math.round(s.amount ?? 0) : null,
        rpe: s.feel ? FEEL_RPE[s.feel] : null,
      };
    });
  });
}

/** Counts towards the weekly goal with 6 or more working sets (Aman). Mirrors training_weekly_report. */
export const countsForWeeklyGoal = (sets: number) => sets >= 6;

/** Most recent first, up to `limit` distinct exercises, from sets newest first. */
export function recentExerciseIds(sets: { exercise_id: string }[], limit = 6): string[] {
  return [...new Set(sets.map((s) => s.exercise_id))].slice(0, limit);
}

/**
 * What the exercise picker lists. With no search or filter: recent exercises,
 * then the whole library A to Z. A search needs every typed word in the name
 * ("lat pull" finds Lat Pulldown); names starting with it come first.
 */
export function pickerList<T extends { id: string; name: string; equipment: string }>(
  library: T[],
  { query, equipment, recentIds }: { query: string; equipment: string | null; recentIds: string[] },
): { recent: T[]; all: T[]; exact: T | null } {
  const q = query.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  const all = library
    .filter((e) => (!equipment || e.equipment === equipment) && words.every((w) => e.name.toLowerCase().includes(w)))
    .sort((a, b) => (q ? Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)) : 0) || byName(a, b));
  const byId = new Map(library.map((e) => [e.id, e]));
  const recent = q || equipment ? [] : recentIds.map((id) => byId.get(id)).filter((e): e is T => !!e);
  return { recent, all, exact: q ? library.find((e) => e.name.trim().toLowerCase() === q) ?? null : null };
}
