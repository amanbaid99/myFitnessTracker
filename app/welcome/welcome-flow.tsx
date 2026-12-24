"use client";

import { prepareDraftExercises } from "@/lib/routine-edits";
import { BACK_CLASS } from "@/components/back-link";
import { friendlyError } from "@/lib/friendly-error";
import { track } from "@/lib/analytics";
import { useState } from "react";
import Link from "next/link";
import { MeasurementSystem } from "@/components/measurement-system";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Dumbbell, Home, PersonStanding, Sparkles, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DAY_CHOICES,
  defaultDays,
  EXPERIENCE,
  GENDERS,
  recommendPlan,
  type Experience,
  type Gender,
} from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/client";
import { PlanDraftEditor } from "@/components/plan/plan-draft-editor";
import { ThemePicker } from "@/components/theme-picker";
import type { Theme } from "@/lib/theme";
import type { Exercise } from "@/lib/data";
import { exerciseCatalog, isEdited } from "@/lib/plan-draft";
import { buildTemplate, SETUPS, type TemplateRoutine, type TrainingSetup } from "@/lib/templates";
import { cmToFtIn, fromKg, ftInToCm, toKg, type Units } from "@/lib/units";
import { MASK } from "@/lib/mask";
import { cn } from "@/lib/utils";

export interface WelcomeDetails {
  name: string;
  units: Units;
  gender: Gender | null;
  bodyWeightKg: number | null;
  heightCm: number | null;
  experience: Experience | null;
  setup: TrainingSetup | null;
}

const SETUP_ICON = { gym: Dumbbell, dumbbells: Home, bodyweight: PersonStanding } as const;

