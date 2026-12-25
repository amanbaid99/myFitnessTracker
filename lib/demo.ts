/**
 * Sample data for the public demo (/demo): a made-up lifter, John, on a
 * Push Pull Legs plan with one past session per day. Nothing here touches
 * the database, so visitors can look around and tick sets without an
 * account. Weights are kg, like everywhere else.
 */

import { analysisWeek } from "./analysis-week";
import type { Exercise, LastSet, Plan, Profile, Routine } from "./data";
import type { SessionSet } from "./session";
import { defaultTracking } from "./tracking";

export const DEMO_PROFILE: Profile = {
  id: "demo",
  name: "John",
  units: "kg",
  defaultRestSec: 90,
  feedbackPrompted: true,
  onboarded: true,
};

export const DEMO_PLAN: Plan = {
  id: "demo-plan",
  name: "John's Push Pull Legs",
  template: "ppl",
  daysPerWeek: 3,
  isCustom: false,
  isActive: true,
  routineCount: 3,
};

interface DemoExercise {
  slug: string;
  name: string;
  equipment: Exercise["equipment"];
  muscles: string[];
  seat?: string;
  perHand?: boolean;
  /** Weight step in kg; 2.5 unless given. */
  step?: number;
  sets: number;
  reps: number;
  restSec?: number;
  /** Last session's working sets as [kg, reps, rpe]. */
  last: [number, number, number][];
  /** Exercises this slot takes turns with (no history of their own). */
  alternates?: { slug: string; name: string; equipment: Exercise["equipment"]; muscles: string[] }[];
}

// Last sessions are chosen so the demo shows each kind of aim: ready to
// add weight, repeat the weight, and one more rep.
const DAYS: { slug: string; name: string; exercises: DemoExercise[] }[] = [
  {
    slug: "push",
    name: "Push",
    exercises: [
      { slug: "bench", name: "Barbell Bench Press", equipment: "barbell", muscles: ["chest", "front delts", "triceps"], sets: 4, reps: 6, restSec: 150, last: [[80, 6, 7], [80, 6, 7.5], [80, 6, 7.5], [80, 6, 8]] },
      { slug: "incline-db", name: "Incline Dumbbell Press", equipment: "dumbbell", muscles: ["chest", "front delts"], perHand: true, sets: 3, reps: 10, last: [[28, 10, 7.5], [28, 9, 9], [28, 8, 9]] },
      { slug: "shoulder-press", name: "Machine Shoulder Press", equipment: "machine", muscles: ["front delts", "side delts", "triceps"], seat: "4", sets: 3, reps: 10, last: [[50, 10, 7.5], [50, 10, 9], [50, 10, 9]] },
      { slug: "lateral", name: "Cable Lateral Raise", equipment: "cable", muscles: ["side delts"], perHand: true, step: 1.25, sets: 3, reps: 15, restSec: 60, last: [[7.5, 15, 7], [7.5, 14, 8], [7.5, 12, 9]] },
      { slug: "pushdown", name: "Triceps Rope Pushdown", equipment: "cable", muscles: ["triceps"], sets: 3, reps: 12, restSec: 60, last: [[30, 12, 7], [30, 12, 7.5], [30, 12, 8]] },
    ],
  },
  {
    slug: "pull",
    name: "Pull",
    exercises: [
      { slug: "pulldown", name: "Lat Pulldown", equipment: "machine", muscles: ["lats", "biceps"], seat: "3", sets: 4, reps: 10, last: [[65, 10, 7], [65, 10, 7.5], [65, 10, 8], [65, 9, 9]],
        // Last time was Lat Pulldown, so Pull-up is up next.
        alternates: [{ slug: "pull-up", name: "Pull-up", equipment: "bodyweight", muscles: ["lats", "biceps"] }] },
      { slug: "cable-row", name: "Seated Cable Row", equipment: "cable", muscles: ["upper back", "lats", "biceps"], sets: 3, reps: 10, last: [[60, 10, 7], [60, 10, 7.5], [60, 10, 8]] },
      { slug: "db-row", name: "Chest-Supported Dumbbell Row", equipment: "dumbbell", muscles: ["upper back", "rear delts"], perHand: true, sets: 3, reps: 10, last: [[26, 10, 8], [26, 10, 8.5], [26, 9, 9]] },
      { slug: "face-pull", name: "Face Pull", equipment: "cable", muscles: ["rear delts", "traps"], sets: 3, reps: 15, restSec: 60, last: [[25, 15, 7], [25, 15, 7], [25, 15, 7.5]] },
      { slug: "curl", name: "Dumbbell Curl", equipment: "dumbbell", muscles: ["biceps"], perHand: true, sets: 3, reps: 12, restSec: 60, last: [[14, 12, 8], [14, 11, 9], [14, 10, 9]] },
    ],
  },
  {
    slug: "legs",
    name: "Legs",
    exercises: [
      { slug: "squat", name: "Back Squat", equipment: "barbell", muscles: ["quads", "glutes", "core"], sets: 4, reps: 6, restSec: 180, last: [[100, 6, 7.5], [100, 6, 8], [100, 6, 8], [100, 5, 9]] },
      { slug: "rdl", name: "Romanian Deadlift", equipment: "barbell", muscles: ["hamstrings", "glutes"], sets: 3, reps: 8, restSec: 150, last: [[90, 8, 7], [90, 8, 7.5], [90, 8, 8]] },
      { slug: "leg-press", name: "Leg Press", equipment: "machine", muscles: ["quads", "glutes"], seat: "6", sets: 3, reps: 12, last: [[180, 12, 7.5], [180, 12, 8], [180, 12, 8]] },
      { slug: "leg-curl", name: "Seated Leg Curl", equipment: "machine", muscles: ["hamstrings"], seat: "2", sets: 3, reps: 12, restSec: 60, last: [[50, 12, 8], [50, 11, 9], [50, 10, 9]] },
      { slug: "calf", name: "Standing Calf Raise", equipment: "machine", muscles: ["calves"], sets: 4, reps: 15, restSec: 60, last: [[70, 15, 7], [70, 15, 7.5], [70, 15, 8], [70, 15, 8]] },
      // Timed: reps are seconds held, and "last" is [0, seconds, rpe].
      { slug: "plank", name: "Plank", equipment: "bodyweight", muscles: ["core"], sets: 3, reps: 45, restSec: 60, last: [[0, 45, 7], [0, 45, 8], [0, 40, 9]] },
    ],
  },
];

