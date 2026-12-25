/**
 * Product analytics and session replay (PostHog), browser only.
 *
 * Privacy (see the Privacy Policy and DECISIONS.md):
 * - People are identified by their account id only, never name or email.
 * - Replays hide everything typed into inputs, and any text inside an
 *   element with the class "ph-mask" (names, emails, Coach chats, notes).
 * - Event properties are counts and choices, never free text. Crash
 *   reports (PostHog error tracking) carry the error's own message and
 *   stack, which come from code, plus which screen broke.
 * - Nothing is sent from local builds (localhost), so testing stays out.
 * Speed: posthog-js (about 100 KB compressed, plus the replay and survey
 *   add-ons it fetches) loads only after the page has painted and the
 *   browser is idle, so it never slows the first screen. Events sent before
 *   then wait in a short queue (lib/deferred.ts).
 * Events go to /rpi on our own domain, rewritten to PostHog in
 * next.config.ts, so ad blockers don't drop them.
 */

import type { PostHog } from "posthog-js";
import { deferred } from "./deferred";
import { MASK } from "./mask";

export { MASK };

/** The project's public token: it only allows sending events, so it is safe in the browser. */
export const POSTHOG_TOKEN = "phc_xTgxAc8HqgQfWMQPxzdUoR7Si8p28ysj5HmUuxkmngBU";
export const INGEST_PATH = "/rpi";

export type AnalyticsEvent =
  | "workout_started"
  | "set_logged"
  | "drop_set_added"
  | "plates_opened"
  | "stall_hint_used"
  | "workout_finished"
  | "plan_created"
  | "plan_edited"
  | "coach_question_asked"
  | "ai_review_retried"
  | "warmup_written_with_ai"
  | "starting_weights_saved"
  | "set_fixed"
  | "warmup_set_added"
  | "body_weight_logged"
  | "theme_changed"
  | "alternate_switched"
  | "guide_tour_ended"
  | "whats_new_closed"
  | "workout_screen_error"
  | "anatomy_opened"
  | "muscles_suggested"
  | "muscles_approved"
  | "muscle_card_dismissed"
  | "history_imported"
  | "import_undone"
  | "quick_log_saved"
  | "workout_renamed"
  | "workout_deleted"
  | "workout_reminders_on"
  | "daily_nudge_on"
  | "daily_nudge_off"
  | "workout_reminders_off"
  | "data_exported"
  | "exercise_demo_opened"
  | "slow_app_open";

/** What a plan_edited event changed (app/(app)/plans/[id]/plan-editor.tsx). */
export type PlanEditKind =
  | "plan_renamed"
  | "plan_deleted"
  | "day_added"
  | "day_removed"
  | "day_renamed"
  | "day_moved"
  | "day_optional"
  | "day_prep"
  | "exercise_added"
  | "exercise_removed"
  | "exercise_moved"
  | "exercises_reordered"
  | "exercise_edited"
  | "exercise_swapped"
  | "alternate_added"
  | "alternate_removed"
  | "superset"
  | "mark_custom";

type Props = Record<string, string | number | boolean | null>;

const client = deferred<PostHog>();
let started = false;

/** True on the real site; false on this machine and test builds. */
export function analyticsAllowed(hostname: string): boolean {
  return !(hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname.endsWith(".local"));
}

/** Waits for the page to load and the browser to be idle (or 4 s at most). */
function whenIdle(fn: () => void) {
  const idle = () => ("requestIdleCallback" in window ? window.requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 1500));
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}

export function initAnalytics(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  if (!analyticsAllowed(window.location.hostname)) {
    client.close();
    return;
  }
  whenIdle(() => {
    import("posthog-js")
      .then(({ default: posthog }) => {
        posthog.init(POSTHOG_TOKEN, {
          api_host: INGEST_PATH,
          ui_host: "https://us.posthog.com",
          defaults: "2026-08-30",
          // Only signed-in people get a profile; visitors stay anonymous.
          person_profiles: "identified_only",
          session_recording: { maskAllInputs: true, maskTextSelector: `.${MASK}` },
          // Crashes nothing else catches (unhandled errors and rejections) go to error tracking.
          capture_exceptions: true,
        });
        client.resolve(posthog);
      })
      // Analytics must never break the app.
      .catch(() => client.close());
  });
}

export function track(event: AnalyticsEvent, props?: Props): void {
  client.run((posthog) => posthog.capture(event, props));
}

/**
 * Sends an error a screen caught (error.tsx, global-error.tsx) to PostHog
 * error tracking, with which screen it was. Never throws.
 */
export function captureError(error: unknown, screen: string): void {
  client.run((posthog) => {
    try {
      posthog.captureException(error, { screen });
    } catch {
      /* ignore */
    }
  });
}

/** Links this browser to the signed-in account, by id only. */
export function identify(userId: string): void {
  if (!userId) return;
  client.run((posthog) => {
    if (posthog.get_distinct_id() !== userId) posthog.identify(userId);
  });
}

/**
 * On sign-out: forget the account so the next person on this phone starts
 * anonymous. Sign-out leaves the page at once, so if analytics has not
 * loaded yet, clear what it stored instead of waiting for it.
 */
export function resetAnalytics(): void {
  if (client.ready) {
    client.run((posthog) => posthog.reset());
    return;
  }
  try {
    const prefix = `ph_${POSTHOG_TOKEN}`;
    for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key);
    document.cookie = `${prefix}_posthog=; Max-Age=0; path=/`;
  } catch {
    /* ignore */
  }
}