/** About you (all optional), then where you train, then a suggested plan. */
export function WelcomeFlow({
  userId,
  initial,
  detailsOnly,
  hasPlan,
  library,
  theme,
}: {
  userId: string;
  initial: WelcomeDetails;
  detailsOnly: boolean;
  hasPlan: boolean;
  library: Exercise[];
  /** The colours in use now, for the "Your colours" picker on first run. */
  theme: Theme;
}) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState(initial.name);
  const [units, setUnits] = useState<Units>(initial.units);
  const [gender, setGender] = useState<Gender | null>(initial.gender);
  const [weight, setWeight] = useState(initial.bodyWeightKg === null ? "" : String(fromKg(initial.bodyWeightKg, initial.units)));
  const [height, setHeight] = useState(initial.heightCm === null ? "" : String(initial.heightCm));
  // Height is stored in cm; feet and inches are only how it is typed.
  const heightUnit = units === "lb" ? "ftin" : "cm";
  const [heightEdited, setHeightEdited] = useState(false);
  const [weightEdited, setWeightEdited] = useState(false);
  const startFtIn = initial.heightCm === null ? null : cmToFtIn(initial.heightCm);
  const [feet, setFeet] = useState(startFtIn ? String(startFtIn.ft) : "");
  const [inches, setInches] = useState(startFtIn ? String(startFtIn.inches) : "");
  const [experience, setExperience] = useState<Experience | null>(initial.experience);
  const [setup, setSetup] = useState<TrainingSetup | null>(initial.setup);
  const [days, setDays] = useState<number>(defaultDays(initial.experience));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supabase = createClient();

  async function saveProfile(patch: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
    setBusy(false);
    if (error) {
      setError(
        /check constraint/.test(error.message)
          ? "One of those numbers looks off. Check your weight and height, or leave them empty."
          : error.message,
      );
      return false;
    }
    return true;
  }

  /** The height as typed, in cm, or null if empty or not a number. */
  function heightCm(): number | null {
    if (!heightEdited) return initial.heightCm;
    if (heightUnit === "cm") {
      const h = Number(height.replace(",", "."));
      return height.trim() && Number.isFinite(h) ? Math.round(h * 10) / 10 : null;
    }
    const ft = Number(feet || "0");
    const inch = Number((inches || "0").replace(",", "."));
    if (!feet.trim() && !inches.trim()) return null;
    return Number.isFinite(ft) && Number.isFinite(inch) ? ftInToCm(ft, inch) : null;
  }

  function switchSystem(next: Units) {
    if (next === units) return;
    const cm = heightCm();
    if (cm === null) {
      setHeight("");setFeet("");setInches("");
    } else if (next === "lb") {
      const { ft, inches: i } = cmToFtIn(cm);
      setFeet(String(ft));
      setInches(String(i));
    } else if (cm !== null) {
      setHeight(String(cm));
    }
    const w = Number(weight.replace(",", "."));
    if (weight.trim() && Number.isFinite(w)) setWeight(String(fromKg(weightEdited ? toKg(w, units) : initial.bodyWeightKg ?? toKg(w, units), next)));
    setUnits(next);
  }

  function detailsPatch() {
    const w = Number(weight.replace(",", "."));
    return {
      name: name.trim() || null,
      ...(!detailsOnly ? { units } : {}),
      gender,
      ...(weightEdited ? {body_weight_kg: weight.trim() && Number.isFinite(w) ? toKg(w, units) : null} : {}),
      ...(heightEdited ? {height_cm: heightCm()} : {}),
      experience,
    };
  }

  async function continueFromDetails() {
    if (!(await saveProfile(detailsPatch()))) return;
    if (detailsOnly) {
      router.push("/settings");
      router.refresh();
      return;
    }
    setDays(defaultDays(experience));
    setStep(2);
  }

  async function finish(path: string) {
    if (!(await saveProfile({ training_setup: setup, onboarded_at: new Date().toISOString() }))) return;
    router.push(path);
    router.refresh();
  }

  const rec = setup ? recommendPlan(experience, days, setup) : null;
  const routines = rec && setup ? buildTemplate(rec.template, rec.days, setup) : [];
  // The suggested plan as the user adjusts it, set when step 3 opens.
  const [draft, setDraft] = useState<TemplateRoutine[]>([]);
  const emptyDay = draft.find((r) => r.exercises.length === 0);

  async function createPlan() {
    if (!rec || !setup || emptyDay) return;
    setBusy(true);
    setError(null);
    const prepared = await prepareDraftExercises(supabase, draft);
    if (prepared.error) { setBusy(false); setError(friendlyError(prepared.error.message, "Could not save your details. Try again.")); return; }
    const { data: planId, error } = await supabase.rpc("create_plan", {
      p_name: rec.name,
      p_template: rec.template,
      p_days: draft.length,
      p_routines: draft.map((r) => ({ ...r, name: r.name.trim() || "Day" })),
      p_activate: true,
    });
    if (error) {
      setBusy(false);
      setError(friendlyError(error.message, "Could not save your details. Try again."));
      return;
    }
    // Changed before creating: it is the user's own version of the template.
    if (isEdited(draft, routines) && planId) await supabase.from("plans").update({ is_custom: true }).eq("id", planId);
    track("plan_created", { method: "onboarding", template: rec.template, days: draft.length, edited: isEdited(draft, routines) });
    await finish("/starting-weights?setup=1");
  }

  const back = (to: 1 | 2) => (
    <button
      type="button"
      onClick={() => setStep(to)}
      className={BACK_CLASS}
    >
      <ChevronLeft className="size-4" aria-hidden /> Back
    </button>
  );

  return (
    <div className={`py-6 ${MASK}`}>
      {detailsOnly && <Link href="/settings" className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm"><ArrowLeft className="size-4"/>Cancel and return to Settings</Link>}
      {step === 1 && (
        <>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {detailsOnly ? "Your details" : "Welcome · Step 1 of 3"}
          </p>
          <h1 className="mt-1 break-words text-2xl font-semibold tracking-tight">A bit about you</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Everything here is optional. It helps suggest a plan and starting point.
          </p>

          <div className="mt-6 space-y-6">
            <Field label="Name" htmlFor="w-name">
              <Input id="w-name" value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)} />
            </Field>

            <Chips
              label="Lifting experience"
              options={EXPERIENCE.map((e) => ({ key: e.key, label: e.label, hint: e.hint }))}
              value={experience}
              onChange={(v) => setExperience(v as Experience | null)}
            />

            <Chips
              label="Gender"
              options={GENDERS.map((g) => ({ key: g.key, label: g.label }))}
              value={gender}
              onChange={(v) => setGender(v as Gender | null)}
            />

            {detailsOnly ? <p className="flex min-h-11 flex-wrap items-center gap-x-1 text-sm text-muted-foreground">{units === "lb" ? "Imperial units" : "Metric units"} · <Link href="/settings" className="inline-flex min-h-11 items-center font-medium text-primary">Change in Settings</Link></p> : <MeasurementSystem value={units} onChange={switchSystem} />}

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3">
              <Field label={`Weight (${units})`} htmlFor="w-weight">
                <Input id="w-weight" inputMode="decimal" value={weight} onChange={(e) => {setWeightEdited(true);setWeight(e.target.value);}} placeholder={units === "kg" ? "e.g. 72" : "e.g. 160"} />
              </Field>
              {heightUnit === "cm" ? (
                <Field label="Height (cm)" htmlFor="w-height">
                  <Input id="w-height" inputMode="decimal" value={height} onChange={(e) => {setHeightEdited(true);setHeight(e.target.value);}} placeholder="e.g. 175" />
                </Field>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-sm font-medium">Height (ft, in)</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Input aria-label="Feet" inputMode="numeric" value={feet} onChange={(e) => {setHeightEdited(true);setFeet(e.target.value);}} placeholder="ft" />
                    <Input aria-label="Inches" inputMode="decimal" value={inches} onChange={(e) => {setHeightEdited(true);setInches(e.target.value);}} placeholder="in" />
                  </div>
                </div>
              )}
            </div>

            {!detailsOnly && <details className="border-t pt-3"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Optional: choose your colours</summary><p className="mb-3 text-xs text-muted-foreground">You can change these later in Settings.</p><ThemePicker initial={theme}/></details>}

          </div>

          {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
          <div className="mt-8 space-y-2">
            <Button size="lg" className="w-full" onClick={continueFromDetails} disabled={busy}>
              {detailsOnly ? "Save" : "Continue"}
            </Button>
            {!detailsOnly && (
              <Button variant="ghost" className="w-full text-muted-foreground" onClick={() => setStep(2)} disabled={busy}>
                Skip
              </Button>
            )}
          </div>
        </>
      )}

      {step === 2 && (
        <>
          {back(1)}
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Welcome · Step 2 of 3</p>
          <h1 className="mt-1 break-words text-2xl font-semibold tracking-tight">Where will you train?</h1>
          <p className="mt-1 text-sm text-muted-foreground">Exercises are picked for the equipment you have.</p>

          <div className="mt-6 space-y-3">
            {SETUPS.map((s) => {
              const Icon = SETUP_ICON[s.key];
              const on = setup === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSetup(s.key)}
                  aria-pressed={on}
                  className={cn(
                    "flex min-h-16 w-full items-center gap-3 rounded-2xl border bg-card px-4 py-3 text-left",
                    on && "border-primary bg-accent/40",
                  )}
                >
                  <Icon className={cn("size-6 shrink-0", on ? "text-primary" : "text-muted-foreground")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{s.name}</span>
                    <span className="block text-sm text-muted-foreground">{s.blurb}</span>
                  </span>
                  {on && <Check className="size-5 text-primary" aria-hidden />}
                </button>
              );
            })}
          </div>

          <div className="mt-6">
            <p className="text-sm font-medium">Days a week</p>
            <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,3rem),1fr))] gap-2">
              {DAY_CHOICES.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  aria-pressed={days === d}
                  className={cn(
                    "h-12 rounded-xl border text-lg font-semibold",
                    days === d ? "border-primary bg-primary text-primary-foreground" : "bg-card",
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <Button size="lg" className="mt-8 w-full" disabled={!setup} onClick={() => {
            setDraft(routines);
            setStep(3);
          }}>
            See my plan
          </Button>
        </>
      )}

      {step === 3 && rec && (
        <>
          {back(2)}
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Welcome · Step 3 of 3</p>
          <h1 className="mt-1 break-words text-2xl font-semibold tracking-tight">Your suggested plan</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {rec.name}. Change the order of the days or the exercises now, or later in Plans.
          </p>

          <div className="mt-5">
            <PlanDraftEditor days={draft} onChange={setDraft} catalog={exerciseCatalog(library, setup ?? "gym")} />
          </div>
          {emptyDay && (
            <p className="mt-3 text-sm text-destructive">Add an exercise to {emptyDay.name || "the empty day"}, or remove it.</p>
          )}

          {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
          <div className="mt-8 space-y-2">
            <Button size="lg" className="w-full" onClick={createPlan} disabled={busy || Boolean(emptyDay)}>
              {busy ? "Creating…" : "Create this plan"}
            </Button>
            <p className="pt-2 text-center text-sm text-muted-foreground">Not quite right?</p>
            <Button variant="ghost" className="w-full" onClick={() => finish(`/plans/new?setup=${setup}`)} disabled={busy}>
              Pick another plan
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => finish(`/plans/new?describe=1&setup=${setup}`)} disabled={busy}>
              <Sparkles /> Describe the plan you want
            </Button>
            {hasPlan && (
              <Button variant="ghost" className="w-full text-muted-foreground" onClick={() => finish("/")} disabled={busy}>
                Keep my current plan
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Single-choice chips; tapping the chosen one again clears it (unless allowNone is false). */
function Chips({
  label,
  options,
  value,
  onChange,
  allowNone = true,
}: {
  label: string;
  options: { key: string; label: string; hint?: string }[];
  value: string | null;
  onChange: (v: string | null) => void;
  allowNone?: boolean;
}) {
  return (
    <div>
      <p className="text-sm font-medium">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((o) => {
          const on = value === o.key;
          return (
            <button
              key={o.key}
              type="button"
              onClick={() => onChange(on && allowNone ? null : o.key)}
              aria-pressed={on}
              className={cn(
                "min-h-11 rounded-full border px-4 text-sm",
                on ? "border-primary bg-primary text-primary-foreground" : "bg-card",
              )}
            >
              {o.label}
              {o.hint && <span className={cn("ml-1 text-xs", on ? "opacity-80" : "text-muted-foreground")}>{o.hint}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
