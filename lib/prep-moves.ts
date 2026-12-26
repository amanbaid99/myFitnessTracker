/**
 * Steps to pick for a warm-up or cool-down (Aman, 26 Dec: choose instead
 * of typing). Each is the line saved as written, amount included, so
 * picking one is a single tap; the line can still be edited after. Plain
 * names, no drills. `for` says where it fits best; search shows the rest.
 */
export interface PrepMove {
  text: string;
  for: "warmup" | "cooldown";
}

const w = (text: string): PrepMove => ({ text, for: "warmup" });
const c = (text: string): PrepMove => ({ text, for: "cooldown" });

export const PREP_MOVES: PrepMove[] = [
  // Raise the heart rate
  w("5 min easy bike"),
  w("5 min brisk incline walk"),
  w("5 min easy rowing"),
  w("5 min cross trainer"),
  w("3 min skipping rope"),
  w("Jumping jacks × 30"),
  // Mobility
  w("Arm circles, 15 each way"),
  w("Arm swings across the chest × 15"),
  w("Shoulder rolls × 15"),
  w("Band pull-aparts × 15"),
  w("Band dislocates × 10"),
  w("Scapular push-ups × 10"),
  w("Cat-cow × 10"),
  w("Thoracic rotations, 8 each side"),
  w("World's greatest stretch, 5 each side"),
  w("Inchworms × 5"),
  w("Leg swings forward and back, 10 each leg"),
  w("Leg swings side to side, 10 each leg"),
  w("Hip circles, 10 each way"),
  w("Hip flexor lunge, 5 each side"),
  w("Ankle circles, 10 each way"),
  w("Wrist circles, 10 each way"),
  // Activation
  w("Bodyweight squats × 15"),
  w("Walking lunges, 10 each leg"),
  w("Glute bridges × 15"),
  w("Banded side steps, 10 each way"),
  w("Clamshells, 15 each side"),
  w("Bird dogs, 8 each side"),
  w("Dead bugs, 8 each side"),
  w("Plank, 30 s"),
  w("Push-ups × 10"),
  w("Light band pushdowns × 15"),
  w("Light face pulls × 15"),
  w("Light lat pulldowns × 15"),
  w("Calf raises × 20"),
  // Cool down
  c("5 min easy walk"),
  c("Child's pose, 45 s"),
  c("Hamstring stretch, 30 s each leg"),
  c("Quad stretch, 30 s each leg"),
  c("Hip flexor stretch, 30 s each side"),
  c("Pigeon stretch, 45 s each side"),
  c("Figure-4 glute stretch, 30 s each side"),
  c("Butterfly stretch, 45 s"),
  c("Calf stretch against a wall, 30 s each leg"),
  c("Seated forward fold, 45 s"),
  c("Knees to chest, 30 s"),
  c("Lying spinal twist, 30 s each side"),
  c("Cobra stretch, 30 s"),
  c("Doorway chest stretch, 30 s each side"),
  c("Cross-body shoulder stretch, 30 s each arm"),
  c("Overhead triceps stretch, 30 s each arm"),
  c("Lat stretch on a bench, 30 s each side"),
  c("Biceps wall stretch, 30 s each arm"),
  c("Neck side stretch, 20 s each side"),
  c("Upper back stretch, 30 s"),
  c("Foam roll quads, 60 s"),
  c("Foam roll upper back, 60 s"),
  c("Slow breathing, 1 min"),
];

/**
 * Suggestions while adding a step: every word typed must appear; with
 * nothing typed, the ones that fit this list best. Lines already in the
 * list are left out. Pure.
 */
export function prepSuggestions(kind: PrepMove["for"], query: string, taken: string[], limit = 5): string[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const have = new Set(taken.map((t) => t.trim().toLowerCase()));
  return PREP_MOVES
    .filter((m) => !have.has(m.text.toLowerCase()) && (words.length ? words.every((x) => m.text.toLowerCase().includes(x)) : m.for === kind))
    .sort((a, b) => Number(b.for === kind) - Number(a.for === kind))
    .slice(0, limit)
    .map((m) => m.text);
}
