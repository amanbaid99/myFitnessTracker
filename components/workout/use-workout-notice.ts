"use client";

import { useEffect, useRef } from "react";
import { clearWorkoutNotice, showWorkoutNotice } from "@/lib/push-client";
import { activeNotice } from "@/lib/workout-reminders";

/**
 * The "workout in progress" notification stays in the notification list
 * for the whole workout (Aman, 7 Dec): shown when the logger opens and
 * refreshed (set count) each time the app goes to the background, so a
 * swiped-away one comes back. Cleared when the workout ends here, or by the
 * tab bar's ActiveWorkoutBar once no workout is open. Only on devices where
 * notifications are allowed.
 */
export function useWorkoutNotice(input: { workoutId: string; name: string; startedAt: string; setsLogged: number; active: boolean }) {
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });

  const { active } = input;
  useEffect(() => {
    if (!active) {
      void clearWorkoutNotice();
      return;
    }
    void showWorkoutNotice(activeNotice(latest.current));
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && latest.current.active) void showWorkoutNotice(activeNotice(latest.current));
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [active]);
}
