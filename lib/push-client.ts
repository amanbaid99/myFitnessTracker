"use client";

/**
 * Browser side of workout notifications: Web Push subscriptions for
 * reminders (saved with save_push_subscription) and the local "workout in
 * progress" notification. Every call fails quietly: notifications are an
 * extra and must never get in the way of logging a set.
 */

import { createClient } from "@/lib/supabase/client";
import { base64UrlToBytes, DEFAULT_IDLE_MINUTES, pushSupport, REST_NOTIFICATION_TAG, WORKOUT_NOTIFICATION_TAG, type PushSupport, type WorkoutNotice } from "@/lib/workout-reminders";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

/**
 * Reminders are on by default (Aman, 7 Dec): set only when someone turns
 * them off in Settings, so they are never asked or enrolled again on this
 * device. Signing out does not set it.
 */
const OPT_OUT_KEY = "wt-reminders-off";

function optedOut(): boolean {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}
function setOptedOut(value: boolean) {
  try {
    if (value) localStorage.setItem(OPT_OUT_KEY, "1");
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch {
    /* private mode: nothing to remember */
  }
}

export function detectPushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  return pushSupport({
    hasPush: "serviceWorker" in navigator && "PushManager" in window,
    hasNotification: "Notification" in window,
    ios,
    standalone,
    publicKey: PUBLIC_KEY,
  });
}

/** True when this device may show notifications. */
export function notificationsAllowed(): boolean {
  return typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted";
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return (await navigator.serviceWorker.getRegistration()) ?? null;
  } catch {
    return null;
  }
}

/** The phone's IANA time zone, e.g. "Asia/Kolkata", or null if unknown. */
function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

export interface ReminderSetting {
  idleMinutes: number;
  /** The 8 am nudge on this device; null until the nudge columns exist (older database). */
  dailyNudge: boolean | null;
  timeZone: string | null;
  endpoint: string;
}

/** This device's reminder setting, or null when reminders are off here. */
export async function currentReminder(): Promise<ReminderSetting | null> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription().catch(() => null);
  if (!sub || !notificationsAllowed()) return null;
  const db = createClient().from("push_subscriptions");
  const full = await db.select("idle_minutes, daily_nudge, time_zone").eq("endpoint", sub.endpoint).maybeSingle();
  if (!full.error) {
    return full.data ? { idleMinutes: full.data.idle_minutes, dailyNudge: full.data.daily_nudge, timeZone: full.data.time_zone, endpoint: sub.endpoint } : null;
  }
  // Before the daily nudge migration: the columns are missing, so read the old ones.
  const { data } = await createClient().from("push_subscriptions").select("idle_minutes").eq("endpoint", sub.endpoint).maybeSingle();
  return data ? { idleMinutes: data.idle_minutes, dailyNudge: null, timeZone: null, endpoint: sub.endpoint } : null;
}

/**
 * Keeps this device's time zone current, so the nudge comes at 8 am where
 * the phone is. Quiet on failure (older database, offline).
 */
async function syncTimeZone(setting: Pick<ReminderSetting, "endpoint" | "timeZone">): Promise<void> {
  const zone = deviceTimeZone();
  if (!zone || zone === setting.timeZone) return;
  await createClient().rpc("update_push_preferences", { p_endpoint: setting.endpoint, p_time_zone: zone }).then(() => null, () => null);
}

/** Turns the daily nudge on or off for this device. Returns an error message or null. */
export async function setDailyNudge(on: boolean): Promise<string | null> {
  const setting = await currentReminder().catch(() => null);
  if (!setting) return "Turn on workout reminders first.";
  const { error } = await createClient().rpc("update_push_preferences", {
    p_endpoint: setting.endpoint,
    p_time_zone: deviceTimeZone(),
    p_daily_nudge: on,
  });
  return error ? "Could not save. Check your connection and try again." : null;
}

/** Asks for permission (must follow a tap), subscribes and saves. Returns an error message or null. */
export async function enableReminders(idleMinutes: number): Promise<string | null> {
  if (detectPushSupport() !== "ok" || !PUBLIC_KEY) return "Reminders are not available on this device.";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "Notifications are blocked. Allow them for Repd in your phone or browser settings.";
  const reg = await registration();
  if (!reg) return "Could not set up notifications. Reload the app and try again.";
  try {
    const sub = (await reg.pushManager.getSubscription())
      ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(PUBLIC_KEY) }));
    const json = sub.toJSON();
    const { error } = await createClient().rpc("save_push_subscription", {
      p_endpoint: sub.endpoint,
      p_p256dh: json.keys?.p256dh ?? "",
      p_auth: json.keys?.auth ?? "",
      p_idle_minutes: idleMinutes,
    });
    if (error) throw error;
    setOptedOut(false);
    await syncTimeZone({ endpoint: sub.endpoint, timeZone: null });
    return null;
  } catch {
    return "Could not turn on reminders. Check your connection and try again.";
  }
}

