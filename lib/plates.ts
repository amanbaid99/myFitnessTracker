/**
 * Plate calculator: which plates go on each side of a barbell for a total
 * weight. Works in the display unit (kg or lb plates), since a gym's plates
 * are one or the other. Pure, so it is unit tested.
 */

import type { Units } from "./units";

/** Standard plates, heaviest first. */
export const PLATES: Record<Units, number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lb: [45, 35, 25, 10, 5, 2.5],
};

/** Common bars, the first is the default. */
export const BARS: Record<Units, number[]> = {
  kg: [20, 15, 10],
  lb: [45, 35, 25],
};

export interface PlateResult {
  /** Plates for one side, heaviest first, e.g. [20, 10, 2.5]. */
  perSide: number[];
  /** Weight that cannot be made with these plates, total for both sides. 0 when exact. */
  leftover: number;
  /** The total weight is lighter than the bar alone. */
  belowBar: boolean;
}

/**
 * Plates per side for a total weight on a bar, greedy from the heaviest
 * plate (exact for standard plate sets). 100 on a 20 bar is 40 a side:
 * 25 + 15. Weights work in hundredths to avoid float drift.
 */
export function platesPerSide(total: number, bar: number, units: Units): PlateResult {
  const cents = (n: number) => Math.round(n * 100);
  if (!(total > 0) || cents(total) < cents(bar)) return { perSide: [], leftover: 0, belowBar: true };
  let side = Math.floor((cents(total) - cents(bar)) / 2);
  const perSide: number[] = [];
  for (const plate of PLATES[units]) {
    const p = cents(plate);
    while (side >= p) {
      perSide.push(plate);
      side -= p;
    }
  }
  const leftover = (cents(total) - cents(bar) - 2 * perSide.reduce((s, p) => s + cents(p), 0)) / 100;
  return { perSide, leftover, belowBar: false };
}

/** "25 + 15", "20 + 20 + 2.5", or "Just the bar". */
export function platesText(perSide: number[]): string {
  if (perSide.length === 0) return "Just the bar";
  const groups: { plate: number; n: number }[] = [];
  for (const p of perSide) {
    const last = groups[groups.length - 1];
    if (last && last.plate === p) last.n++;
    else groups.push({ plate: p, n: 1 });
  }
  return groups.map((g) => (g.n > 1 ? `${g.n} × ${g.plate}` : String(g.plate))).join(" + ");
}
