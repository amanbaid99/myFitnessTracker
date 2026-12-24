/**
 * workout-reminders: called every 5 minutes by pg_cron
 * (call_workout_reminders, migration 20261207090000) with the secret from
 * Vault. Asks due_workout_reminders() for open workouts that have had no new
 * set for each device's chosen minutes, sends one Web Push per device and
 * records it so it is not sent again. Devices the push service says are gone
 * (404 or 410) are removed.
 *
 * With body {"kind":"rest"} (call_rest_alerts, every 10 seconds, only when
 * one is due) it sends rest timer alerts instead: take_due_rest_alerts()
 * removes the due rows as it returns them, so each goes out once.
 *
 * With body {"kind":"nudge"} (call_daily_nudges, every 15 minutes, only
 * when a device may be in its 8 am window) it sends the daily nudge from
 * due_daily_nudges() and records it in daily_nudges, once per device and
 * local day (migration 20261224090000).
 *
 * Plain Request/Response/fetch only; sending is injected (index.ts wires
 * web-push), so it is unit tested under Node.
 */

import { nudgeNotice, reminderNotice, restNotice } from "../../../lib/workout-reminders.ts";

export interface Env {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export const SECRET_HEADER = "x-webhook-secret";

export interface DueReminder {
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_id: string;
  workout_id: string;
  routine_name: string | null;
  active_at: string;
  stage: 1 | 2;
  idle_minutes: number;
}

export interface DueRestAlert {
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  workout_id: string;
  routine_name: string | null;
}

export interface DueNudge {
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_id: string;
  local_day: string;
  name: string | null;
  routine_name: string | null;
  exercise_count: number | null;
}

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Sends one push; resolves to the push service's HTTP status, or throws. */
export type SendPush = (target: PushTarget, payload: string) => Promise<number>;

type Log = (message: string, fields?: Record<string, unknown>) => void;

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function rest(env: Required<Env>, fetchFn: typeof fetch, path: string, init: RequestInit = {}) {
  const res = await fetchFn(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

/** Compares secrets without leaking where they differ (hash, then XOR). */
export async function secretsMatch(given: string, expected: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(given)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/** The push payload the service worker shows (public/sw.js). */
export function payloadFor(row: DueReminder): string {
  return JSON.stringify(reminderNotice({
    workoutId: row.workout_id,
    name: row.routine_name,
    stage: row.stage,
    idleMinutes: row.idle_minutes,
  }));
}

export async function handle(
  req: Request,
  env: Env,
  send: SendPush | null,
  fetchFn: typeof fetch = fetch,
  log: Log = (message, fields) => console.error(message, fields ?? ""),
): Promise<Response> {
  if (req.method !== "POST") return json(405, { error: "method not allowed" });
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !send) {
    log("workout-reminders: missing secrets", {
      SUPABASE_URL: Boolean(SUPABASE_URL),
      SUPABASE_SERVICE_ROLE_KEY: Boolean(SUPABASE_SERVICE_ROLE_KEY),
      VAPID: Boolean(send),
    });
    return json(500, { error: "not configured" });
  }
  const cfg = { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY };

  const given = req.headers.get(SECRET_HEADER);
  let expected: unknown = null;
  try {
    expected = given ? await rest(cfg, fetchFn, "rpc/workout_reminders_secret", { method: "POST", body: "{}" }) : null;
  } catch {
    expected = null;
  }
  if (!given || typeof expected !== "string" || expected.length < 32 || !(await secretsMatch(given, expected))) {
    log("workout-reminders: rejected request with a missing or wrong secret");
    return json(401, { error: "unauthorized" });
  }

  let kind = "";
  try {
    kind = String((JSON.parse((await req.text()) || "{}") as { kind?: unknown }).kind ?? "");
  } catch {
    kind = "";
  }
  if (kind === "rest") return restAlerts(cfg, send, fetchFn, log);
  if (kind === "nudge") return dailyNudges(cfg, send, fetchFn, log);

  let due: DueReminder[];
  try {
    due = (await rest(cfg, fetchFn, "rpc/due_workout_reminders", { method: "POST", body: "{}" })) ?? [];
  } catch (err) {
    log("workout-reminders: could not read due reminders", { error: String(err) });
    return json(500, { error: "read failed" });
  }

  let sent = 0, gone = 0, failed = 0;
  for (const row of due) {
    let status: number;
    try {
      status = await send({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payloadFor(row));
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      status = typeof code === "number" ? code : 0;
    }
    try {
      if (status === 404 || status === 410) {
        gone++;
        await rest(cfg, fetchFn, `push_subscriptions?id=eq.${encodeURIComponent(row.subscription_id)}`, { method: "DELETE" });
      } else if (status >= 200 && status < 300) {
        sent++;
        await rest(cfg, fetchFn, "workout_reminders", {
          method: "POST",
          headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({
            subscription_id: row.subscription_id,
            workout_id: row.workout_id,
            user_id: row.user_id,
            active_at: row.active_at,
            stage: row.stage,
          }),
        });
      } else {
        // Tried again on the next run.
        failed++;
        log("workout-reminders: push failed", { status });
      }
    } catch (err) {
      log("workout-reminders: could not record a reminder", { error: String(err) });
    }
  }
  return json(200, { due: due.length, sent, gone, failed });
}

/** Status of one push; a thrown web-push error carries the service's status. */
async function pushStatus(send: SendPush, row: { endpoint: string; p256dh: string; auth: string }, payload: string): Promise<number> {
  try {
    return await send({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload);
  } catch (err) {
    const code = (err as { statusCode?: number }).statusCode;
    return typeof code === "number" ? code : 0;
  }
}

/** Rest timer alerts: already removed from the table by take_due_rest_alerts. */
async function restAlerts(cfg: Required<Env>, send: SendPush, fetchFn: typeof fetch, log: Log): Promise<Response> {
  let due: DueRestAlert[];
  try {
    due = (await rest(cfg, fetchFn, "rpc/take_due_rest_alerts", { method: "POST", body: "{}" })) ?? [];
  } catch (err) {
    log("workout-reminders: could not read due rest alerts", { error: String(err) });
    return json(500, { error: "read failed" });
  }
  const results = await Promise.all(due.map(async (row) => {
    const status = await pushStatus(send, row, JSON.stringify(restNotice({ workoutId: row.workout_id, name: row.routine_name })));
    if (status === 404 || status === 410) {
      await rest(cfg, fetchFn, `push_subscriptions?id=eq.${encodeURIComponent(row.subscription_id)}`, { method: "DELETE" }).catch(() => null);
      return "gone";
    }
    if (status >= 200 && status < 300) return "sent";
    log("workout-reminders: rest push failed", { status });
    return "failed";
  }));
  const count = (k: string) => results.filter((r) => r === k).length;
  return json(200, { kind: "rest", due: due.length, sent: count("sent"), gone: count("gone"), failed: count("failed") });
}

/** The daily nudge payload for one device. */
export function nudgePayload(row: DueNudge): string {
  return JSON.stringify(nudgeNotice({ name: row.name, routineName: row.routine_name, exerciseCount: row.exercise_count, day: row.local_day }));
}

/** Daily nudges: sent, then logged so the next run that day skips the device. */
async function dailyNudges(cfg: Required<Env>, send: SendPush, fetchFn: typeof fetch, log: Log): Promise<Response> {
  let due: DueNudge[];
  try {
    due = (await rest(cfg, fetchFn, "rpc/due_daily_nudges", { method: "POST", body: "{}" })) ?? [];
  } catch (err) {
    log("workout-reminders: could not read due nudges", { error: String(err) });
    return json(500, { error: "read failed" });
  }
  const results = await Promise.all(due.map(async (row) => {
    const status = await pushStatus(send, row, nudgePayload(row));
    try {
      if (status === 404 || status === 410) {
        await rest(cfg, fetchFn, `push_subscriptions?id=eq.${encodeURIComponent(row.subscription_id)}`, { method: "DELETE" });
        return "gone";
      }
      if (status >= 200 && status < 300) {
        await rest(cfg, fetchFn, "daily_nudges", {
          method: "POST",
          headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({ subscription_id: row.subscription_id, user_id: row.user_id, local_day: row.local_day }),
        });
        return "sent";
      }
    } catch (err) {
      log("workout-reminders: could not record a nudge", { error: String(err) });
      return status >= 200 && status < 300 ? "sent" : "failed";
    }
    // Tried again on the next run, until the 8 am window closes.
    log("workout-reminders: nudge push failed", { status });
    return "failed";
  }));
  const count = (k: string) => results.filter((r) => r === k).length;
  return json(200, { kind: "nudge", due: due.length, sent: count("sent"), gone: count("gone"), failed: count("failed") });
}
