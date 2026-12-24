/**
 * Workout notifications (Aman, 7 Dec 2026): the "workout in progress"
 * notification shown while the logger is in the background, and the Web
 * Push reminders sent when an open workout has had no new set for a while.
 * Pure functions, shared by the app and the workout-reminders Edge Function.
 */

/** One tag for every workout notification, so each replaces the last. */
export const WORKOUT_NOTIFICATION_TAG = "workout-active";
/** The morning nudge has its own tag, so the next day's replaces it. */
export const NUDGE_NOTIFICATION_TAG = "daily-nudge";
/** Rest alerts get their own tag so they never replace the workout notification. */
export const REST_NOTIFICATION_TAG = "rest-timer";
/** While the logger is on screen it beeps itself; the server alert is withdrawn this close to the end. */
export const REST_ALERT_HANDOVER_MS = 3000;

/** Minutes without a new set before the first reminder; the second comes at 3x. */
export const IDLE_CHOICES = [10, 15, 20, 30, 45, 60] as const;
export const DEFAULT_IDLE_MINUTES = 20;

export interface WorkoutNotice {
  title: string;
  body: string;
  tag: string;
  url: string;
  /** When it started; Android shows the time since in the notification header. */
  timestamp?: number;
}

/** Clock time as 24 h "HH:MM" in the device's timezone. */
function clock(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * "Workout in progress", kept in the notification list for the whole
 * workout. Fixed text (no set count) so it never needs re-posting: on iPhone
 * every re-post is a new banner and a second copy, since iOS does not
 * replace by tag.
 */
export function activeNotice(input: { workoutId: string; name: string; startedAt: string }): WorkoutNotice {
  return {
    title: `${input.name || "Workout"} in progress`,
    body: `Started ${clock(input.startedAt)}. Tap to go back.`,
    tag: WORKOUT_NOTIFICATION_TAG,
    url: `/workout/${input.workoutId}`,
    timestamp: Date.parse(input.startedAt),
  };
}

/** The push sent after a quiet spell: stage 1 after N minutes, stage 2 after 3 x N. */
export function reminderNotice(input: { workoutId: string; name: string | null; stage: 1 | 2; idleMinutes: number }): WorkoutNotice {
  const name = input.name?.trim() || "Your workout";
  const url = `/workout/${input.workoutId}`;
  if (input.stage === 1) {
    return {
      title: "Still training?",
      body: `No new sets in ${name} for ${input.idleMinutes} min. Tap to log a set or finish.`,
      tag: WORKOUT_NOTIFICATION_TAG,
      url,
    };
  }
  return {
    title: "Forgot to finish?",
    body: `${name} is still open. Finish it so your history and streak stay right.`,
    tag: WORKOUT_NOTIFICATION_TAG,
    url,
  };
}

/** The push when rest ends while the phone is locked or Repd is in the background (Aman, 10 Dec). */
export function restNotice(input: { workoutId: string; name: string | null }): WorkoutNotice {
  const name = input.name?.trim();
  return {
    title: "Rest over",
    body: name ? `Next set in ${name}. Tap to go back.` : "Time for your next set. Tap to go back.",
    tag: REST_NOTIFICATION_TAG,
    url: `/workout/${input.workoutId}`,
  };
}

/**
 * The daily nudge (Aman, 24 Dec): 8 am phone time, on by default, skipped
 * on days already trained and once the week's goal is met. Plain and
 * personal: the first name and the next day in the plan, with one of three
 * lines picked by the date so it does not read the same every morning.
 * Opens Today.
 */
export function nudgeNotice(input: { name: string | null; routineName: string | null; exerciseCount: number | null; day: string }): WorkoutNotice {
  const first = input.name?.trim().split(/\s+/)[0];
  const routine = input.routineName?.trim();
  const exercises = input.exerciseCount ? `${input.exerciseCount} ${input.exerciseCount === 1 ? "exercise" : "exercises"}` : null;
  const lines = routine
    ? [
        exercises ? `${routine} is up next: ${exercises}, with weights filled in from last time.` : `${routine} is up next, with weights filled in from last time.`,
        `${routine} is next in your plan. Tap to start when you are ready.`,
        `Today's workout is ${routine}. One set at a time.`,
      ]
    : ["A short session still counts. Tap to start a workout.", "Ready to train today? Tap to start a workout.", "One workout today keeps your week on track."];
  // Day number since 1970, so each date picks the same line everywhere.
  const pick = Math.floor(Date.parse(`${input.day}T00:00:00Z`) / 86_400_000) % lines.length;
  return {
    title: first ? `Morning, ${first}` : "Good morning",
    body: lines[Number.isFinite(pick) ? pick : 0],
    tag: NUDGE_NOTIFICATION_TAG,
    url: "/",
  };
}

/**
 * What the server should hold for the rest timer right now: the time it
 * ends, or null (no rest, paused, or close enough to the end that the logger
 * on screen beeps itself).
 */
export function restAlertTarget(rest: { endsAt: number; pausedLeft?: number } | null, now: number, visible: boolean): number | null {
  if (!rest || rest.pausedLeft != null || rest.endsAt <= now) return null;
  if (visible && rest.endsAt - now <= REST_ALERT_HANDOVER_MS) return null;
  return rest.endsAt;
}

/** Elapsed time as "m:ss" or "h:mm:ss", for the in-app bar. */
export function elapsedLabel(startedAt: string, now: number): string {
  const total = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** Web Push application server keys are URL-safe base64; the browser wants bytes. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export type PushSupport = "ok" | "unsupported" | "needs-install" | "not-configured";

/** Whether this browser can get workout reminders, and if not, why. */
export function pushSupport(env: { hasPush: boolean; hasNotification: boolean; ios: boolean; standalone: boolean; publicKey: string | undefined }): PushSupport {
  if (!env.publicKey) return "not-configured";
  // iPhone and iPad only allow Web Push in an app added to the Home Screen (iOS 16.4+).
  if (env.ios && !env.standalone) return "needs-install";
  if (!env.hasPush || !env.hasNotification) return "unsupported";
  return "ok";
}
