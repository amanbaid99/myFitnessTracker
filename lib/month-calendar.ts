/**
 * The month calendar on History (demo preview, 10 Dec): one month, Monday
 * to Sunday, with the workouts of each day, in the device timezone. Pure.
 */

import { dayKey, weekStart } from "./progress";

export interface MonthDay<T> {
  key: string;
  date: Date;
  /** Day belongs to the month shown (the grid pads with the days around it). */
  inMonth: boolean;
  future: boolean;
  today: boolean;
  workouts: T[];
}

/**
 * Whole weeks covering a month, Monday first, each day with its workouts
 * oldest first. month is 0 to 11.
 */
export function monthGrid<T extends { startedAt: string }>(year: number, month: number, workouts: T[], now: Date): MonthDay<T>[][] {
  const byDay = new Map<string, T[]>();
  for (const w of [...workouts].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const key = dayKey(new Date(w.startedAt));
    byDay.set(key, [...(byDay.get(key) ?? []), w]);
  }
  const todayKey = dayKey(now);
  const first = weekStart(new Date(year, month, 1));
  const last = new Date(year, month + 1, 0);
  const weeks: MonthDay<T>[][] = [];
  for (let start = first; start <= last; start = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = dayKey(date);
      return { key, date, inMonth: date.getMonth() === month, future: key > todayKey, today: key === todayKey, workouts: byDay.get(key) ?? [] };
    }));
  }
  return weeks;
}

/** Workouts started in a month. */
export function monthCount(year: number, month: number, workouts: { startedAt: string }[]): number {
  return workouts.filter((w) => {
    const d = new Date(w.startedAt);
    return d.getFullYear() === year && d.getMonth() === month;
  }).length;
}

/** Year and month a step away, e.g. December 2026 back one is November 2026. */
export function shiftMonth(year: number, month: number, by: number): { year: number; month: number } {
  const d = new Date(year, month + by, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/** The month of the earliest workout, so the calendar never goes back past it. */
export function earliestMonth(workouts: { startedAt: string }[], now: Date): { year: number; month: number } {
  const first = workouts.reduce<Date>((min, w) => {
    const d = new Date(w.startedAt);
    return d < min ? d : min;
  }, now);
  return { year: first.getFullYear(), month: first.getMonth() };
}

/** Minutes trained in a month, from app workouts with a start and end. */
export function monthMinutes(year: number, month: number, workouts: { startedAt: string; endedAt: string; source?: string }[]): number {
  return workouts.reduce((sum, w) => {
    const d = new Date(w.startedAt);
    if (d.getFullYear() !== year || d.getMonth() !== month || (w.source && w.source !== "app")) return sum;
    const min = Math.round((Date.parse(w.endedAt) - Date.parse(w.startedAt)) / 60000);
    return sum + (Number.isFinite(min) && min > 0 ? min : 0);
  }, 0);
}

/** "4h 12m", "45m", "0m". */
export function hoursText(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}
