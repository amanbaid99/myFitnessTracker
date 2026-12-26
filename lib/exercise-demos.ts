/**
 * "How to" demos: which drawing shows which exercise. The drawings and
 * steps are a subset of the RepDB free tier (repdb.co), used inside the app
 * with a visible credit; see public/exercises/LICENSE.md. Files live at
 * /exercises/<id>-start.webp and -peak.webp (or -main.webp for holds), the
 * steps in lib/exercise-demo-steps.json, loaded only when a demo opens.
 *
 * People name exercises freely, so a demo is found by the words in the name
 * plus the equipment. Both must agree: a wrong demo is worse than none.
 * For the same reason some RepDB drawings are left out on purpose, because
 * the picture does not match the lift: incline-bench-press (drawn with
 * dumbbells), smith-machine-incline-bench-press (looks like a shoulder
 * press), hanging-leg-raise (knees bent), sumo-squat (bar held low) and
 * db-pullover (the two positions barely differ).
 * Pure, so it is unit tested.
 */

import { LIBRARY_DEMO, libraryDemoFor } from "./exercise-library";

type Kit = "barbell" | "ez" | "dumbbell" | "cable" | "machine" | "smith" | "bodyweight" | "kettlebell";

/** id, the equipment it shows, and the names (without equipment words) it goes by. */
const DEMOS: [id: string, kits: Kit[], names: string[]][] = [
  // Chest
  ["bench-press", ["barbell"], ["bench press", "flat bench press", "chest press"]],
  ["db-bench-press", ["dumbbell"], ["bench press", "flat bench press", "chest press", "flat chest press", "flat press"]],
  ["smith-machine-bench-press", ["smith"], ["bench press", "flat bench press", "chest press"]],
  ["incline-db-press", ["dumbbell"], ["incline press", "incline bench press", "incline chest press"]],
  ["close-grip-bench-press", ["barbell"], ["close grip bench press"]],
  ["chest-press-machine", ["machine"], ["chest press", "seated chest press", "flat press", "flat chest press"]],
  ["machine-chest-fly", ["machine"], ["chest fly", "fly", "seated chest fly"]],
  ["pec-deck", ["machine"], ["pec deck", "pec deck fly", "pec fly"]],
  ["cable-fly", ["cable"], ["fly", "chest fly", "crossover", "chest crossover"]],
  ["db-fly", ["dumbbell"], ["fly", "chest fly", "flat fly", "flat chest fly"]],
  ["incline-dumbbell-fly", ["dumbbell"], ["incline fly", "incline chest fly"]],
  ["push-up", ["bodyweight"], ["push up"]],
  ["knee-push-ups", ["bodyweight"], ["knee push up", "kneeling push up"]],
  ["incline-push-ups", ["bodyweight"], ["incline push up"]],
  ["decline-push-up", ["bodyweight"], ["decline push up", "feet elevated push up"]],
  ["diamond-push-ups", ["bodyweight"], ["diamond push up"]],
  ["wide-grip-push-ups", ["bodyweight"], ["wide push up", "wide grip push up"]],
  ["pike-push-ups", ["bodyweight"], ["pike push up"]],
  ["dips", ["bodyweight"], ["dip", "chest dip", "tricep dip", "parallel bar dip"]],
  ["assisted-dips", ["machine", "bodyweight"], ["assisted dip", "assisted chest dip", "assisted tricep dip"]],
  ["bench-dips", ["bodyweight"], ["bench dip", "chair dip"]],
  // Back
  ["lat-pulldown", ["cable", "machine"], ["lat pulldown", "seated lat pulldown", "wide grip lat pulldown", "pulldown"]],
  ["v-bar-lat-pulldown", ["cable", "machine"], ["neutral grip lat pulldown", "v bar lat pulldown", "neutral grip pulldown"]],
  ["close-grip-lat-pulldown", ["cable", "machine"], ["close grip lat pulldown", "close grip pulldown"]],
  ["reverse-grip-lat-pulldown", ["cable", "machine"], ["reverse grip lat pulldown", "underhand lat pulldown"]],
  ["one-arm-lat-pulldown", ["cable"], ["single arm lat pulldown", "single arm pulldown"]],
  ["straight-arm-pulldown", ["cable"], ["straight arm pulldown", "straight arm lat pulldown"]],
  ["pull-up", ["bodyweight"], ["pull up"]],
  ["wide-grip-pull-ups", ["bodyweight"], ["wide grip pull up", "wide pull up"]],
  ["neutral-grip-pull-ups", ["bodyweight"], ["neutral grip pull up"]],
  ["assisted-pull-ups", ["machine", "bodyweight"], ["assisted pull up"]],
  ["chin-ups", ["bodyweight"], ["chin up"]],
  ["seated-cable-row", ["cable"], ["seated row", "row"]],
  ["chest-supported-machine-row", ["machine"], ["row", "seated row", "chest supported row", "iso lateral row"]],
  ["chest-supported-db-row", ["dumbbell"], ["chest supported row"]],
  ["bent-over-db-row", ["dumbbell"], ["bent over row"]],
  ["single-arm-db-row", ["dumbbell"], ["single arm row", "single arm bent over row", "row"]],
  ["barbell-row", ["barbell"], ["row", "bent over row"]],
  ["pendlay-row", ["barbell"], ["pendlay row"]],
  ["t-bar-row", ["barbell", "machine"], ["t bar row"]],
  ["face-pull", ["cable"], ["face pull", "rope face pull"]],
  ["inverted-row", ["bodyweight"], ["inverted row"]],
  ["shrug", ["barbell"], ["shrug"]],
  ["db-shrug", ["dumbbell"], ["shrug"]],
  ["smith-machine-shrug", ["smith"], ["shrug"]],
  ["back-extension", ["bodyweight"], ["back extension", "hyperextension"]],
  ["machine-back-extension", ["machine"], ["back extension"]],
  ["deadlift", ["barbell"], ["deadlift", "conventional deadlift"]],
  ["sumo-deadlift", ["barbell"], ["sumo deadlift"]],
  ["hex-bar-deadlift", ["barbell"], ["hex bar deadlift", "trap bar deadlift"]],
  ["dumbbell-deadlift", ["dumbbell"], ["deadlift"]],
  ["romanian-deadlift", ["barbell"], ["romanian deadlift"]],
  ["dumbbell-romanian-deadlift", ["dumbbell"], ["romanian deadlift"]],
  ["smith-machine-rdl", ["smith"], ["romanian deadlift"]],
  ["stiff-leg-deadlift", ["barbell"], ["stiff leg deadlift", "stiff legged deadlift", "straight leg deadlift"]],
  ["single-leg-romanian-deadlift", ["dumbbell"], ["single leg romanian deadlift", "single leg deadlift"]],
  ["good-morning", ["barbell"], ["good morning"]],
  // Shoulders
  ["ohp", ["barbell"], ["overhead press", "shoulder press", "military press", "standing overhead press"]],
  ["seated-barbell-overhead-press", ["barbell"], ["seated overhead press", "seated shoulder press"]],
  ["dumbbell-shoulder-press", ["dumbbell"], ["shoulder press", "overhead press", "overhead shoulder press"]],
  ["seated-db-press", ["dumbbell"], ["seated shoulder press", "seated overhead press"]],
  ["machine-shoulder-press", ["machine"], ["shoulder press", "overhead press", "seated shoulder press"]],
  ["smith-machine-shoulder-press", ["smith"], ["shoulder press", "overhead press"]],
  ["arnold-press", ["dumbbell"], ["arnold press"]],
  ["lateral-raise", ["dumbbell"], ["lateral raise", "side raise", "side lateral raise", "standing lateral raise"]],
  ["seated-dumbbell-lateral-raise", ["dumbbell"], ["seated lateral raise"]],
  ["cable-lateral-raise", ["cable"], ["lateral raise", "single arm lateral raise"]],
  ["plate-loaded-lateral-raise", ["machine"], ["lateral raise", "seated lateral raise"]],
  ["dumbbell-front-raise", ["dumbbell"], ["front raise"]],
  ["cable-front-raise", ["cable"], ["front raise"]],
  ["barbell-front-raise", ["barbell"], ["front raise"]],
  ["rear-delt-fly", ["dumbbell"], ["rear delt fly", "rear delt raise", "reverse fly"]],
  ["machine-reverse-fly", ["machine"], ["rear delt fly", "reverse fly", "reverse pec deck", "rear delt"]],
  ["cable-reverse-fly", ["cable"], ["rear delt fly", "reverse fly"]],
  ["upright-row", ["barbell"], ["upright row"]],
  ["dumbbell-upright-row", ["dumbbell"], ["upright row"]],
  ["cable-upright-row", ["cable"], ["upright row"]],
  // Arms
  ["bicep-curl", ["dumbbell"], ["bicep curl", "curl", "standing bicep curl"]],
  ["seated-dumbbell-curl", ["dumbbell"], ["seated curl", "seated bicep curl"]],
  ["barbell-curl", ["barbell"], ["curl", "bicep curl", "standing bicep curl"]],
  ["ez-bar-curl", ["ez"], ["curl", "bicep curl"]],
  ["cable-curl", ["cable"], ["curl", "bicep curl", "standing curl", "standing bicep curl"]],
  ["machine-bicep-curl", ["machine"], ["curl", "bicep curl"]],
  ["incline-db-curl", ["dumbbell"], ["incline curl", "incline bicep curl"]],
  ["hammer-curl", ["dumbbell"], ["hammer curl"]],
  ["cable-hammer-curl", ["cable"], ["hammer curl", "rope hammer curl"]],
  ["cross-body-hammer-curl", ["dumbbell"], ["cross body hammer curl"]],
  ["preacher-curl", ["barbell", "ez"], ["preacher curl"]],
  ["db-preacher-curl", ["dumbbell"], ["preacher curl"]],
  ["machine-preacher-curl", ["machine"], ["preacher curl"]],
  ["concentration-curl", ["dumbbell"], ["concentration curl"]],
  ["ez-bar-reverse-curl", ["ez"], ["reverse curl"]],
  ["reverse-curl", ["barbell"], ["reverse curl"]],
  ["tricep-pushdown", ["cable"], ["tricep pushdown", "pushdown", "straight bar tricep pushdown", "straight bar pushdown"]],
  ["v-bar-tricep-pushdown", ["cable"], ["v bar tricep pushdown", "v bar pushdown"]],
  ["cable-overhead-tricep-extension", ["cable"], ["overhead tricep extension", "rope overhead tricep extension"]],
  ["overhead-tricep-extension", ["dumbbell"], ["overhead tricep extension", "tricep extension"]],
  ["machine-triceps-extension", ["machine"], ["tricep extension"]],
  ["skull-crusher", ["barbell", "ez"], ["skull crusher", "skullcrusher", "lying tricep extension"]],
  ["db-skull-crusher", ["dumbbell"], ["skull crusher", "skullcrusher"]],
  ["tricep-kickback", ["dumbbell"], ["tricep kickback"]],
  ["cable-tricep-kickback", ["cable"], ["tricep kickback"]],
  // Legs
  ["squat", ["barbell"], ["squat", "back squat"]],
  ["front-squat", ["barbell"], ["front squat"]],
  ["dumbbell-front-squat", ["dumbbell"], ["front squat"]],
  ["db-squat", ["dumbbell"], ["squat"]],
  ["db-goblet-squat", ["dumbbell"], ["goblet squat"]],
  ["goblet-squat", ["kettlebell"], ["goblet squat"]],
  ["bodyweight-squat", ["bodyweight"], ["squat", "air squat"]],
  ["wall-sit", ["bodyweight"], ["wall sit", "wall sit seconds"]],
  ["smith-machine-squat", ["smith"], ["squat"]],
  ["hack-squat", ["machine"], ["hack squat"]],
  ["db-sumo-squat", ["dumbbell"], ["sumo squat", "wide squat", "plie squat"]],
  ["split-squat", ["bodyweight"], ["split squat"]],
  ["dumbbell-split-squat", ["dumbbell"], ["split squat"]],
  ["bulgarian-split-squat", ["dumbbell"], ["bulgarian split squat", "bulgarian squat"]],
  ["smith-machine-bulgarian-split", ["smith"], ["bulgarian split squat"]],
  ["lunge", ["bodyweight"], ["lunge", "forward lunge"]],
  ["db-lunge", ["dumbbell"], ["lunge", "forward lunge"]],
  ["barbell-lunge", ["barbell"], ["lunge", "forward lunge"]],
  ["walking-lunge", ["bodyweight", "dumbbell"], ["walking lunge"]],
  ["reverse-lunge", ["dumbbell", "bodyweight"], ["reverse lunge"]],
  ["smith-machine-reverse-lunge", ["smith"], ["reverse lunge"]],
  ["step-ups", ["bodyweight", "dumbbell"], ["step up"]],
  ["leg-press", ["machine"], ["leg press", "seated leg press"]],
  ["single-leg-press", ["machine"], ["single leg press", "single leg leg press"]],
  ["leg-extension", ["machine"], ["leg extension", "seated leg extension", "quad extension"]],
  ["single-leg-extension", ["machine"], ["single leg extension", "single leg leg extension"]],
  ["leg-curl", ["machine"], ["leg curl", "lying leg curl", "prone leg curl", "hamstring curl"]],
  ["seated-leg-curl", ["machine"], ["seated leg curl", "seated hamstring curl"]],
  ["hip-thrust", ["barbell"], ["hip thrust"]],
  ["smith-machine-hip-thrust", ["smith"], ["hip thrust"]],
  ["dumbbell-hip-thrust", ["dumbbell"], ["hip thrust"]],
  ["plate-loaded-glute-drive", ["machine"], ["hip thrust", "glute drive"]],
  ["glute-bridge", ["bodyweight", "dumbbell"], ["glute bridge"]],
  ["single-leg-glute-bridge", ["bodyweight"], ["single leg glute bridge"]],
  ["cable-kickback", ["cable"], ["glute kickback", "kickback"]],
  ["cable-pull-through", ["cable"], ["pull through"]],
  ["hip-abduction", ["machine"], ["hip abduction", "seated hip abduction", "hip abductor", "abductor"]],
  ["hip-adduction", ["machine"], ["hip adduction", "seated hip adduction", "seated adduction", "hip adductor", "adductor"]],
  ["seated-calf-raise", ["machine"], ["seated calf raise"]],
  ["standing-calf-raise", ["machine"], ["standing calf raise", "calf raise"]],
  ["dumbbell-calf-raise", ["dumbbell"], ["calf raise", "standing calf raise"]],
  ["bodyweight-calf-raise", ["bodyweight"], ["calf raise", "standing calf raise"]],
  ["smith-machine-calf-raise", ["smith"], ["calf raise", "standing calf raise"]],
  ["single-leg-calf-raise", ["bodyweight", "dumbbell"], ["single leg calf raise", "standing single leg calf raise"]],
  // Core
  ["plank", ["bodyweight"], ["plank", "front plank", "elbow plank"]],
  ["side-plank", ["bodyweight"], ["side plank"]],
  ["crunches", ["bodyweight"], ["crunch", "ab crunch"]],
  ["machine-seated-crunch", ["machine"], ["crunch", "ab crunch", "seated crunch"]],
  ["cable-crunch", ["cable"], ["crunch", "kneeling crunch", "ab crunch"]],
  ["decline-crunch", ["bodyweight", "machine"], ["decline crunch"]],
  ["reverse-crunches", ["bodyweight"], ["reverse crunch"]],
  ["bicycle-crunch", ["bodyweight"], ["bicycle crunch"]],
  ["sit-ups", ["bodyweight"], ["sit up"]],
  ["lying-leg-raise", ["bodyweight"], ["leg raise", "lying leg raise", "flat leg raise"]],
  ["hanging-knee-raise", ["bodyweight"], ["hanging knee raise"]],
  ["captains-chair-knee-raise", ["bodyweight", "machine"], ["captain chair knee raise", "knee raise"]],
  ["dead-bug", ["bodyweight"], ["dead bug"]],
  ["bird-dog", ["bodyweight"], ["bird dog"]],
  ["superman", ["bodyweight"], ["superman"]],
  ["russian-twist", ["bodyweight"], ["russian twist"]],
  ["ab-wheel-rollout", ["bodyweight"], ["ab wheel rollout", "ab wheel", "ab rollout"]],
  ["cable-pallof-press", ["cable", "machine"], ["pallof press", "pallof"]],
  ["kettlebell-swing", ["kettlebell"], ["swing"]],
];

