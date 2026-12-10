/**
 * Stall and deload hints (backlog item 10). When an exercise's estimated
 * max has not beaten its earlier best for 3 or more sessions in a row, the
 * logger suggests a lighter session or a swap. The estimates come from the
 * exercise_session_best SQL view; this only reads them. Pure.
 */

/** Sessions without a new best before the hint shows. */
export const STALL_SESSIONS = 3;

/** A new best must beat the old one by more than this share (0.5%), so rounding noise is not progress. */
const MIN_GAIN = 0.005;

/** Share taken off for a lighter session. */
export const DELOAD_SHARE = 0.1;

/**
 * Sessions in a row, ending with the latest, that did not set a new best
 * estimated max. e1rms are per session, oldest first. Returns 0 when there
 * is not enough history (fewer than STALL_SESSIONS + 1 sessions) or the
 * latest session was a new best.
 */
export function sessionsSinceBest(e1rms: number[]): number {
  if (e1rms.length < STALL_SESSIONS + 1) return 0;
  let best = e1rms[0];
  let since = 0;
  for (const e of e1rms.slice(1)) {
    if (e > best * (1 + MIN_GAIN)) {
      best = e;
      since = 0;
    } else {
      best = Math.max(best, e);
      since++;
    }
  }
  return since;
}

/** True when the hint should show. */
export function isStalled(e1rms: number[]): boolean {
  return sessionsSinceBest(e1rms) >= STALL_SESSIONS;
}

/**
 * A lighter weight for today: about 10% off, rounded down to the exercise's
 * weight step so it is a weight the machine or plates can make, and never
 * below one step. 80 kg on a 2.5 step is 70 kg.
 */
export function deloadWeight(weightKg: number, stepKg: number): number {
  const step = stepKg > 0 ? stepKg : 2.5;
  const target = weightKg * (1 - DELOAD_SHARE);
  const steps = Math.floor(target / step + 1e-9);
  return Math.max(step, Math.round(steps * step * 100) / 100);
}

/** Exercises that have stalled, with how many sessions since their best. */
export function stallCounts(e1rms: Map<string, number[]>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, list] of e1rms) {
    const n = sessionsSinceBest(list);
    if (n >= STALL_SESSIONS) out[id] = n;
  }
  return out;
}
