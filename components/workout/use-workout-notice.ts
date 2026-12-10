"use client";

import { useEffect, useRef } from "react";
import { clearWorkoutNotice, showWorkoutNotice } from "@/lib/push-client";
import { activeNotice } from "@/lib/workout-reminders";

/**
 * The "workout in progress" notification stays in the notification list
 * for the whole workout (Aman, 7 Dec). Posted once when the logger opens;
 * when the app goes to the background it is posted again only if it was
 * swiped away, so there is never a second copy or a repeat banner (Aman,
 * 10 Dec). Cleared when the workout ends, or by the tab bar's
 * ActiveWorkoutBar once no workout is open. Only where notifications are
 * allowed.
 */
export function useWorkoutNotice(input: { workoutId: string; name: string; startedAt: string; active: boolean }) {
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
    const post = () => void showWorkoutNotice(activeNotice(latest.current), { onlyIfMissing: true });
    post();
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && latest.current.active) post();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [active]);
}
