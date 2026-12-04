"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/** A number box in the logger's style: selects on focus, accepts a comma, empty means none. */
export function NumberBox({ label, value, onChange, integer = false, prefix, suffix, placeholder = "–", className }: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  integer?: boolean;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? "" : String(value));
  return (
    <label className={cn("relative flex h-11 shrink-0 items-center rounded-lg border bg-background", className)}>
      <span className="sr-only">{label}</span>
      {prefix && <span className="shrink-0 whitespace-nowrap pl-1.5 text-xs text-muted-foreground">{prefix}</span>}
      <input
        inputMode={integer ? "numeric" : "decimal"}
        value={shown}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const text = e.target.value.replace(",", ".");
          setDraft(text);
          if (text.trim() === "") onChange(null);
          else if (Number.isFinite(Number(text))) onChange(integer ? Math.round(Number(text)) : Number(text));
        }}
        onBlur={() => setDraft(null)}
        className="h-full w-full min-w-0 bg-transparent px-1.5 text-center text-base tabular-nums outline-none"
        placeholder={placeholder}
      />
      {suffix && <span className="pr-1.5 text-[11px] text-muted-foreground">{suffix}</span>}
    </label>
  );
}

/** Reps (step 1) or seconds (step 5) with − and + around a typed number, like the logger. */
export function Stepper({ label, unit, value, step, max, suffix, onChange }: {
  /** e.g. "Set 2". */
  label: string;
  /** "rep" or "second", for the button labels. */
  unit: string;
  value: number | null;
  step: number;
  max: number;
  suffix?: string;
  onChange: (v: number | null) => void;
}) {
  const go = (delta: number) => onChange(Math.min(max, Math.max(step, (value ?? 0) + delta)));
  const button = "flex h-11 w-11 shrink-0 items-center justify-center text-foreground active:bg-secondary disabled:opacity-40";
  const plural = step === 1 ? `One ${unit}` : `${step} ${unit}s`;
  return (
    <div className="flex h-11 shrink-0 items-center overflow-hidden rounded-lg border bg-background" role="group" aria-label={`${label} ${unit}s`}>
      <button type="button" className={button} onClick={() => go(-step)} disabled={value === null || value <= step} aria-label={`${plural} ${step === 1 ? "fewer" : "less"} on ${label.toLowerCase()}`}>
        <Minus className="size-4" />
      </button>
      <NumberBox label={`${label} ${unit}s`} value={value} onChange={onChange} integer suffix={suffix} className="h-full w-12 rounded-none border-0 bg-transparent" />
      <button type="button" className={button} onClick={() => go(step)} disabled={value !== null && value >= max} aria-label={`${plural} more on ${label.toLowerCase()}`}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}