/** Different spellings of the same words, applied in order to a lower-case name. */
const SPELLINGS: [RegExp, string][] = [
  [/\b(dumb?bells?|dbs?)\b/g, "dumbbell"],
  [/\bbb\b/g, "barbell"],
  [/\bkettle bell/g, "kettlebell"],
  [/\bez(?: curl)? bar\b/g, "ez"],
  [/\bsmith machine\b/g, "smith"],
  [/\bplate loaded\b/g, "machine"],
  [/\brdls?\b/g, "romanian deadlift"],
  [/\bohp\b/g, "overhead press"],
  [/\b(one|single|1) arm(ed)?\b/g, "singlearm"],
  [/\b(one|single|1) legg?(ed)?\b/g, "singleleg"],
  [/\bstiff legg?ed\b/g, "stiff leg"],
  [/\bpul+ ?ups?\b/g, "pullup"],
  [/\b(push|chin|sit|step) ups?\b/g, "$1up"],
  [/\bpull downs?\b/g, "pulldown"],
  [/\b(push|press) ?downs?\b/g, "pushdown"],
  [/\bdead bugs?\b/g, "deadbug"],
  [/\bpall off\b/g, "pallof"],
  [/\bpec dec\b/g, "pec deck"],
  [/\b(flyes?|flies|flys)\b/g, "fly"],
  [/\b(sitting)\b/g, "seated"],
  [/\bposterior\b/g, "rear"],
];
const KIT_WORDS: Record<string, Kit> = {
  barbell: "barbell", ez: "ez", dumbbell: "dumbbell", cable: "cable", machine: "machine", smith: "smith",
  bodyweight: "bodyweight", kettlebell: "kettlebell",
};
const FILLER = new Set(["the", "a", "with", "on", "and", "exercise", "timed"]);

