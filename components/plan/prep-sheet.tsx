"use client";

import { track } from "@/lib/analytics";
import { SheetFrame } from "@/components/ui/sheet-frame";
import { useState } from "react";
import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from "@supabase/supabase-js";
import { Loader2, Plus, RotateCcw, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WarmupExercise } from "@/lib/general-warmup";
import { dayPrep, MAX_PREP_LINES, prepText, prepToSave } from "@/lib/routine-prep";
import { createClient } from "@/lib/supabase/client";
import { prepSuggestions } from "@/lib/prep-moves";

async function whyNot(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body = (await error.context.json().catch(() => ({}))) as { error?: string };
    if (body.error === "limit") return "You have used today's AI requests (shared with Coach). Try again tomorrow, or write your own.";
    if (body.error === "busy") return "The AI is busy right now. Try again in a minute.";
    if (body.error === "too short") return "Add an exercise to this day first.";
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) return "You're offline. Writing with AI needs a connection.";
  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) {
    return "The AI took too long this time. Try again in a minute.";
  }
  return "Something went wrong. Try again in a minute.";
}

/**
 * Bottom sheet for a day's warm-up and cool-down: a list of steps, each
 * picked from common moves or typed (saved as lines of text). Starts from the day's own lines or the automatic ones;
 * "Write with AI" drafts both for this day's exercises to check and save.
 * Saving the automatic text unchanged, or clearing it, keeps it automatic.
 */
