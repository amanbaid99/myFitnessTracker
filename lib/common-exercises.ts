import type { EQUIPMENT, MUSCLE_GROUPS } from "./muscles";

type Equipment = (typeof EQUIPMENT)[number];
type Muscle = (typeof MUSCLE_GROUPS)[number];

/** A standard exercise anyone can pick: name, equipment, main muscle first, per-hand dumbbells. */
export interface CommonExercise {
  name: string;
  equipment: Equipment;
  muscles: Muscle[];
  perHand?: boolean;
}

const e = (name: string, equipment: Equipment, muscles: Muscle[], perHand = false): CommonExercise => ({ name, equipment, muscles, perHand });

/**
 * Common gym exercises (Aman, 26 Dec: Goblet Squat was missing from the
 * pickers). Exercise pickers offer these after the person's own library and
 * the templates' exercises, so a lift is findable before anyone has used
 * it. Picking one adds it to the library like any new exercise. Muscle
 * names follow MUSCLE_GROUPS; the main muscle comes first.
 */
export const COMMON_EXERCISES: CommonExercise[] = [
  // Chest
  e("Barbell Bench Press", "barbell", ["chest", "triceps", "front delts"]),
  e("Incline Barbell Bench Press", "barbell", ["chest", "front delts", "triceps"]),
  e("Decline Barbell Bench Press", "barbell", ["chest", "triceps"]),
  e("Close-Grip Bench Press", "barbell", ["triceps", "chest"]),
  e("Dumbbell Bench Press", "dumbbell", ["chest", "triceps", "front delts"], true),
  e("Incline Dumbbell Press", "dumbbell", ["chest", "front delts", "triceps"], true),
  e("Dumbbell Fly", "dumbbell", ["chest"], true),
  e("Incline Dumbbell Fly", "dumbbell", ["chest", "front delts"], true),
  e("Machine Chest Press", "machine", ["chest", "triceps"]),
  e("Incline Machine Press", "machine", ["chest", "front delts"]),
  e("Pec Deck", "machine", ["chest"]),
  e("Cable Fly", "cable", ["chest"]),
  e("Low-to-High Cable Fly", "cable", ["chest", "front delts"]),
  e("Push-up", "bodyweight", ["chest", "triceps", "front delts"]),
  e("Chest Dip", "bodyweight", ["chest", "triceps"]),
  // Back
  e("Pull-up", "bodyweight", ["lats", "biceps", "upper back"]),
  e("Chin-up", "bodyweight", ["lats", "biceps"]),
  e("Assisted Pull-up", "machine", ["lats", "biceps"]),
  e("Lat Pulldown", "cable", ["lats", "biceps"]),
  e("Close-Grip Lat Pulldown", "cable", ["lats", "biceps"]),
  e("Straight-Arm Pulldown", "cable", ["lats"]),
  e("Seated Cable Row", "cable", ["upper back", "lats", "biceps"]),
  e("Barbell Row", "barbell", ["upper back", "lats", "biceps"]),
  e("Pendlay Row", "barbell", ["upper back", "lats"]),
  e("T-Bar Row", "barbell", ["upper back", "lats"]),
  e("One-Arm Dumbbell Row", "dumbbell", ["lats", "upper back", "biceps"]),
  e("Chest-Supported Dumbbell Row", "dumbbell", ["upper back", "lats"], true),
  e("Machine Row", "machine", ["upper back", "lats"]),
  e("Inverted Row", "bodyweight", ["upper back", "lats", "biceps"]),
  e("Deadlift", "barbell", ["hamstrings", "glutes", "upper back"]),
  e("Rack Pull", "barbell", ["upper back", "traps", "glutes"]),
  e("Back Extension", "bodyweight", ["glutes", "hamstrings"]),
  e("Barbell Shrug", "barbell", ["traps"]),
  e("Dumbbell Shrug", "dumbbell", ["traps"], true),
  // Shoulders
  e("Overhead Press", "barbell", ["front delts", "triceps"]),
  e("Seated Dumbbell Shoulder Press", "dumbbell", ["front delts", "triceps"], true),
  e("Arnold Press", "dumbbell", ["front delts", "side delts"], true),
  e("Machine Shoulder Press", "machine", ["front delts", "triceps"]),
  e("Dumbbell Lateral Raise", "dumbbell", ["side delts"], true),
  e("Cable Lateral Raise", "cable", ["side delts"]),
  e("Machine Lateral Raise", "machine", ["side delts"]),
  e("Dumbbell Front Raise", "dumbbell", ["front delts"], true),
  e("Rear Delt Fly", "dumbbell", ["rear delts", "upper back"], true),
  e("Reverse Pec Deck", "machine", ["rear delts", "upper back"]),
  e("Face Pull", "cable", ["rear delts", "upper back"]),
  e("Upright Row", "barbell", ["side delts", "traps"]),
  // Arms
  e("Barbell Curl", "barbell", ["biceps"]),
  e("EZ-Bar Curl", "barbell", ["biceps"]),
  e("Dumbbell Curl", "dumbbell", ["biceps"], true),
  e("Hammer Curl", "dumbbell", ["biceps"], true),
  e("Incline Dumbbell Curl", "dumbbell", ["biceps"], true),
  e("Preacher Curl", "barbell", ["biceps"]),
  e("Machine Preacher Curl", "machine", ["biceps"]),
  e("Cable Curl", "cable", ["biceps"]),
  e("Concentration Curl", "dumbbell", ["biceps"], true),
  e("Triceps Rope Pushdown", "cable", ["triceps"]),
  e("Triceps Bar Pushdown", "cable", ["triceps"]),
  e("Overhead Cable Triceps Extension", "cable", ["triceps"]),
  e("Dumbbell Overhead Triceps Extension", "dumbbell", ["triceps"]),
  e("Skull Crusher", "barbell", ["triceps"]),
  e("Triceps Dip", "bodyweight", ["triceps", "chest"]),
  e("Bench Dip", "bodyweight", ["triceps"]),
  e("Machine Dip", "machine", ["triceps", "chest"]),
  e("Wrist Curl", "dumbbell", ["biceps"], true),
  // Legs
  e("Barbell Back Squat", "barbell", ["quads", "glutes"]),
  e("Front Squat", "barbell", ["quads", "glutes"]),
  e("Goblet Squat", "dumbbell", ["quads", "glutes"]),
  e("Heels-Elevated Goblet Squat", "dumbbell", ["quads"]),
  e("Smith Machine Squat", "machine", ["quads", "glutes"]),
  e("Hack Squat", "machine", ["quads", "glutes"]),
  e("Leg Press", "machine", ["quads", "glutes"]),
  e("Leg Extension", "machine", ["quads"]),
  e("Bulgarian Split Squat", "dumbbell", ["quads", "glutes"], true),
  e("Walking Lunge", "dumbbell", ["quads", "glutes"], true),
  e("Reverse Lunge", "dumbbell", ["quads", "glutes"], true),
  e("Step-up", "dumbbell", ["quads", "glutes"], true),
  e("Bodyweight Squat", "bodyweight", ["quads", "glutes"]),
  e("Romanian Deadlift", "barbell", ["hamstrings", "glutes"]),
  e("Dumbbell Romanian Deadlift", "dumbbell", ["hamstrings", "glutes"], true),
  e("Single-Leg Romanian Deadlift", "dumbbell", ["hamstrings", "glutes"]),
  e("Stiff-Leg Deadlift", "barbell", ["hamstrings", "glutes"]),
  e("Good Morning", "barbell", ["hamstrings", "glutes"]),
  e("Lying Leg Curl", "machine", ["hamstrings"]),
  e("Seated Leg Curl", "machine", ["hamstrings"]),
  e("Nordic Curl", "bodyweight", ["hamstrings"]),
  e("Barbell Hip Thrust", "barbell", ["glutes", "hamstrings"]),
  e("Machine Hip Thrust", "machine", ["glutes", "hamstrings"]),
  e("Glute Bridge", "bodyweight", ["glutes", "hamstrings"]),
  e("Cable Kickback", "cable", ["glutes"]),
  e("Hip Abduction", "machine", ["abductors", "glutes"]),
  e("Hip Adduction", "machine", ["adductors"]),
  e("Standing Calf Raise", "machine", ["calves"]),
  e("Seated Calf Raise", "machine", ["calves"]),
  e("Leg Press Calf Raise", "machine", ["calves"]),
  e("Standing Single-Leg Calf Raise", "dumbbell", ["calves"]),
  // Core
  e("Plank", "bodyweight", ["core"]),
  e("Side Plank", "bodyweight", ["core"]),
  e("Hanging Leg Raise", "bodyweight", ["core"]),
  e("Leg Raise", "bodyweight", ["core"]),
  e("Cable Crunch", "cable", ["core"]),
  e("Crunch", "bodyweight", ["core"]),
  e("Ab Wheel Rollout", "other", ["core"]),
  e("Russian Twist", "bodyweight", ["core"]),
  e("Dead Bug", "bodyweight", ["core"]),
  e("Pallof Press", "cable", ["core"]),
  e("Farmer's Carry", "dumbbell", ["core", "traps"], true),
  // Kettlebell and bands
  e("Kettlebell Swing", "other", ["glutes", "hamstrings"]),
  e("Kettlebell Goblet Squat", "other", ["quads", "glutes"]),
  e("Band Pull-Apart", "band", ["rear delts", "upper back"]),
  e("Band Lateral Walk", "band", ["abductors", "glutes"]),
];