/** The words that say what the movement is, sorted, and any equipment named. Pure. */
export function readName(name: string): { key: string; kit: Kit | null } {
  let s = name.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  for (const [from, to] of SPELLINGS) s = s.replace(from, to);
  let kit: Kit | null = null;
  const words = new Set<string>();
  for (const raw of s.split(" ")) {
    const word = raw.length > 3 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw;
    if (!word || FILLER.has(word)) continue;
    // "Smith" or "dumbbell" says more than a "machine" or "cable" beside it.
    if (KIT_WORDS[word]) kit = kit && word === "machine" ? kit : KIT_WORDS[word];
    else words.add(word);
  }
  return { key: [...words].sort().join(" "), kit };
}

const BY_KEY = new Map<string, { id: string; kits: Kit[] }[]>();
for (const [id, kits, names] of DEMOS) {
  for (const name of names) {
    const { key } = readName(name);
    BY_KEY.set(key, [...(BY_KEY.get(key) ?? []), { id, kits }]);
  }
}

/** What Repd's equipment field means here; null when it does not say. */
const EQUIPMENT_KIT: Record<string, Kit | null> = {
  barbell: "barbell", dumbbell: "dumbbell", cable: "cable", machine: "machine", plate: "machine", bodyweight: "bodyweight",
};

