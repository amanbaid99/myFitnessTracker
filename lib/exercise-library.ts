import LIBRARY from "./exercise-library.json";
import { readName } from "./exercise-demos";

/**
 * Repd's big exercise catalogue (Aman, 26 Dec): about 670 gym strength
 * exercises from free-exercise-db (github.com/yuhonas/free-exercise-db),
 * public domain, built by scripts/import-exercise-library.mjs. Each has two
 * photos (public/exercises/fedb) and steps (exercise-library-steps.json,
 * loaded only when a How to opens). Searches use it; the "similar
 * exercises" lists do not, so familiar lifts stay first there.
 */
export interface LibraryExercise {
  id: string;
  name: string;
  equipment: string;
  muscles: string[];
  pictures: number;
}

export const LIBRARY_EXERCISES = LIBRARY as LibraryExercise[];

/** Demo ids from this catalogue carry a prefix, so they never clash with RepDB's. */
export const LIBRARY_DEMO = "fedb:";

/** Common names the catalogue words differently, checked by hand against its photos. */
const ALIASES: Record<string, string> = {
  "incline barbell bench press": "barbell-incline-bench-press-medium-grip",
  "incline machine press": "leverage-incline-chest-press",
  "low-to-high cable fly": "low-cable-crossover",
  "triceps rope pushdown": "triceps-pushdown-rope-attachment",
  "tricep rope pushdown": "triceps-pushdown-rope-attachment",
  "rope pushdown": "triceps-pushdown-rope-attachment",
  "triceps bar pushdown": "triceps-pushdown",
  "triceps pushdown": "triceps-pushdown",
  "wrist curl": "palms-up-dumbbell-wrist-curl-over-a-bench",
  "leg press calf raise": "calf-press-on-the-leg-press-machine",
  "farmer's carry": "farmers-walk",
  "farmers carry": "farmers-walk",
  "nordic curl": "natural-glute-ham-raise",
  "band lateral walk": "monster-walk",
};

// Built on first use: exercise-demos imports this file, so reading names at
// load time would run before its word lists exist.
let byKey: Map<string, LibraryExercise[]> | null = null;
function index() {
  if (byKey) return byKey;
  byKey = new Map();
  for (const e of LIBRARY_EXERCISES) {
    const { key } = readName(e.name);
    byKey.set(key, [...(byKey.get(key) ?? []), e]);
  }
  return byKey;
}

/**
 * The catalogue's How to for an exercise name, as a demo id, or null. The
 * movement words must match and so must any equipment word in the name
 * ("Squat" is not "Smith Machine Squat"). When several still fit, the saved
 * equipment decides; otherwise nothing, since a wrong guide is worse than
 * none. A kettlebell and a dumbbell goblet squat are the same movement, so
 * a lone match is used whatever its equipment field. Pure.
 */
export function libraryDemoFor(name: string, equipment: string | null | undefined): string | null {
  const alias = ALIASES[name.trim().toLowerCase()];
  if (alias) return `${LIBRARY_DEMO}${alias}`;
  const read = readName(name);
  if (!read.key) return null;
  const found = (index().get(read.key) ?? []).filter((e) => readName(e.name).kit === read.kit);
  const pick = found.length === 1 ? found[0] : found.length > 1 && equipment ? (found.filter((e) => e.equipment === equipment).length === 1 ? found.find((e) => e.equipment === equipment)! : null) : null;
  return pick ? `${LIBRARY_DEMO}${pick.id}` : null;
}
