"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMounted } from "@/components/progress/use-mounted";
import { historyName, type HistoryItem } from "@/lib/history";
import { earliestMonth, monthCount, monthGrid, shiftMonth } from "@/lib/month-calendar";
import { weekStreak } from "@/lib/progress";
import { MASK } from "@/lib/mask";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * History's month calendar (demo preview, 10 Dec): one month with a dot
 * under each training day. Tap a day to see its workouts below; arrows or
 * a swipe change month. Drawn after mount so dates follow the device.
 */
export function MonthCalendar({ workouts, demo = false }: { workouts: HistoryItem[]; demo?: boolean }) {
  const mounted = useMounted();
  if (!mounted) return <Skeleton className="mb-4 h-[22rem] rounded-2xl" />;
  return <Calendar workouts={workouts} demo={demo} now={new Date()} />;
}

function Calendar({ workouts, demo, now }: { workouts: HistoryItem[]; demo: boolean; now: Date }) {
  const [shown, setShown] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const grid = monthGrid(shown.year, shown.month, workouts, now);
  const days = grid.flat();
  const latestTrained = [...days].reverse().find((d) => d.inMonth && d.workouts.length > 0)?.key ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const selectedKey = picked && days.some((d) => d.key === picked && d.inMonth) ? picked : latestTrained;
  const selected = days.find((d) => d.key === selectedKey) ?? null;

  const first = earliestMonth(workouts, now);
  const atStart = shown.year === first.year && shown.month === first.month;
  const atEnd = shown.year === now.getFullYear() && shown.month === now.getMonth();
  const go = (by: number) => {
    if ((by < 0 && atStart) || (by > 0 && atEnd)) return;
    setShown(shiftMonth(shown.year, shown.month, by));
    setPicked(null);
  };
  const touch = useRef<number | null>(null);

  const monthName = new Intl.DateTimeFormat("en-GB", { month: "long" }).format(new Date(shown.year, shown.month, 1));
  const title = `${monthName} ${shown.year}`;
  const count = monthCount(shown.year, shown.month, workouts);
  const streak = weekStreak(workouts.map((w) => new Date(w.startedAt)), now);
  const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });

  return (
    <section aria-label="Training calendar" className="mb-4 rounded-2xl border bg-card p-4">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold" aria-live="polite">{title}</h2>
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground tabular-nums">{count}</span> {count === 1 ? "workout" : "workouts"}
            {atEnd && streak > 0 && <> · <span className="font-semibold text-foreground tabular-nums">{streak}</span>-week streak</>}
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Previous month" disabled={atStart} onClick={() => go(-1)}><ChevronLeft /></Button>
        <Button variant="ghost" size="icon" aria-label="Next month" disabled={atEnd} onClick={() => go(1)}><ChevronRight /></Button>
      </div>

      <div
        className="mt-3 touch-pan-y"
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        <div className="grid grid-cols-7 text-center text-[11px] text-muted-foreground" aria-hidden>
          {WEEKDAYS.map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7" role="grid" aria-label={title}>
          {days.map((day) => {
            const trained = day.workouts.length > 0;
            const isSelected = day.key === selectedKey;
            if (!day.inMonth) return <span key={day.key} aria-hidden className="flex h-11 items-start justify-center pt-1.5 text-sm text-muted-foreground/30 tabular-nums">{day.date.getDate()}</span>;
            return (
              <button
                key={day.key}
                type="button"
                disabled={!trained}
                onClick={() => setPicked(day.key)}
                aria-pressed={trained ? isSelected : undefined}
                aria-label={`${dayLabel.format(day.date)}${day.today ? ", today" : ""}${trained ? `, ${day.workouts.length} ${day.workouts.length === 1 ? "workout" : "workouts"}` : ", no workout"}`}
                className={cn(
                  "mx-auto flex h-11 w-11 flex-col items-center justify-start rounded-xl pt-1.5 text-sm tabular-nums transition-colors",
                  trained ? "font-semibold text-foreground active:bg-muted" : day.future ? "text-muted-foreground/50" : "text-muted-foreground",
                  isSelected && "bg-primary/15 text-primary",
                  day.today && "ring-1 ring-foreground/40",
                )}
              >
                {day.date.getDate()}
                <span className="mt-1 flex h-1.5 gap-0.5" aria-hidden>
                  {day.workouts.slice(0, 3).map((w) => (
                    <i key={w.id} className={cn("size-1.5 rounded-full", w.source === "app" ? "bg-primary" : "bg-muted-foreground")} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 border-t pt-3" aria-live="polite">
        {selected && selected.workouts.length > 0 ? (
          <ul className="space-y-1">
            {selected.workouts.map((w) => {
              const duration = Math.max(1, Math.round((Date.parse(w.endedAt) - Date.parse(w.startedAt)) / 60000));
              const detail = w.source === "app" ? `${duration} min${w.workingSets !== null ? ` · ${w.workingSets} working ${w.workingSets === 1 ? "set" : "sets"}` : ""}` : w.source === "baseline" ? "Starting weights" : "Imported workout";
              return (
                <li key={w.id}>
                  <Link href={demo ? "/demo?finished=1" : `/history/${w.id}`} className="-mx-2 flex min-h-11 items-center gap-2 rounded-xl px-2 py-1 active:bg-muted">
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-muted-foreground">{dayLabel.format(selected.date)}</span>
                      <span className={cn("block truncate font-medium", MASK)}>{historyName(w)}</span>
                      <span className="block text-xs text-muted-foreground">{detail}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No workouts this month yet.</p>
        )}
      </div>
    </section>
  );
}
