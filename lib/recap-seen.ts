/**
 * Which workout recaps count as new on this device (Aman, 17 Dec). History
 * says "Recap ready" only for a recap that arrived after this device first
 * opened History and has not been opened since, so the label carries news
 * instead of repeating on every row. Kept in localStorage: it is a
 * per-device convenience, and losing it only makes recaps look read.
 */

import type { RecapStatus } from "./history";

export interface RecapsSeen {
  /** When this device started tracking; recaps for workouts ended before it count as seen. */
  since: string;
  ids: string[];
}

const KEY = "repd-recaps-seen";
const MAX_IDS = 200;

/** A ready recap the person has not opened on this device. Pure. */
export function isNewRecap(status: RecapStatus | null, w: { id: string; endedAt: string }, seen: RecapsSeen | null): boolean {
  if (status !== "ready" || !seen) return false;
  return Date.parse(w.endedAt) > Date.parse(seen.since) && !seen.ids.includes(w.id);
}

/** The row's recap words: news and exceptions only. Pure. */
export function recapRowLabel(status: RecapStatus | null, isNew: boolean): string | null {
  if (status === "ready") return isNew ? "Recap ready" : null;
  if (status === "pending") return "Recap on its way";
  if (status === "none") return "No recap";
  return null;
}

/** Adds an opened recap, newest last, keeping the list short. Pure. */
export function withSeen(seen: RecapsSeen, id: string): RecapsSeen {
  if (seen.ids.includes(id)) return seen;
  return { since: seen.since, ids: [...seen.ids, id].slice(-MAX_IDS) };
}

/** This device's record, started now on first use. Null where storage is blocked. */
export function readRecapsSeen(nowIso: string): RecapsSeen | null {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<RecapsSeen>) : null;
    if (parsed && typeof parsed.since === "string" && Array.isArray(parsed.ids)) return { since: parsed.since, ids: parsed.ids.filter((x): x is string => typeof x === "string") };
    const fresh = { since: nowIso, ids: [] };
    localStorage.setItem(KEY, JSON.stringify(fresh));
    return fresh;
  } catch {
    return null;
  }
}

export function markRecapSeen(id: string): void {
  const seen = readRecapsSeen(new Date().toISOString());
  if (!seen) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(withSeen(seen, id)));
  } catch {
    // Storage blocked: the recap simply stays marked as new.
  }
}