/**
 * The demo for an exercise, or null when none clearly fits. Equipment in
 * the name wins over the equipment field ("Smith Machine Squat" is saved as
 * a machine). When neither says, a demo is used only if just one matches.
 */
export function demoFor(name: string, equipment: string | null | undefined): string | null {
  return repdbDemoFor(name, equipment) ?? libraryDemoFor(name, equipment);
}

/** RepDB's drawing for an exercise, or null. Drawings come first; the big catalogue fills the gaps (Aman, 26 Dec). */
function repdbDemoFor(name: string, equipment: string | null | undefined): string | null {
  const read = readName(name);
  const found = BY_KEY.get(read.key);
  if (!found) return null;
  const kit = read.kit ?? EQUIPMENT_KIT[equipment ?? ""] ?? null;
  if (!kit) return found.length === 1 ? found[0].id : null;
  return found.find((d) => d.kits.includes(kit))?.id ?? null;
}

export interface DemoSteps {
  steps: string[];
  tips: string[];
  /** A hold or stretch: one picture instead of a start and a finish. */
  hold?: boolean;
}

export const DEMO_IDS: readonly string[] = DEMOS.map(([id]) => id);

/** The pictures for a demo: start and finish, or one for a hold. */
export function demoPictures(id: string, hold: boolean): string[] {
  if (id.startsWith(LIBRARY_DEMO)) {
    const slug = id.slice(LIBRARY_DEMO.length);
    return [`/exercises/fedb/${slug}-0.webp`, `/exercises/fedb/${slug}-1.webp`];
  }
  return hold ? [`/exercises/${id}-main.webp`] : [`/exercises/${id}-start.webp`, `/exercises/${id}-peak.webp`];
}