/**
 * One sample training log, newest first, that every demo screen reads, so
 * Today, History, Progress and Your week agree on streak, weekly count and
 * when each day was last done. Three sessions in every 7 days (2, 4 and 6
 * days ago, then a week earlier, and so on), so every full week meets the
 * 3-day goal. The rotation runs Push, Pull, Legs, so Push is next.
 */
export function demoSessions(now = new Date()): { routineId: string; name: string; startedAt: string }[] {
  // Days are India-time calendar days, like the weekly reports. Sessions
  // sit at 12:30 there (07:00 UTC). Early in the week the newest session
  // moves closer to today so this week always has one.
  const week = analysisWeek(now.toISOString());
  const today = new Date(Date.parse(now.toISOString()) + 330 * 60000).toISOString().slice(0, 10);
  const sinceMonday = Math.round((Date.parse(today) - Date.parse(week.start)) / 86400000);
  const first = Math.min(2, sinceMonday);
  const order = ["legs", "pull", "push"];
  // 13 weeks, so the 12-week Progress charts are full.
  return Array.from({ length: 39 }, (_, i) => {
    const at = Date.parse(`${today}T07:00:00Z`) - (first + 2 * (i % 3) + 7 * Math.floor(i / 3)) * 86400000;
    const routineId = order[i % 3];
    return {
      routineId,
      name: DAYS.find((day) => day.slug === routineId)!.name,
      // Never in the future, even before 12:30 on the newest day.
      startedAt: new Date(Math.min(at, now.getTime())).toISOString(),
    };
  });
}

/** When each day was last trained. */
export function demoLastDone(now = new Date()): Map<string, string> {
  const map = new Map<string, string>();
  for (const s of demoSessions(now)) if (!map.has(s.routineId)) map.set(s.routineId, s.startedAt);
  return map;
}

/** Sessions in the current analysis week (Monday to Sunday, India time). */
function demoSessionsThisWeek(now: Date): number {
  const week = analysisWeek(now.toISOString());
  return demoSessions(now).filter((s) => s.startedAt >= week.startAt && s.startedAt < week.nextAt).length;
}

