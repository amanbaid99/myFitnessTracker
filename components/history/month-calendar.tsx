"use client";

import { useEffect, useRef, useState } from "react";
import { loadBodyweightOnly } from "@/app/(app)/history/actions";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMounted } from "@/components/progress/use-mounted";
import { historyName, type HistoryItem } from "@/lib/history";
import { earliestMonth, hoursText, monthCount, monthGrid, monthMinutes, shiftMonth } from "@/lib/month-calendar";
import { weekStreak } from "@/lib/progress";
import { MASK } from "@/lib/mask";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/**
 * History's month calendar (10 Dec): one month, each training day a filled
 * circle. Tap a day to see its workouts below; arrows or a swipe change
 * month. Drawn after mount so dates follow the device.
 */
export function MonthCalendar({ workouts, demo = false }: { workouts: HistoryItem[]; demo?: boolean }) {
  const mounted = useMounted();
  if (!mounted) return <Skeleton className="mb-4 h-[26rem] rounded-2xl" />;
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

  // Bodyweight-only workouts show as BW days (Aman, 25 Dec), read for the
  // month on screen so years of history never load every set.
  const [bw, setBw] = useState<Set<string>>(new Set());
  const checked = useRef(new Set<string>());
  const monthIds = days.filter((d) => d.inMonth).flatMap((d) => d.workouts).filter((w) => w.source === "app").map((w) => w.id).join();
  useEffect(() => {
    if (demo) return;
    const ids = monthIds.split(",").filter((id) => id && !checked.current.has(id));
    if (!ids.length) return;
    ids.forEach((id) => checked.current.add(id));
    loadBodyweightOnly(ids).then((found) => { if (found.length) setBw((prev) => new Set([...prev, ...found])); }, () => {});
  }, [monthIds, demo]);
  const isBw = (w: HistoryItem) => w.source === "app" && (w.bodyweightOnly === true || bw.has(w.id));
  const monthHasBw = days.some((d) => d.inMonth && d.workouts.length > 0 && d.workouts.every(isBw));

  const monthName = new Intl.DateTimeFormat("en-GB", { month: "long" }).format(new Date(shown.year, shown.month, 1));
  const title = `${monthName} ${shown.year}`;
  const count = monthCount(shown.year, shown.month, workouts);
  const minutes = monthMinutes(shown.year, shown.month, workouts);
  // Same rule as Today and Progress: starting weights and imports are not
  // workouts you trained in the app, so they never extend the streak.
  const streak = weekStreak(workouts.filter((w) => w.source === "app").map((w) => new Date(w.startedAt)), now);
  const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const longDay = new Intl.DateTimeFormat("en-GB", { weekday: "long" });

  return (
    <section aria-label="Training calendar" className="mb-4 overflow-hidden rounded-2xl border bg-card">
      <div className="flex items-center gap-1 px-2 pt-3">
        <Button variant="ghost" size="icon" aria-label="Previous month" disabled={atStart} onClick={() => go(-1)}><ChevronLeft /></Button>
        <h2 className="min-w-0 flex-1 text-center font-semibold" aria-live="polite">{title}</h2>
        <Button variant="ghost" size="icon" aria-label="Next month" disabled={atEnd} onClick={() => go(1)}><ChevronRight /></Button>
      </div>

      <dl className="mx-4 mt-2 grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl bg-muted/60 text-center">
        <Stat label="Workouts" value={String(count)} />
        <Stat label="Time" value={hoursText(minutes)} />
        {atEnd ? <Stat label="Streak" value={`${streak} wk`} /> : <Stat label="Per week" value={String(Math.round((count / (new Date(shown.year, shown.month + 1, 0).getDate() / 7)) * 10) / 10)} />}
      </dl>

      <div
        className="touch-pan-y px-3 pb-2 pt-3"
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        <div className="grid grid-cols-7 text-center text-[11px] font-medium text-muted-foreground" aria-hidden>
          {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7" role="grid" aria-label={title}>
          {days.map((day) => {
            const n = day.workouts.length;
            const trained = n > 0;
            const imported = trained && day.workouts.every((w) => w.source !== "app");
            const bodyweight = trained && day.workouts.every(isBw);
            const isSelected = day.key === selectedKey;
            if (!day.inMonth) return <span key={day.key} aria-hidden className="h-11" />;
            return (
              <button
                key={day.key}
                type="button"
                disabled={!trained}
                onClick={() => setPicked(day.key)}
                aria-pressed={trained ? isSelected : undefined}
                aria-label={`${dayLabel.format(day.date)}${day.today ? ", today" : ""}${trained ? `, ${bodyweight ? "bodyweight, " : ""}${n} ${n === 1 ? "workout" : "workouts"}` : ", no workout"}`}
                className="flex h-11 items-center justify-center"
              >
                <span
                  className={cn(
                    "relative flex size-9 items-center justify-center rounded-full text-sm tabular-nums transition-colors",
                    isSelected ? (bodyweight ? "bg-success font-semibold text-background" : "bg-primary font-semibold text-primary-foreground")
                      : imported ? "bg-secondary font-semibold text-foreground"
                      : bodyweight ? "bg-success/20 font-semibold text-success"
                      : trained ? "bg-primary/20 font-semibold text-primary"
                      : day.future ? "text-muted-foreground/40" : "text-muted-foreground",
                    day.today && !isSelected && "ring-2 ring-primary/70",
                  )}
                >
                  {day.date.getDate()}
                  {n > 1 && <span aria-hidden className="absolute -top-0.5 -right-0.5 flex size-[18px] items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-background">{n}</span>}
                </span>
              </button>
            );
          })}
        </div>
        {monthHasBw && <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><span aria-hidden className="size-2.5 rounded-full bg-success" />BW: bodyweight only</p>}
      </div>

      <div className="border-t bg-muted/30 px-4 py-3" aria-live="polite">
        {selected && selected.workouts.length > 0 ? (
          <ul className="space-y-2">
            {selected.workouts.map((w) => {
              const duration = Math.max(1, Math.round((Date.parse(w.endedAt) - Date.parse(w.startedAt)) / 60000));
              const detail = w.source === "app" ? `${duration} min${w.workingSets !== null ? ` · ${w.workingSets} working ${w.workingSets === 1 ? "set" : "sets"}` : ""}` : w.source === "baseline" ? "Starting weights" : "Imported workout";
              return (
                <li key={w.id}>
                  <Link href={demo ? "/demo?finished=1" : `/history/${w.id}`} className="-mx-1 flex min-h-14 items-center gap-3 rounded-xl px-1 active:bg-muted">
                    <span className={cn("flex size-11 shrink-0 flex-col items-center justify-center rounded-xl", isBw(w) ? "bg-success/15 text-success" : "bg-primary/10 text-primary")}>
                      <span className="text-base leading-none font-semibold tabular-nums">{selected.date.getDate()}</span>
                      <span className="mt-0.5 text-[11px] leading-none">{longDay.format(selected.date).slice(0, 3)}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate font-medium", MASK)}>{isBw(w) ? "BW" : historyName(w)}</span>
                      <span className="block text-xs text-muted-foreground">{detail}</span>
                      {w.recapReady && <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Sparkles className="size-3 text-primary" aria-hidden />Recap ready</span>}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-2 text-sm text-muted-foreground">No workouts in {monthName} yet.</p>
        )}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-2 py-2">
      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-base font-semibold text-foreground tabular-nums">{value}</dd>
    </div>
  );
}
