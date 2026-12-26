#!/usr/bin/env node
// Builds Repd's big exercise catalogue from free-exercise-db
// (https://github.com/yuhonas/free-exercise-db, public domain, "Unlicense").
// Keeps gym strength work (strength, powerlifting, Olympic lifts, strongman),
// maps equipment and muscles to Repd's, tidies the steps and shrinks the two
// photos of each exercise to small webp files.
//
//   node scripts/import-exercise-library.mjs
//
// Writes lib/exercise-library.json (name, equipment, muscles: imported by the
// pickers), lib/exercise-library-steps.json (steps: loaded only when a How to
// opens) and public/exercises/fedb/<id>-0.webp and -1.webp. Re-running
// replaces them. Also writes the warm-up and cool-down moves
// (lib/warmup-moves.json) from the stretching, cardio and plyometrics sets.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

// sharp comes with Next.js (its image optimiser), so borrow it from there.
const fromNext = createRequire(createRequire(import.meta.url).resolve("next/package.json"));
const sharp = fromNext("sharp");

const RAW = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const KEEP = new Set(["strength", "powerlifting", "olympic weightlifting", "strongman"]);
const MOVES = new Set(["stretching", "cardio", "plyometrics"]);

const EQUIPMENT = {
  "body only": "bodyweight", barbell: "barbell", "e-z curl bar": "barbell", dumbbell: "dumbbell", cable: "cable",
  machine: "machine", kettlebells: "other", bands: "band", "medicine ball": "other", "exercise ball": "other", other: "other",
};

/** free-exercise-db muscle to Repd's MUSCLE_GROUPS; shoulders depend on the name. */
function muscle(m, name) {
  const n = name.toLowerCase();
  switch (m) {
    case "abdominals": return "core";
    case "quadriceps": return "quads";
    case "middle back": return "upper back";
    case "neck": return "traps";
    case "lower back": return null;
    case "forearms": return null;
    case "shoulders":
      if (/lateral|side|upright/.test(n)) return "side delts";
      if (/rear|reverse fly|reverse flye|face pull|bent.over.*(raise|fly)/.test(n)) return "rear delts";
      return "front delts";
    default:
      return ["chest", "lats", "traps", "biceps", "triceps", "hamstrings", "glutes", "abductors", "adductors", "calves"].includes(m) ? m : null;
  }
}

function muscles(x) {
  const out = [];
  for (const m of [...x.primaryMuscles, ...x.secondaryMuscles]) {
    const g = muscle(m, x.name);
    if (g && !out.includes(g)) out.push(g);
  }
  if (!out.length) out.push(x.primaryMuscles.includes("forearms") ? "biceps" : "core");
  return out.slice(0, 4);
}

/** Plain steps: no dashes used as em dashes, no boilerplate last line. */
function steps(list) {
  return list
    .map((s) => s.replace(/\s*[\u2013\u2014]\s*/g, ", ").replace(/\s+-\s+/g, ", ").replace(/\s+/g, " ").trim())
    .filter((s) => s && !/^repeat (for|the movement|until)|recommended (amount|number) of rep/i.test(s))
    .slice(0, 7);
}

/** Title Case for the name, keeping short joining words small. */
function title(name) {
  const small = new Set(["a", "an", "and", "the", "to", "on", "of", "with", "in", "or", "for"]);
  return name.trim().replace(/\s+-\s+/g, " ").replace(/\s+/g, " ").split(" ").map((w, i) => (i > 0 && small.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
}

const slug = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function picture(src, file) {
  const res = await fetch(`${RAW}/exercises/${src}`);
  if (!res.ok) throw new Error(`${src}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await sharp(buf).resize({ width: 480, withoutEnlargement: true }).webp({ quality: 60 }).toFile(file);
}

async function inBatches(items, size, fn) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

const all = await (await fetch(`${RAW}/dist/exercises.json`)).json();
const seen = new Set();
const library = [];
const stepsById = {};
const moves = [];
for (const x of all) {
  const name = title(x.name);
  const key = name.toLowerCase();
  if (seen.has(key) || !x.images?.length) continue;
  if (MOVES.has(x.category)) {
    seen.add(key);
    moves.push({ name, kind: x.category === "stretching" ? "stretch" : "move", muscles: muscles(x) });
    continue;
  }
  if (!KEEP.has(x.category) || !EQUIPMENT[x.equipment ?? "body only"]) continue;
  const s = steps(x.instructions ?? []);
  if (!s.length) continue;
  seen.add(key);
  const id = slug(x.id);
  library.push({ id, name, equipment: EQUIPMENT[x.equipment ?? "body only"], muscles: muscles(x), images: x.images.slice(0, 2) });
  stepsById[id] = s;
}
library.sort((a, b) => a.name.localeCompare(b.name));
moves.sort((a, b) => a.name.localeCompare(b.name));

const dir = path.join(ROOT, "public/exercises/fedb");
await mkdir(dir, { recursive: true });
await inBatches(library, 12, async (e) => {
  await Promise.all(e.images.map((src, i) => picture(src, path.join(dir, `${e.id}-${i}.webp`))));
});

await writeFile(path.join(ROOT, "lib/exercise-library.json"), JSON.stringify(library.map(({ images, ...e }) => ({ ...e, pictures: images.length }))) + "\n");
await writeFile(path.join(ROOT, "lib/exercise-library-steps.json"), JSON.stringify(stepsById) + "\n");
await writeFile(path.join(ROOT, "lib/warmup-moves.json"), JSON.stringify(moves) + "\n");
console.log(`${library.length} exercises, ${moves.length} warm-up and cool-down moves`);
