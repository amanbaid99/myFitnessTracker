/**
 * "Export my data" (backlog 29): every finished workout's live sets, and the
 * body weight log, as CSV files a spreadsheet opens and the Repd import
 * reads back (its template columns Date, Exercise, Weight, Reps, Unit,
 * Type and Seconds). Weights are stored in kg and shown here in the
 * person's unit, like everywhere else. Pure, so it is unit tested.
 */
import { fromKg, type Units } from "./units";

export interface ExportWorkout {
  id: string;
  name: string;
  startedAt: string;
  endedAt: string;
}

export interface ExportSet {
  workoutId: string;
  exerciseId: string;
  setNo: number;
  setType: "warmup" | "working" | "drop";
  weightKg: number | null;
  addedKg: number;
  reps: number | null;
  durationSec: number | null;
  assistanceKg: number | null;
  rpe: number | null;
  loggedAt: string;
}

export const WORKOUT_HEADERS = ["Date", "Workout", "Duration (min)", "Exercise", "Type", "Set", "Weight", "Added weight", "Assistance", "Unit", "Reps", "Seconds", "RPE"];
export const BODY_WEIGHT_HEADERS = ["Date", "Weight", "Unit"];

/**
 * One CSV cell. Quotes when needed, and text that a spreadsheet would run
 * as a formula (starting with =, +, - or @) gets a leading apostrophe.
 */
export function csvCell(value: string | number | null, text = false): string {
  if (value === null) return "";
  let s = String(value);
  if (text && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const line = (cells: string[]) => cells.join(",");

/** A valid IANA time zone, else UTC. */
export function safeTimeZone(tz: string | null | undefined): string {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/** "2026-06-02 18:05" in the given time zone, which the import reads back. */
export function localStamp(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

const weightCell = (kg: number | null, units: Units) => (kg === null ? null : fromKg(kg, units));

/**
 * Workouts oldest first, sets in the order they were logged. Sets of
 * workouts not in the list (open or cancelled ones) are left out. The
 * Weight column is the full load (base plus any add-on); on bodyweight
 * moves it is empty and Added weight holds what was added.
 */
export function workoutsCsv(workouts: ExportWorkout[], sets: ExportSet[], names: Map<string, string>, units: Units, timeZone: string): string {
  const byWorkout = new Map<string, ExportSet[]>();
  for (const s of sets) byWorkout.set(s.workoutId, [...(byWorkout.get(s.workoutId) ?? []), s]);
  const rows = [line(WORKOUT_HEADERS)];
  for (const w of [...workouts].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))) {
    const date = localStamp(w.startedAt, timeZone);
    const minutes = Math.max(0, Math.round((Date.parse(w.endedAt) - Date.parse(w.startedAt)) / 60_000));
    const list = (byWorkout.get(w.id) ?? []).toSorted((a, b) => a.loggedAt.localeCompare(b.loggedAt));
    for (const s of list) {
      const bodyweight = s.weightKg === null;
      rows.push(line([
        csvCell(date),
        csvCell(w.name, true),
        csvCell(minutes),
        csvCell(names.get(s.exerciseId) ?? "Unknown exercise", true),
        csvCell(s.setType),
        csvCell(s.setNo),
        csvCell(bodyweight ? null : weightCell(s.weightKg! + s.addedKg, units)),
        csvCell(bodyweight && s.addedKg > 0 ? weightCell(s.addedKg, units) : null),
        csvCell(weightCell(s.assistanceKg, units)),
        csvCell(units),
        csvCell(s.reps),
        csvCell(s.durationSec),
        csvCell(s.rpe),
      ]));
    }
  }
  return `${rows.join("\r\n")}\r\n`;
}

/** The body weight log, oldest first. */
export function bodyWeightsCsv(entries: { day: string; weightKg: number }[], units: Units): string {
  const rows = [line(BODY_WEIGHT_HEADERS)];
  for (const e of [...entries].sort((a, b) => a.day.localeCompare(b.day))) rows.push(line([csvCell(e.day), csvCell(fromKg(e.weightKg, units)), csvCell(units)]));
  return `${rows.join("\r\n")}\r\n`;
}

export type ExportKind = "workouts" | "body-weight";

/** "repd-workouts-2026-12-25.csv". */
export function exportFileName(kind: ExportKind, day: string): string {
  return `repd-${kind}-${day}.csv`;
}
