"use client";

import { useEffect, useRef } from "react";
import { clearWorkoutNotice, showWorkoutNotice } from "@/lib/push-client";
import { activeNotice } from "@/lib/workout-reminders";

/**
 * The "workout in progress" notification: shown while the logger is in the
 * background (screen locked, another app open), cleared when it comes back,
 * when the workout ends and when the logger closes. Only on devices where
 * notifications are allowed (Settings, Workout reminders).
 */
export function useWorkoutNotice(input: { workoutId: string; name: string; startedAt: string; setsLogged: number; active: boolean }) {
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });

  // A set synced or the workout ended while hidden: update or clear it.
  const { active, setsLogged } = input;
  useEffect(() => {
    if (!active) void clearWorkoutNotice();
    else if (document.visibilityState === "hidden") void showWorkoutNotice(activeNotice(latest.current));
  }, [active, setsLogged]);

  useEffect(() => {
    const onVisibility = () => {
      const now = latest.current;
      if (document.visibilityState === "hidden" && now.active) void showWorkoutNotice(activeNotice(now));
      else void clearWorkoutNotice();
    };
    document.addEventListener("visibilitychange", onVisibility);
    void clearWorkoutNotice();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void clearWorkoutNotice();
    };
  }, []);
}