function demoExercise(e: Pick<DemoExercise, "slug" | "name" | "equipment" | "muscles" | "seat" | "perHand" | "step">): Exercise {
  return {
    id: e.slug,
    name: e.name,
    equipment: e.equipment,
    muscleGroups: e.muscles,
    machineSetting: e.seat ?? null,
    perHand: e.perHand ?? false,
    warmupEnabled: true,
    warmupTemplate: null,
    weightStepKg: e.step ?? 2.5,
    tracking: defaultTracking(e.name),
  };
}

export const DEMO_ROUTINES: Routine[] = DAYS.map((day, dayIndex) => ({
  id: day.slug,
  planId: DEMO_PLAN.id,
  name: day.name,
  sortOrder: dayIndex,
  warmup: null,
  cooldown: null,
  exercises: day.exercises.map((e, i) => ({
    id: `${day.slug}-${i}`,
    sortOrder: i,
    targetSets: e.sets,
    targetReps: e.reps,
    restSec: e.restSec ?? null,
    exercise: demoExercise(e),
    alternates: (e.alternates ?? []).map((a) => demoExercise({ ...a })),
  })),
}));

/** An extra day picked manually, outside the three-day sample rotation. */
export const DEMO_OPTIONAL_ROUTINE: Routine = {
  id:"bodyweight-extra",planId:DEMO_PLAN.id,name:"Bodyweight extras",sortOrder:3,isOptional:true,warmup:null,cooldown:null,
  exercises:[
    {id:"optional-pushup",sortOrder:0,targetSets:2,targetReps:10,restSec:60,exercise:demoExercise({slug:"optional-pushup",name:"Push-up",equipment:"bodyweight",muscles:["chest","triceps"]})},
    {id:"optional-plank",sortOrder:1,targetSets:2,targetReps:30,restSec:60,exercise:demoExercise({slug:"optional-plank",name:"Plank",equipment:"bodyweight",muscles:["core"]})},
  ],
};

/** Last session's working sets per exercise, as the logger expects them. */
export const DEMO_PREVIOUS: Map<string, SessionSet[]> = new Map(
  DAYS.flatMap((day) =>
    day.exercises.map((e) => [
      e.slug,
      e.last.map(([kg, reps, rpe], i) => {
        const timed = defaultTracking(e.name) === "time";
        return {
          id: `${e.slug}-prev-${i + 1}`,
          exerciseId: e.slug,
          setNo: i + 1,
          setType: "working" as const,
          weightKg: timed ? null : kg,
          addedKg: 0,
          reps: timed ? null : reps,
          durationSec: timed ? reps : null,
          rpe,
        };
      }),
    ]),
  ),
);

/** Last working set per exercise, for the plan view. */
export const DEMO_LAST_SETS: Map<string, LastSet> = new Map(
  DAYS.flatMap((day) =>
    day.exercises.filter((e) => defaultTracking(e.name) === "reps").map((e) => {
      const [kg, reps] = e.last[e.last.length - 1];
      return [e.slug, { weightKg: kg, addedKg: 0, reps, loggedAt: demoLastDone().get(day.slug)! }];
    }),
  ),
);

/** A PR a little above last session, so the demo has something to chase. */
export const DEMO_PRS: Map<string, { weightKg: number; addedKg: number; reps: number }> = new Map(
  DAYS.flatMap((day) =>
    day.exercises.filter((e) => defaultTracking(e.name) === "reps").map((e) => {
      const [kg, reps] = e.last[0];
      return [e.slug, { weightKg: kg, addedKg: 0, reps: reps + 1 }];
    }),
  ),
);

/** When each day was last trained, at module load; pages call demoLastDone(). */
export const DEMO_LAST_DONE: Map<string, string> = demoLastDone();

export const DEMO_NEXT_ROUTINE_ID = "push";

export function demoRoutine(slug: string): Routine | null {
  return slug === "assisted" ? ASSISTED_DEMO_ROUTINE : slug === DEMO_OPTIONAL_ROUTINE.id ? DEMO_OPTIONAL_ROUTINE : DEMO_ROUTINES.find((r) => r.id === slug) ?? null;
}