/**
 * Stops reminders on this device. `optOut` (Settings, Turn off) also stops
 * them being turned back on by default; sign-out leaves it unset.
 */
export async function disableReminders({ optOut = false }: { optOut?: boolean } = {}): Promise<string | null> {
  if (optOut) setOptedOut(true);
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription().catch(() => null);
  if (!sub) return null;
  try {
    const { error } = await createClient().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    if (error) throw error;
    await sub.unsubscribe().catch(() => false);
    return null;
  } catch {
    return "Could not turn off reminders. Check your connection and try again.";
  }
}

/**
 * Shows the single workout notification. Any copy already showing is closed
 * first, because iOS does not replace notifications by tag and would stack
 * them. With `onlyIfMissing`, nothing happens while one is still showing,
 * so it only comes back after being swiped away.
 */
export async function showWorkoutNotice(notice: WorkoutNotice, { onlyIfMissing = false }: { onlyIfMissing?: boolean } = {}): Promise<void> {
  if (!notificationsAllowed()) return;
  const reg = await registration();
  if (!reg) return;
  const shown = await reg.getNotifications({ tag: notice.tag }).catch(() => [] as Notification[]);
  if (onlyIfMissing && shown.length) return;
  shown.forEach((n) => n.close());
  await reg.showNotification(notice.title, {
    body: notice.body,
    tag: notice.tag,
    silent: true,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url: notice.url },
    ...(notice.timestamp ? { timestamp: notice.timestamp } : {}),
  } as NotificationOptions).catch(() => {});
}

/** Removes the workout notification, if one is showing. */
export async function clearWorkoutNotice(): Promise<void> {
  const reg = await registration();
  const shown = await reg?.getNotifications({ tag: WORKOUT_NOTIFICATION_TAG }).catch(() => []);
  shown?.forEach((n) => n.close());
}

/**
 * On by default: where notifications are already allowed and this device
 * has no reminder yet, sign it up at the default minutes. Never asks.
 */
export async function ensureDefaultReminders(): Promise<void> {
  if (detectPushSupport() !== "ok" || optedOut() || !notificationsAllowed()) return;
  try {
    const setting = await currentReminder();
    // Devices that turned reminders on before the nudge learn their time zone here.
    if (setting) return syncTimeZone(setting);
    await enableReminders(DEFAULT_IDLE_MINUTES);
  } catch {
    /* tried again next time the app opens */
  }
}

/**
 * Called from the tap on Start workout: the one moment the phone's
 * permission question makes sense. Asks once per device (the browser
 * remembers the answer); does nothing after a Turn off or a No.
 */
export function askForRemindersOnStart(): void {
  if (detectPushSupport() !== "ok" || optedOut() || Notification.permission !== "default") return;
  void enableReminders(DEFAULT_IDLE_MINUTES).catch(() => null);
}

/**
 * Rest alerts (Aman, 10 Dec): the server copy of when the running rest
 * ends, so a push can sound with the phone locked. One row per person;
 * calls run in order so a delete never overtakes the upsert before it.
 * Fails quietly (offline: the in-app beep still works on screen).
 */
let restQueue: Promise<unknown> = Promise.resolve();
export function syncRestAlert(workoutId: string, fireAt: number | null): void {
  if (!notificationsAllowed()) return;
  restQueue = restQueue.then(async () => {
    const db = createClient().from("rest_alerts");
    if (fireAt === null) await db.delete().eq("workout_id", workoutId);
    else {
      const iso = new Date(fireAt).toISOString();
      await db.upsert({ workout_id: workoutId, fire_at: iso, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    }
  }).catch(() => null);
}

/** Removes "Rest over" notifications once the person is back in the app. */
export async function clearRestNotices(): Promise<void> {
  const reg = await registration();
  const shown = await reg?.getNotifications({ tag: REST_NOTIFICATION_TAG }).catch(() => []);
  shown?.forEach((n) => n.close());
}
