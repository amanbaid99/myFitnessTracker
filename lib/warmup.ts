/**
 * Ramp-up sets. Aman's rule (replaces the spec's per-exercise ramp): only the
 * first exercise of the day ramps up, 50% x 10 then 75% x 5, then the
 * working sets at 100%. Later exercises are already warm and start straight
 * at working weight.
 *
 * W = base weight of the first working set last session (add-on ignored).
 * - No previous weight, or bodyweight: one set, weight blank, reps = target
 * Weights land on the same ladder as the working weight: W minus whole
 * weight steps (2.5 kg unless Aman set another), so a 27 kg stack in 3.5
 * steps warms up at 13 and 20, not 14 and 21 (Aman, 10 Dec). Never below one
 * step (the lightest rung of at least one step) and never above the working weight. A
 * per-exercise template overrides the ramp; warmupEnabled=false hides it.
 */

export interface WarmupStep {
  pct: number;
  reps: number;
}

export interface WarmupSet {
  label: string; // W1, W2, ...
  weightKg: number | null;
  reps: number;
}

export const WARMUP_INCREMENT_KG = 2.5;
export const WARMUP_REST_SEC = 45;

export const DEFAULT_RAMP: WarmupStep[] = [
  { pct: 50, reps: 10 },
  { pct: 75, reps: 5 },
];

export function roundToIncrement(kg: number, step = WARMUP_INCREMENT_KG): number {
  // Rounded to the gram so steps like 1.25 do not pick up float noise.
  return Math.max(0, Math.round(Math.round(kg / step) * step * 100) / 100);
}

/**
 * `pct` of the working weight, moved to the nearest weight reachable from
 * the working weight in whole steps (the same machine stack or plates).
 * Never above the working weight, never 0: at least the lightest rung.
 */
export function warmupWeight(workingKg: number, pct: number, step = WARMUP_INCREMENT_KG): number {
  const cents = (kg: number) => Math.round(kg * 100);
  const w = cents(workingKg);
  const inc = cents(step);
  if (inc <= 0) return workingKg;
  const target = (w * pct) / 100;
  // Halfway ties go to the heavier rung (15 kg at 75% gives 12.5, not 10).
  const stepsDown = Math.max(0, Math.ceil((w - target) / inc - 0.5));
  // Never below one step, as before; below that, the working weight itself.
  const lightest = w <= inc ? w : w - Math.floor((w - inc) / inc) * inc;
  return Math.max(lightest, w - stepsDown * inc) / 100;
}

export function warmupSets(input: {
  lastWorkingWeightKg: number | null;
  targetReps: number;
  isFirstExercise: boolean;
  equipment: string;
  warmupEnabled?: boolean;
  template?: WarmupStep[] | null;
  weightStepKg?: number;
}): WarmupSet[] {
  if (input.warmupEnabled === false || !input.isFirstExercise) return [];

  const w = input.lastWorkingWeightKg;
  if (w === null || w <= 0 || input.equipment === "bodyweight") {
    return [{ label: "W1", weightKg: null, reps: input.targetReps }];
  }

  const steps = input.template && input.template.length > 0 ? input.template : DEFAULT_RAMP;
  const inc = input.weightStepKg && input.weightStepKg > 0 ? input.weightStepKg : WARMUP_INCREMENT_KG;

  return steps.map((s, i) => ({
    label: `W${i + 1}`,
    weightKg: warmupWeight(w, s.pct, inc),
    reps: s.reps,
  }));
}

/**
 * Warm-up set choices in Edit plan (Aman, 29 Dec): Off, 1, 2 or 3 sets.
 * 2 is the standard ramp (no template saved), 1 and 3 save a template.
 */
export const WARMUP_PRESETS: Record<1 | 3, WarmupStep[]> = {
  1: [{ pct: 60, reps: 8 }],
  3: [{ pct: 40, reps: 10 }, { pct: 65, reps: 6 }, { pct: 85, reps: 3 }],
};
export type WarmupChoice = 0 | 1 | 2 | 3;

/** How many warm-up sets an exercise is set to (a longer custom template counts as 3). Pure. */
export function warmupChoice(enabled: boolean, template: WarmupStep[] | null | undefined): WarmupChoice {
  if (!enabled) return 0;
  if (!template || template.length === 0) return 2;
  return Math.min(3, template.length) as WarmupChoice;
}

/** The saved fields for a choice. Pure. */
export function warmupFromChoice(choice: WarmupChoice): { warmupEnabled: boolean; warmupTemplate: WarmupStep[] | null } {
  if (choice === 0) return { warmupEnabled: false, warmupTemplate: null };
  if (choice === 2) return { warmupEnabled: true, warmupTemplate: null };
  return { warmupEnabled: true, warmupTemplate: WARMUP_PRESETS[choice] };
}