/** Example coach copy for the public Today preview, never a saved insight.
 * Counts come from demoSessions so the copy matches the other demo screens. */
export function demoWeeklyReview(now = new Date(), lastWeek = false) {
  // Every full sample week has all three sessions.
  const n = lastWeek ? 3 : demoSessionsThisWeek(now);
  const sessions = `${n === 1 ? "One session" : `${["Two", "Three"][n - 2] ?? n} sessions`} ${lastWeek ? "were logged that week" : n === 1 ? "is logged so far this week" : "are logged so far this week"}`;
  return {
  title: lastWeek ? "A full week on plan" : "A steady start to the week",
  summary: lastWeek ? "Bench press held 80kg for four sets of six, and all three planned sessions were logged." : "Bench press held 80kg for four sets of six. The week is still in progress, so repeatable lift performance is a better reference than total volume alone.",
  details: {
    workoutCount: n, analysisVersion: 2,
    analysis: {
      highlights: ["Bench press held 80kg for all four sets of six. Stable reps across the session are a more useful signal than simply adding extra work.", `${sessions}, following the Push, Pull, Legs rotation.`],
      watch: lastWeek ? "Volume counts weighted sets only, so bodyweight work and timed holds are left out." : "This week is still in progress. Lower volume than a finished week would not show a decline.",
      nextFocus: "Push is next in the rotation. On bench, follow the existing target and check whether reps stay repeatable.",
    },
    basis: { sessions: n, trainingDays: n, comparableLifts: 1, historyAvailable: true },
    longerTerm: {
      title: "Consistency is becoming repeatable",
      summary: "In this sample, training is spread across all four weeks, with repeat bench sessions providing a useful reference. That is a clearer reason for confidence than one unusually high-volume workout.",
      highlights: ["Twelve sessions across four weeks show repeated training, rather than a single busy week.", "Bench work can be compared with the same lift over repeated sessions. The example does not establish a whole-body strength score."],
      watch: "The last week is incomplete, and external-load volume leaves out bodyweight exercises, bands and timed holds.",
      nextFocus: "Keep the planned rhythm and compare the same lifts again after the next completed week.",
    },
    broaderBasis: { sessions: 12, trainingDays: 12, comparableLifts: 2, historyAvailable: true },
  },
  };
}

/** The review for the current moment; fixtures use this constant. */
export const DEMO_WEEKLY_REVIEW = demoWeeklyReview();

/** A labelled sample of the post-workout recap, not the visitor's logged sets. */
export const DEMO_WORKOUT_REVIEW = {
  id: "demo-review",
  title: "A steady push session",
  summary: "Your pressing and triceps work covered the front of your upper body. Keep your last reps controlled. Aim for the same load with one more rep next time.",
  readAt: null,
  analysis: {
    highlights: ["Bench press completed four sets of six at 80kg. Incline dumbbell reps fell from ten to nine to eight at 28kg per hand."],
    watch: "The later incline sets felt hard. That describes reported effort, not a diagnosis of fatigue or poor technique.",
    nextFocus: "Keep the incline load and aim for steadier reps before adding weight, following the next target in your plan.",
  },
};
export const DEMO_WORKOUT_MUSCLES = [
  { muscle: "chest", sets: 6 }, { muscle: "triceps", sets: 5 },
  { muscle: "front delts", sets: 3 }, { muscle: "side delts", sets: 3 },
  { muscle: "rear delts", sets: 3 },
];

/** Public History sample, from the same log as Today and Progress. Nothing is saved. */
export function demoHistory(now = new Date()): import("./history").HistoryItem[] {
  const sessions = demoSessions(now);
  const oldest = new Date(sessions.at(-1)!.startedAt);
  oldest.setUTCDate(oldest.getUTCDate() - 3);
  const items: import("./history").HistoryItem[] = sessions.map((s, i) => ({
    id: `demo-history-${i}`, routineName: s.name,
    startedAt: s.startedAt, endedAt: new Date(Date.parse(s.startedAt) + (58 + (i * 7) % 30) * 60000).toISOString(),
    source: "app", workingSets: 16 + (i % 5), recapReady: i !== 1,
  }));
  // The oldest entry is starting weights, as for a new account.
  items.push({ id: "demo-history-baseline", routineName: "Starting weights", startedAt: oldest.toISOString(), endedAt: oldest.toISOString(), source: "baseline", workingSets: 16, recapReady: true });
  return items;
}

