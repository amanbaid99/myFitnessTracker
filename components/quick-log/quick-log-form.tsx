"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { track } from "@/lib/analytics";
import { EQUIPMENT } from "@/lib/muscles";
import { FEEL_LABEL, type Feel } from "@/lib/progression";
import { getPreviousSessions } from "@/lib/previous-sessions";
import { countsForWeeklyGoal, defaultTitle, MAX_SETS_PER_ENTRY, problem, quickSets, setsFromLastTime, startTime, suggestedMinutes, totalSets as countSets, withAddedSet, type QuickEntry, type QuickSetEntry, type When } from "@/lib/quick-log";
import { exerciseIdFor } from "@/lib/routine-edits";
import { createClient } from "@/lib/supabase/client";
import { defaultTracking } from "@/lib/tracking";
import type { Units } from "@/lib/units";
import { MASK } from "@/lib/mask";
import { cn } from "@/lib/utils";
import { ExercisePicker } from "./exercise-picker";
import { NumberBox, Stepper } from "./set-fields";

interface LibraryItem {
  id: string;
  name: string;
  equipment: string;
  tracking: "reps" | "time";
  loadMode?: "standard" | "assisted";
}

const FEELS: Feel[] = ["easy", "good", "hard", "max"];
/** The logger's feel colours: green for Easy through to red for Max. */
const FEEL_COLOR: Record<Feel, string> = { easy: "var(--success)", good: "var(--primary)", hard: "color-mix(in oklab, var(--primary), var(--destructive))", max: "var(--destructive)" };
let counter = 0;
const nextKey = () => `k${++counter}`;
const blankSet = (): QuickSetEntry => ({ key: nextKey(), amount: null, weight: null, feel: null });
const blank = (): QuickEntry => ({ key: nextKey(), exerciseId: null, name: "", equipment: "bodyweight", tracking: "reps", sets: [blankSet()] });
const localNow = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** What, when, how long and how it felt; saved as one finished workout. */
export function QuickLogForm({ units, library, recentIds = [] }: { units: Units; library: LibraryItem[]; recentIds?: string[] }) {
  const router = useRouter();
  const [entries, setEntries] = useState<QuickEntry[]>(() => [blank()]);
  // The entry whose exercise is being chosen in the picker sheet.
  const [picking, setPicking] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState<When>({ kind: "now" });
  const [minutes, setMinutes] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // One id per form, so a retried save never logs twice.
  const [id] = useState(() => crypto.randomUUID());
  const byName = useMemo(() => new Map(library.map((e) => [e.name.trim().toLowerCase(), e])), [library]);
  // Last time's sets per exercise, fetched once each.
  const lastTime = useRef(new Map<string, Promise<Awaited<ReturnType<typeof getPreviousSessions>>>>());
  const [filled, setFilled] = useState<ReadonlySet<string>>(new Set());

  const pickingEntry = entries.find((x) => x.key === picking);
  const length = minutes ?? suggestedMinutes(entries);
  const totalSets = countSets(entries);
  const update = (key: string, change: Partial<QuickEntry> | ((e: QuickEntry) => Partial<QuickEntry>)) => {
    setError(null);
    setEntries((list) => list.map((e) => (e.key === key ? { ...e, ...(typeof change === "function" ? change(e) : change) } : e)));
  };
  const updateSet = (entryKey: string, setKey: string, change: Partial<QuickSetEntry>) => {
    update(entryKey, (e) => ({ edited: true, sets: e.sets.map((s) => (s.key === setKey ? { ...s, ...change } : s)) }));
    setFilled((f) => (f.has(entryKey) ? new Set([...f].filter((k) => k !== entryKey)) : f));
  };

  /** Starts a picked exercise from its last session's sets, like the logger, unless sets were already typed. */
  async function fillFromLastTime(entryKey: string, match: LibraryItem) {
    let pending = lastTime.current.get(match.id);
    if (!pending) {
      pending = getPreviousSessions(createClient(), [match.id]).catch(() => new Map());
      lastTime.current.set(match.id, pending);
    }
    const rows = (await pending).get(match.id);
    if (!rows?.length) return;
    const sets = setsFromLastTime(rows, { tracking: match.tracking, assisted: match.loadMode === "assisted", units }, nextKey);
    let applied = false;
    setEntries((list) => list.map((e) => {
      if (e.key !== entryKey || e.exerciseId !== match.id || e.edited) return e;
      applied = true;
      return { ...e, sets };
    }));
    if (applied) setFilled((f) => new Set(f).add(entryKey));
  }

  function choose(e: QuickEntry, pick: { id: string } | { name: string }) {
    setPicking(null);
    const match = "id" in pick ? library.find((x) => x.id === pick.id) : byName.get(pick.name.trim().toLowerCase());
    const name = match?.name ?? ("name" in pick ? pick.name.trim() : "");
    if (!name) return;
    const changed = (match?.id ?? null) !== e.exerciseId;
    // A different exercise starts fresh unless its sets were typed by hand.
    const sets = changed && !e.edited ? { sets: [blankSet()] } : {};
    if (changed) setFilled((f) => new Set([...f].filter((k) => k !== e.key)));
    update(e.key, match
      ? { name, exerciseId: match.id, equipment: match.equipment, tracking: match.tracking, loadMode: match.loadMode ?? "standard", ...sets }
      : { name, exerciseId: null, loadMode: "standard", tracking: defaultTracking(name), equipment: e.exerciseId ? "bodyweight" : e.equipment, ...sets });
    if (match && changed) void fillFromLastTime(e.key, match);
  }

  async function save() {
    const now = new Date();
    const issue = problem(entries, when, length, now);
    if (issue) return setError(issue);
    setError(null);
    setSaving(true);
    const supabase = createClient();
    const ids = new Map<string, string>();
    for (const e of entries) {
      if (e.exerciseId) continue;
      const created = await exerciseIdFor(supabase, { exerciseId: null, name: e.name.trim(), equipment: e.equipment, tracking: e.tracking });
      if (created.error || !created.id) {
        setSaving(false);
        return setError(`Could not add ${e.name.trim()}. Check your connection and try again.`);
      }
      ids.set(e.key, created.id);
      // Later entries with the same new name reuse it.
      for (const other of entries) if (!other.exerciseId && other.name.trim().toLowerCase() === e.name.trim().toLowerCase()) ids.set(other.key, created.id);
    }
    const start = startTime(when, length, now)!;
    const { error: rpcError } = await supabase.rpc("log_quick_workout", {
      p_id: id,
      p_title: title.trim() || defaultTitle(entries),
      p_started_at: start.toISOString(),
      p_minutes: length,
      p_sets: quickSets(entries, ids, units),
    });
    if (rpcError) {
      setSaving(false);
      return setError(navigator.onLine ? "Could not save the workout. Try again." : "You're offline. Connect and tap Save again; it won't be saved twice.");
    }
    track("quick_log_saved", { exercises: entries.length, sets: totalSets, earlier: when.kind === "earlier", prefilled: filled.size > 0 });
    router.push(`/history/${id}`);
    router.refresh();
  }

  return (
    <form className="space-y-5" onSubmit={(ev) => { ev.preventDefault(); void save(); }}>
      {entries.map((e, i) => (
        <section key={e.key} aria-label={`Exercise ${i + 1}`} className="space-y-3 rounded-2xl border bg-card p-4">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1 text-sm font-medium">
              Exercise
              <button type="button" onClick={() => setPicking(e.key)} aria-label={e.name ? `Exercise: ${e.name}. Change` : "Choose an exercise"}
                className="mt-1 flex h-11 w-full items-center gap-2 rounded-xl border bg-background px-3 text-left text-base font-normal">
                <span className={cn("min-w-0 flex-1 truncate", !e.name && "text-muted-foreground", MASK)}>{e.name || "Choose an exercise"}</span>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </div>
            {entries.length > 1 && (
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${e.name || `exercise ${i + 1}`}`} onClick={() => setEntries(entries.filter((x) => x.key !== e.key))}><Trash2 /></Button>
            )}
          </div>
          {e.name.trim() && !e.exerciseId && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2">
              <p className="col-span-full text-xs text-muted-foreground">New exercise. It is added to your exercises when you save.</p>
              <label className="text-xs font-medium">Equipment
                <select value={e.equipment} onChange={(ev) => update(e.key, { equipment: ev.target.value })} className="mt-1 h-11 w-full rounded-xl border bg-card px-3 text-sm capitalize">
                  {EQUIPMENT.map((eq) => <option key={eq} value={eq}>{eq}</option>)}
                </select>
              </label>
              <label className="text-xs font-medium">Measured by
                <select value={e.tracking} onChange={(ev) => update(e.key, (x) => ({ tracking: ev.target.value as "reps" | "time", sets: x.sets.map((s) => ({ ...s, amount: null })) }))} className="mt-1 h-11 w-full rounded-xl border bg-card px-3 text-sm">
                  <option value="reps">Reps</option>
                  <option value="time">Time (holds)</option>
                </select>
              </label>
            </div>
          )}
          <SetRows entry={e} units={units} filled={filled.has(e.key)}
            onChange={(setKey, change) => updateSet(e.key, setKey, change)}
            onAdd={() => update(e.key, (x) => ({ edited: true, sets: withAddedSet(x.sets, nextKey()) }))}
            onRemove={(setKey) => update(e.key, (x) => ({ edited: true, sets: x.sets.filter((s) => s.key !== setKey) }))} />
        </section>
      ))}
      <Button type="button" variant="outline" className="w-full" onClick={() => { const next = blank(); setEntries([...entries, next]); setPicking(next.key); }}><Plus /> Add another exercise</Button>
      {pickingEntry && (
        <ExercisePicker library={library} recentIds={recentIds} added={entries.flatMap((x) => (x.exerciseId && x.key !== picking ? [x.exerciseId] : []))}
          onPick={(pick) => choose(pickingEntry, pick)} onClose={() => setPicking(null)} />
      )}

      <section className="space-y-3">
        <div role="radiogroup" aria-labelledby="quick-when">
          <p id="quick-when" className="text-sm font-medium">When</p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(["now", "earlier"] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={when.kind === k}
                onClick={() => setWhen(k === "now" ? { kind: "now" } : { kind: "earlier", local: when.kind === "earlier" ? when.local : localNow(new Date(Date.now() - 3 * 3600_000)) })}
                className={cn("min-h-11 rounded-xl border text-sm", when.kind === k ? "border-primary bg-accent font-medium text-accent-foreground" : "text-muted-foreground")}>
                {k === "now" ? "Just now" : "Earlier"}
              </button>
            ))}
          </div>
          {when.kind === "earlier" && (
            <label className="mt-2 block text-xs font-medium">Started at
              <Input type="datetime-local" value={when.local} max={localNow()} onChange={(ev) => setWhen({ kind: "earlier", local: ev.target.value })} className="mt-1" />
            </label>
          )}
        </div>
        <label className="block text-xs font-medium">Took about (minutes)
          <Input inputMode="numeric" value={length || ""} onChange={(ev) => { setError(null); setMinutes(Math.round(Number(ev.target.value) || 0)); }} className="mt-1 max-w-32 tabular-nums" />
        </label>
        <label className="block text-xs font-medium">Name <span className="font-normal text-muted-foreground">Optional</span>
          <Input value={title} maxLength={60} onChange={(ev) => setTitle(ev.target.value)} placeholder={defaultTitle(entries)} className={`mt-1 ${MASK}`} />
        </label>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {countsForWeeklyGoal(totalSets)
            ? "Counts towards your streak, records and weekly goal."
            : `Counts towards your streak and records. ${6 - totalSets} more ${6 - totalSets === 1 ? "set" : "sets"} and it counts towards your weekly goal too.`}
        </p>
      </section>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={saving}>{saving ? "Saving…" : "Save workout"}</Button>
    </form>
  );
}

/** One row per set, like the logger: its own weight, reps (or seconds) and feel. Add set copies the last. */
function SetRows({ entry: e, units, filled, onChange, onAdd, onRemove }: {
  entry: QuickEntry;
  units: Units;
  /** Started from last time's sets. */
  filled: boolean;
  onChange: (setKey: string, change: Partial<QuickSetEntry>) => void;
  onAdd: () => void;
  onRemove: (setKey: string) => void;
}) {
  const timed = e.tracking === "time";
  const assisted = e.loadMode === "assisted";
  const name = e.name.trim() || "this exercise";
  return (
    <div>
      {filled && <p className="mb-1 text-xs text-muted-foreground">Filled in from last time. Change anything that was different.</p>}
      <div className="flex items-center gap-1 px-1 text-[11px] font-medium text-muted-foreground" aria-hidden>
        <span className="w-8 text-center">Set</span>
        <span className="flex-1 text-center">{assisted ? "Assistance" : "Weight"}</span>
        <span className="w-[8.5rem] text-center">{timed ? "Seconds" : "Reps"}</span>
        <span className="w-11" />
      </div>
      <ol className="divide-y">
        {e.sets.map((s, i) => {
          const label = `Set ${i + 1}`;
          return (
            <li key={s.key} className="py-1.5" aria-label={`Set ${i + 1}`}>
              <div className="flex items-center gap-1">
                <span className="flex h-11 w-8 shrink-0 items-center justify-center text-sm font-medium tabular-nums">{i + 1}</span>
                <NumberBox label={`Set ${i + 1} ${assisted ? "assistance" : "weight"}`} value={s.weight} onChange={(weight) => onChange(s.key, { weight })}
                  prefix={assisted ? "Help" : undefined} suffix={units} placeholder={assisted ? "0" : "–"} className="min-w-0 flex-1" />
                <Stepper label={label} unit={timed ? "second" : "rep"} value={s.amount} step={timed ? 5 : 1} max={timed ? 3600 : 500} suffix={timed ? "s" : undefined} onChange={(amount) => onChange(s.key, { amount })} />
                {e.sets.length > 1
                  ? <button type="button" onClick={() => onRemove(s.key)} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground active:bg-muted" aria-label={`Remove set ${i + 1} of ${name}`}><X className="size-4" /></button>
                  : <span className="w-11 shrink-0" />}
              </div>
              <div role="radiogroup" aria-label={`How did set ${i + 1} feel? Optional`} className="mt-1 grid grid-cols-4 gap-1 pl-9 pr-12">
                {FEELS.map((f) => {
                  const on = s.feel === f;
                  return (
                    <button key={f} type="button" role="radio" aria-checked={on} onClick={() => onChange(s.key, { feel: on ? null : f })}
                      className={cn("min-h-11 min-w-0 rounded-lg border text-xs font-medium", !on && "text-muted-foreground")}
                      style={on ? { background: FEEL_COLOR[f], borderColor: FEEL_COLOR[f], color: "var(--background)" } : { borderColor: `color-mix(in srgb, ${FEEL_COLOR[f]} 40%, transparent)` }}>
                      {FEEL_LABEL[f]}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
      {e.sets.length < MAX_SETS_PER_ENTRY && (
        <Button type="button" variant="ghost" className="mt-1 w-full" onClick={onAdd}><Plus /> Add set</Button>
      )}
      {assisted && <p className="mt-1 text-xs text-muted-foreground">Assistance 0 means bodyweight.</p>}
    </div>
  );
}
