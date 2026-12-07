"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Dumbbell } from "lucide-react";
import { clearWorkoutNotice } from "@/lib/push-client";
import { elapsedLabel } from "@/lib/workout-reminders";

/**
 * "Workout in progress" above the tab bar on every tabbed screen while a
 * workout is open, so it is one tap back to the logger. Today already has a
 * Resume button, so it is hidden there.
 */
export function ActiveWorkoutBar({ workout }: { workout: { id: string; startedAt: string; name: string } | null }) {
  const pathname = usePathname();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    // No open workout: drop a leftover "in progress" notification.
    if (!workout) {
      void clearWorkoutNotice();
      return;
    }
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [workout]);

  if (!workout || pathname === "/") return null;
  return (
    <div className="shrink-0 px-3 pb-2">
      <Link
        href={`/workout/${workout.id}`}
        className="mx-auto flex min-h-12 max-w-lg items-center gap-3 rounded-2xl border border-primary/40 bg-card px-4 py-2 shadow-lg active:bg-muted"
        aria-label={`Back to ${workout.name}, in progress`}
      >
        <span className="relative flex size-2.5 shrink-0" aria-hidden>
          <span className="absolute inline-flex size-full rounded-full bg-primary opacity-60 motion-safe:animate-ping" />
          <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
        </span>
        <Dumbbell className="size-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{workout.name}</span>
          <span className="block text-xs text-muted-foreground">In progress{now != null ? ` · ${elapsedLabel(workout.startedAt, now)}` : ""}</span>
        </span>
        <span className="shrink-0 text-sm font-medium text-primary">Resume</span>
        <ChevronRight className="size-4 shrink-0 text-primary" aria-hidden />
      </Link>
    </div>
  );
}