export function PrepSheet({
  dayName,
  exercises,
  warmup,
  cooldown,
  onSave,
  onClose,
  note,
}: {
  dayName: string;
  /** Where a save goes, when that is not obvious (during a workout). */
  note?: string;
  exercises: WarmupExercise[];
  warmup: string[] | null;
  cooldown: string[] | null;
  onSave: (warmup: string[] | null, cooldown: string[] | null) => Promise<string | null>;
  onClose: () => void;
}) {
  const automatic = dayPrep(exercises, null, null);
  const current = dayPrep(exercises, warmup, cooldown);
  const [warmText, setWarmText] = useState(prepText(current.warmup));
  const [coolText, setCoolText] = useState(prepText(current.cooldown));
  const [writing, setWriting] = useState(false);
  const [byAi, setByAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const warmSave = prepToSave(warmText, automatic.warmup);
  const coolSave = prepToSave(coolText, automatic.cooldown);

  async function writeWithAi() {
    setWriting(true);
    setError(null);
    const { data, error } = await createClient().functions.invoke<{ prep: { warmup: string[]; cooldown: string[] } }>("draft-plan", {
      body: {
        mode: "prep",
        day: { name: dayName, exercises: exercises.map((e) => ({ name: e.name, muscles: e.muscleGroups })) },
      },
    });
    setWriting(false);
    if (data?.prep && !error) {
      setWarmText(data.prep.warmup.join("\n"));
      setCoolText(data.prep.cooldown.join("\n"));
      setByAi(true);
      track("warmup_written_with_ai", { exercises: exercises.length });
      return;
    }
    setError(await whyNot(error));
  }

  function resetToAutomatic() {
    setWarmText(prepText(automatic.warmup));
    setCoolText(prepText(automatic.cooldown));
    setByAi(false);
    setError(null);
  }

  async function save() {
    setBusy(true);
    setError(null);
    const err = await onSave(warmSave, coolSave);
    setBusy(false);
    if (err) setError(err);
    else onClose();
  }

  const isAutomatic = warmSave === null && coolSave === null;

  return (
    <SheetFrame onClose={onClose} labelledBy="prep-title" className="flex max-h-[90dvh] flex-col">
        <div className="flex items-center justify-between gap-2 px-5 pt-5">
          <div className="min-w-0">
            <h2 id="prep-title" className="text-xl font-semibold">
              Warm-up & cool-down
            </h2>
            <p className="truncate text-sm text-muted-foreground">{dayName}</p>
            {note && <p className="text-xs text-muted-foreground">{note}</p>}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <p className="text-sm text-muted-foreground">
            {isAutomatic
              ? "Automatic: built from this day's exercises, and it updates when you change them. Change a step to make it your own."
              : byAi
                ? "Written by AI for this day. Check it, change anything, then save."
                : "Your own. It stays as you wrote it, even if you change the exercises."}
          </p>

          <PrepField id="prep-warmup" label="Warm-up" kind="warmup" value={warmText} onChange={setWarmText} />
          <PrepField id="prep-cooldown" label="Cool-down" kind="cooldown" value={coolText} onChange={setCoolText} />

          <div className="space-y-2">
            <Button variant="secondary" size="lg" className="w-full" onClick={writeWithAi} disabled={writing || busy || exercises.length === 0}>
              {writing ? (
                <>
                  <Loader2 className="animate-spin" /> Writing… usually 10 to 30 seconds
                </>
              ) : (
                <>
                  <Sparkles /> Write with AI
                </>
              )}
            </Button>
            <p className="text-xs text-muted-foreground">
              Sends this day&apos;s exercise names to an AI model and uses one of your 20 daily AI requests. General fitness
              information, not medical advice.
            </p>
            {!isAutomatic && (
              <Button variant="ghost" className="w-full text-muted-foreground" onClick={resetToAutomatic} disabled={writing || busy}>
                <RotateCcw /> Back to automatic
              </Button>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <div className="border-t px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
          <Button size="lg" className="w-full" onClick={save} disabled={busy || writing}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      </SheetFrame>
  );
}

/**
 * One list of steps (Aman, 26 Dec: choose instead of an open text box).
 * Each step is a row you can edit or remove; "Add a step" suggests common
 * moves as you type and still takes your own words. Saved as lines, the
 * same as before.
 */
function PrepField({ id, label, kind, value, onChange }: { id: string; label: string; kind: "warmup" | "cooldown"; value: string; onChange: (v: string) => void }) {
  // Blank rows stay while being edited; saving drops them (prepToSave).
  const lines = value === "" ? [] : value.split(/\r?\n/);
  const filled = lines.filter((l) => l.trim()).length;
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const full = filled >= MAX_PREP_LINES;
  const set = (next: string[]) => onChange(next.join("\n"));
  const add = (text: string) => {
    const t = text.trim();
    if (!t || full) return;
    set([...lines.filter((l) => l.trim()), t]);
    setQuery("");
  };
  const typed = query.trim();
  const suggestions = adding && !full ? prepSuggestions(kind, query, lines, typed ? 5 : 4) : [];
  return (
    <section aria-labelledby={`${id}-label`}>
      <div className="flex items-baseline justify-between">
        <h3 id={`${id}-label`} className="text-sm font-medium">{label}</h3>
        <span className="text-xs text-muted-foreground">{filled} of {MAX_PREP_LINES}</span>
      </div>
      <ul className="mt-1.5 divide-y overflow-hidden rounded-xl bg-muted/40">
        {lines.map((line, i) => (
          <li key={i} className="flex items-center gap-1 pl-3">
            <input
              aria-label={`${label} step ${i + 1}`}
              value={line}
              onChange={(e) => set(lines.map((l, k) => (k === i ? e.target.value : l)))}
              className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
            />
            <Button variant="ghost" size="icon" aria-label={`Remove ${line}`} onClick={() => set(lines.filter((_, k) => k !== i))}>
              <X className="text-muted-foreground" />
            </Button>
          </li>
        ))}
        {lines.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">No steps yet.</li>}
      </ul>
      {!full && (
        <div className="mt-2">
          <input
            id={id}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setAdding(true)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(typed); } }}
            placeholder="Add a step, e.g. leg swings"
            aria-label={`Add a ${label.toLowerCase()} step`}
            className="min-h-11 w-full rounded-xl border bg-card px-3 text-base"
          />
          {(suggestions.length > 0 || typed) && (
            <ul className="mt-1.5 space-y-1">
              {suggestions.map((s) => (
                <li key={s}>
                  <button type="button" onClick={() => add(s)} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm active:bg-muted">
                    <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden />{s}
                  </button>
                </li>
              ))}
              {typed && !suggestions.some((s) => s.toLowerCase() === typed.toLowerCase()) && (
                <li>
                  <button type="button" onClick={() => add(typed)} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm active:bg-muted">
                    <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden />Add &ldquo;{typed}&rdquo;
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