/** Progress samples include improving, steady, declining and single-session lifts. */
export function demoProgress(now = new Date()) {
  const ago = (days: number) => { const date = new Date(now); date.setDate(date.getDate() - days); date.setHours(7, 0, 0, 0); return new Date(Math.min(date.getTime(), now.getTime())).toISOString(); };
  const names = ["Barbell Bench Press", "Single-Leg Romanian Deadlift", "Lat Pulldown", "Leg Press", "Cable Lateral Raise", "Dumbbell Curl"];
  const exercises = names.map((name, i) => ({id:`sample-${i}`,name,sessions:Array.from({length:i === 5 ? 1 : 10}, (_, j) => {
    // Plausible loads per lift (a 75 kg curl or 67 kg lateral raise read as a bug).
    const base = [60, 30, 55, 140, 8, 12][i], step = [2.5, 2, 1.5, 5, 0, 1][i];
    const weightKg = base + (i === 2 ? -1 : 1) * step * j;
    return {exerciseId:`sample-${i}`,workoutId:`demo-session-${i}-${j}`,startedAt:ago(i === 5 ? 1 : 67 - j * 7),weightKg,addedKg:0,reps:8,e1rmKg:weightKg * (1 + 8 / 30),workingSets:3,volumeKg:weightKg * 8 * 3};
  })}));
  const workoutDates=demoSessions(now).map(s=>s.startedAt);
  const muscleRows=["quads","glutes","hamstrings","chest","lats","upper back","front delts","side delts","biceps","triceps","calves","core"].flatMap((muscle,i)=>[{startedAt:ago(0),muscle,sets:12-i/2},{startedAt:ago(8),muscle,sets:7+i/2}]);
  const current=analysisWeek(now.toISOString());
  const reports={available:true,rows:Array.from({length:12},(_,i)=>{
    const week=analysisWeek(new Date(Date.parse(current.startAt)-i*7*86400000).toISOString());
    return {week_start:week.start,workouts:workoutDates.filter(iso=>iso>=week.startAt&&iso<week.nextAt).length,target:3,volume_kg:4200+i*100,eligible_sets:18,excluded_sets:2};
  }).reverse()};
  // A weigh-in every 3 days with day-to-day noise, so the 7-day average has something to smooth.
  const bodyWeights = { available: true, entries: Array.from({length: 19}, (_, i) => ({ day: ago(56 - i * 3).slice(0, 10), weightKg: Math.round((76 - i * 0.06 + [0.3, -0.2, 0.1, -0.4, 0.2][i % 5]) * 10) / 10 })) };
  return { exercises, workoutDates,muscleRows,reports,bodyWeights,coverage:{workouts:8,unmapped_sets:0,planned:["chest","quads","glutes","lats","adductors"],covered:muscleRows.map(row=>row.muscle),goal:"plan" as const,exclusions:[],paused_until:null} };
}

/** Standalone assisted example; does not alter the existing demo plan or tour. */
export const ASSISTED_DEMO_ROUTINE: Routine = {
  id:"assisted",planId:DEMO_PLAN.id,name:"Assisted bodyweight sample",sortOrder:0,warmup:null,cooldown:null,
  exercises:[{id:"sample-assisted-dips-slot",sortOrder:0,targetSets:5,targetReps:10,restSec:90,exercise:{
    id:"sample-assisted-dips",name:"Assisted dips",equipment:"machine",muscleGroups:["triceps","chest"],machineSetting:null,perHand:false,warmupEnabled:true,warmupTemplate:[{pct:100,reps:8}],weightStepKg:5,tracking:"reps",loadMode:"assisted",defaultAssistanceKg:30,
  }}],
};
export const ASSISTED_DEMO_PREVIOUS: Map<string,SessionSet[]> = new Map([["sample-assisted-dips",[30,20,10,0,0].map((assistanceKg,index)=>({id:`sample-assist-${index}`,exerciseId:"sample-assisted-dips",setNo:index+1,setType:"working",weightKg:null,addedKg:0,assistanceKg,reps:10,rpe:9}))]]);
