"use client";

import { useEffect, useRef } from "react";
import { clearRestNotices, syncRestAlert } from "@/lib/push-client";
import { REST_ALERT_HANDOVER_MS, restAlertTarget } from "@/lib/workout-reminders";

/**
 * Keeps the server's rest alert in step with the logger's rest timer
 * (Aman, 10 Dec): saved when rest starts or changes, removed when it is
 * skipped, paused or over. While the logger is on screen it beeps itself, so
 * the alert is withdrawn just before the end; when the app goes to the
 * background it is saved again, and the push sounds with the phone locked.
 * Leaving the logger for another tab keeps it.
 */
export function useRestAlert(input: { workoutId: string; rest: { endsAt: number; pausedLeft?: number } | null; active: boolean }) {
  const latest = useRef(input);
  const sent = useRef<number | null>(null);
  useEffect(() => {
    latest.current = input;
  });

  const { rest, active } = input;
  useEffect(() => {
    const sync = () => {
      const { workoutId, rest: r, active: on } = latest.current;
      const target = on ? restAlertTarget(r, Date.now(), document.visibilityState === "visible") : null;
      if (target === sent.current) return;
      sent.current = target;
      syncRestAlert(workoutId, target);
    };
    sync();
    let handover: ReturnType<typeof setTimeout> | undefined;
    if (active && rest && rest.pausedLeft == null) {
      const wait = rest.endsAt - REST_ALERT_HANDOVER_MS - Date.now();
      if (wait > 0) handover = setTimeout(sync, wait + 50);
    }
    const onVisibility = () => {
      sync();
      if (document.visibilityState === "visible") void clearRestNotices();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(handover);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [rest, active]);
}
