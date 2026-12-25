"use client";

import { useWorkoutNotice } from "@/components/workout/use-workout-notice";
import { SheetFrame } from "@/components/ui/sheet-frame";
import { useRestAlert } from "@/components/workout/use-rest-alert";
import { SupersetSheet } from "@/components/superset-sheet";
import { changeSuperset, pairFor, supersetLabel, pairNext, pairNextRow, pairNextWarmup, pairRest, supersetOrder, visibleSupersets, type Superset, type SupersetState } from "@/lib/supersets";
import { friendlyError as plainError } from "@/lib/friendly-error";
import { parseAssistedDraft, restoreAssistedOps, validAssistance } from "@/lib/assistance";
import { RecordSheet } from "@/components/record-sheet";
import { Sheet } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { canChooseSetMode, loadForMode, savedLoad, setModeOf, setModeProblem, SET_MODE_LABEL, SET_MODES, type SetMode } from "@/lib/set-mode";
import { workoutCompletion } from "@/lib/workout-focus";
import { track } from "@/lib/analytics";
import { MASK } from "@/lib/mask";
import { confirmDialog } from "@/components/confirm-dialog";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Armchair, ArrowLeftRight, CirclePlay, Disc, ArrowUpDown, Check, MoreHorizontal, SkipForward, PersonStanding, ChevronDown, CloudOff, ChevronLeft, ChevronRight, ChevronUp, Flame, Loader2, Minus, Pause, Pencil, Play, Plus, RotateCcw, Square, StickyNote, Sparkles, Timer, TrendingUp, Wind, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { CancelWorkoutButton } from "@/components/cancel-workout-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatSet, formatSets, lastStat, settingLabel, showSettingChip, exerciseMeta, splitStat } from "@/lib/format";
import { beep, REST_END, REST_START, setSoundOn, soundOn } from "@/lib/beep";
import { adjustNextSet, aimNote, FEEL_LABEL, FEEL_RPE, feelFromRpe, stepKg } from "@/lib/progression";
import { BARS, platesPerSide, platesText } from "@/lib/plates";
import { deloadWeight } from "@/lib/stall";
import { colorAt, positionOf, feelDisplay, FEEL_SETTLE_MS } from "@/lib/feel";
import { canDrop, carryWeightForward, isExerciseDone, nextAction, nextDropRow, nextOpenExercise, nextWarmupRow, setsView, upNextText, workoutMove, workoutOrder, type NextAction, type Row, type SessionExercise } from "@/lib/session";
import { enqueue, flush, onOutboxFailure, pendingCount, pendingRestoreCount, pendingWorkoutOps, useOnline, usePendingCount } from "@/lib/outbox/store";
import { createClient } from "@/lib/supabase/client";
import { fromKg, toKg, type Units } from "@/lib/units";
import { formatDuration, formatTarget } from "@/lib/tracking";
import { AddExercise } from "@/components/plan/add-exercise";
import { ExerciseSheet } from "@/components/plan/exercise-sheet";
import { ReorderSheet } from "@/components/plan/reorder-sheet";
import type { Exercise, ExerciseNote, Plan, RoutineExercise } from "@/lib/data";
import {
  addExercise,
  exerciseIdFor,
  friendlyError,
  markCustom,
  reorderExercises,
  reorderCustomWorkout,
  swapCustomExercise,
  editCustomAlternate,
  removeCustomExercise,
  addAlternate,
  removeAlternate,
  removeExercise,
  saveExerciseEdits,
  swapExercise,
  type DbResult,
} from "@/lib/routine-edits";
import { addExtra, isExtraItem, removeExtra } from "@/lib/workout-extras";
import { QuickSwapSheet } from "@/components/quick-swap-sheet";
import dynamic from "next/dynamic";
import { customExercise, customPayload, retainCustomInputs, type CustomSource } from "@/lib/custom-workout";
const CustomWorkoutSheet = dynamic(()=>import("@/components/custom-workout-sheet").then(m=>m.CustomWorkoutSheet));
import type { Alternative } from "@/lib/exercise-alternatives";
import { getPreviousSessions } from "@/lib/previous-sessions";
import { buildSession } from "@/lib/session";
import { RestTimerSheet } from "@/components/rest-timer-sheet";
import { saveAdjustment } from "@/lib/workout-adjustments";
import { saveChoice } from "@/lib/alternates";
import { MusclesSheet } from "@/components/anatomy/muscles-sheet";
import { ExerciseDemoSheet } from "@/components/exercise/demo-sheet";
import { demoFor } from "@/lib/exercise-demos";
import { useTip } from "@/components/guide/guide-provider";
import { defaultTargets, slots } from "@/lib/default-targets";
import { renameWarmupItems, type WarmupItem } from "@/lib/general-warmup";
import { dayPrep } from "@/lib/routine-prep";
import { PrepSheet } from "@/components/plan/prep-sheet";
import { cn } from "@/lib/utils";
import { WARMUP_REST_SEC } from "@/lib/warmup";

type Item = RoutineExercise;

/** What the logger needs to edit the day's exercises (absent in the demo). */
export interface WorkoutEditing {
  routineId: string;
  sessionOnly?: boolean;
  plan: Pick<Plan, "id" | "template" | "isCustom">;
  library: Exercise[];
  /** Every exercise in the plan with its targets, for adding one with matching sets and reps. */
  planSlots: ReturnType<typeof slots>;
  /** The day's slots as in the plan (each with its own exercise, not today's alternate). */
  slots: Item[];
}

/** One way to do a slot with alternates, with its rows ready to log. */
export interface SlotOption {
  exercise: Exercise;
  session: SessionExercise;
}

/** UI state kept across the remount that follows an edit. */
interface SavedUi {
  rest: Rest | null;
  openId: string | null;
  retained?: SessionExercise[];
}

/** The rest countdown; while paused it holds the seconds left instead of counting. */
interface Rest {
  endsAt: number;
  total: number;
  pausedLeft?: number;
}

interface PR {
  weightKg: number | null;
  addedKg: number;
  reps: number;
}


export function Logger(props: {
  supersetState?: SupersetState;
  workoutId: string;
  startedAt: string;
  routineName: string;
  items: Item[];
  session: SessionExercise[];
  checklist: WarmupItem[];
  cooldown: WarmupItem[];
  /**
   * The day's own warm-up and cool-down lines (null for automatic) and where
   * an edit made during the workout is saved: the plan day, or this custom
   * workout. Missing in the demo, where an edit stays on screen only.
   */
  prep?: { warmup: string[] | null; cooldown: string[] | null; target: { kind: "routine" | "workout"; id: string } };
  prs: Record<string, PR>;
  units: Units;
  /** The latest logged body weight (or the welcome answer), the load of bodyweight exercises. */
  bodyWeightKg?: number | null;
  defaultRestSec: number;
  hasLoggedSets: boolean;
  /** Indexes of the exercises already started in this workout, in the order they were started. */
  startedIndexes?: number[];
  /** Public demo: sample data, nothing is saved. */
  demo?: boolean;
  /** This workout's notes and the last note from another workout, by exercise id. */
  notes?: Record<string, ExerciseNote>;
  lastNotes?: Record<string, string>;
  /** Exercises whose estimated max has not beaten its best for 3 or more sessions, with the count (lib/stall.ts). */
  stalls?: Record<string, number>;
  /** Slots with alternates, by slot id: each option it can be done as today. */
  options?: Record<string, SlotOption[]>;
  /** Edit the day's exercises mid-workout: in the plan, or for this workout only. */
  editing?: WorkoutEditing;
  library?: Exercise[];
  customSession?:{revision:number;slotIds:string[]};
  customization?: {source:CustomSource;library:Exercise[];revision:number};
}) {
  const { workoutId, units, demo = false, editing } = props;
  const [pairs,setPairs]=useState<Superset[]>(props.supersetState?.pairs??[]);
  const [pairSlot,setPairSlot]=useState<string|null>(null);
  const pairingAvailable=demo||Boolean(props.supersetState?.available);
  useEffect(()=>{let active=true;void (async()=>{
    const ops=demo?[]:await pendingWorkoutOps(workoutId).catch(()=>[]);
    let value=props.supersetState?.pairs??[];
    for(const op of ops)if(op.kind==="setSuperset")try{value=changeSuperset(value,op.change.first,op.change.second,op.change.restSec);}catch{}
    if(active)setPairs(value);
  })();return()=>{active=false;};},[workoutId,demo,props.supersetState?.pairs]);
  // Alternates switched to on this screen, by slot id.
  const [swapped,setSwapped]=useState<Record<string,SlotOption & {targetSets?:number;targetReps?:number}>>({});
  const [swapIndex,setSwapIndex]=useState<number|null>(null);
  /** Exercise whose previous record is being added in a sheet, staying in the workout. */
  const [recordFor,setRecordFor]=useState<string|null>(null);
  const [platesFor,setPlatesFor]=useState<number|null>(null);
  const [stallDone,setStallDone]=useState<string[]>([]);
  const bar = useBar(units);
  /** The set whose ⋯ menu (add-on weight, skip) is open. */
  const [setMenu,setSetMenu]=useState<{exIndex:number;key:string}|null>(null);
  const [adaptOpen,setAdaptOpen]=useState(false);
  const customRequest=useRef<string|null>(null);
  const customRevision=useRef(props.customSession?.revision??props.customization?.revision??0);
  useEffect(()=>{customRevision.current=props.customSession?.revision??props.customization?.revision??0;},[props.customSession?.revision,props.customization?.revision]);
  const [restChoices,setRestChoices] = useState<Record<string,number>>({});
  const [restIndex,setRestIndex] = useState<number|null>(null);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [lockHint, setLockHint] = useState<string | null>(null);
  // The "sets are logged on ..." note is a reply to a tap, not a permanent line.
  useEffect(() => {
    if (!lockHint) return;
    const t = setTimeout(() => setLockHint(null), 5000);
    return () => clearTimeout(t);
  }, [lockHint]);
  /** Exercises whose finished ramp-up sets are shown in full instead of one summary line. */
  const [warmupsShown, setWarmupsShown] = useState<string[]>([]);
  /** Exercises whose unfinished warm-ups were folded by hand, so the working sets show. */
  const [warmupsHidden, setWarmupsHidden] = useState<string[]>([]);
  const viewOf = (ex: SessionExercise) => setsView(ex, {
    warmupsSkipped: skipped.includes(ex.exerciseId),
    warmupsShown: warmupsShown.includes(ex.exerciseId),
    warmupsHidden: warmupsHidden.includes(ex.exerciseId),
  });
  const items = props.items.map((i) => {
    const replacement = swapped[i.id];
    const o = replacement ?? (choice[i.id] ? props.options?.[i.id]?.find((x) => x.exercise.id === choice[i.id]) : undefined);
    return { ...i, ...(o?{exercise:o.exercise}:{}),targetSets:replacement?.targetSets??i.targetSets,targetReps:replacement?.targetReps??i.targetReps,restSec:restChoices[i.id]??i.restSec };
  });
  const activePairs=visibleSupersets(pairs,items.map(i=>i.id));
  async function clearExtraPair(item:Item) {
    const pair=pairFor(pairs,item.id);
    if(!isExtraItem(item)||!pair)return;
    if(!demo)await enqueue(workoutId,{kind:"setSuperset",change:{first:item.id,second:null,restSec:pair.restSec}});
    setPairs(prev=>changeSuperset(prev,item.id,null,pair.restSec));
  }
  const swapLibrary=[...new Map([...(editing?.library??props.library??props.customization?.library??props.items.map(i=>i.exercise)),...Object.values(swapped).map(o=>o.exercise)].map(e=>[e.id,e])).values()];
  const isCustomSlot=(item:Item)=>props.customSession?.slotIds.includes(item.id)??false;
  async function prepareReplacement(pick:Alternative):Promise<Exercise>{
    const known=swapLibrary.find(e=>e.id===pick.id||(e.name.toLowerCase()===pick.name.toLowerCase()&&e.equipment===pick.equipment&&e.tracking===pick.tracking));
    if(known)return known;
    if(demo)return {id:`sample:${pick.name}`,name:pick.name,equipment:pick.equipment,muscleGroups:pick.muscleGroups,machineSetting:null,perHand:pick.equipment==="dumbbell",warmupEnabled:true,warmupTemplate:null,weightStepKg:2.5,tracking:pick.tracking};
    if(!navigator.onLine)throw new Error("Choose an exercise already in your library while offline.");
    const result=await exerciseIdFor(createClient(),{exerciseId:null,name:pick.name,equipment:pick.equipment,muscleGroups:pick.muscleGroups,tracking:pick.tracking});
    if(result.error||!result.id)throw new Error("Could not prepare the exercise. Please try again.");
    return {id:result.id,name:pick.name,equipment:pick.equipment,muscleGroups:pick.muscleGroups,machineSetting:null,perHand:pick.equipment==="dumbbell",warmupEnabled:true,warmupTemplate:null,weightStepKg:2.5,tracking:pick.tracking};
  }
  // The day's exercises as they are in the plan; extras for today come after.
  const dayItems = items.filter((i) => !isExtraItem(i));
  const home = demo ? "/demo" : "/";
  const router = useRouter();

  const [exercises, setExercises] = useState(props.session);
  const assistedDraftKey = `wt-assisted-inputs-v1:${workoutId}`;
  const [assistedRestored, setAssistedRestored] = useState(false);
  useEffect(() => {
    let active=true;
    async function restore() {
      let saved: SessionExercise[]=[];
      try { const parsed:unknown=JSON.parse(sessionStorage.getItem(assistedDraftKey) ?? "[]"); saved=parseAssistedDraft(parsed); } catch {}
      const ops=demo?[]:await pendingWorkoutOps(workoutId).catch(()=>[]);
      if(!active)return;
      setExercises(prev=>restoreAssistedOps(retainCustomInputs(prev,saved),ops));
      setAssistedRestored(true);
    }
    void restore();
    return ()=>{active=false;};
  }, [assistedDraftKey,workoutId,demo]);
  useEffect(() => {
    if(!assistedRestored)return;
    const assisted=exercises.filter(ex=>[...ex.warmups,...ex.working].some(r=>r.assistanceKg != null || (r.weightKg === null && r.addedKg > 0)));
    try {sessionStorage.setItem(assistedDraftKey,JSON.stringify(assisted.map(ex=>({...ex,warmups:ex.warmups.filter(r=>!r.logged),working:ex.working.filter(r=>!r.logged)}))));} catch {}
  },[exercises,assistedRestored,assistedDraftKey]);
  const skipKey = `wt-skipped-sets-${workoutId}`;
  useEffect(() => {
    try {
      const keys: unknown = JSON.parse(localStorage.getItem(skipKey) ?? "[]");
      if (Array.isArray(keys)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- restore offline workout choices
        setExercises((prev) => prev.map((ex) => ({ ...ex, working: ex.working.map((r) => ({ ...r, skipped: !r.logged && keys.includes(r.key) })) })));
      }
    } catch {}
  }, [skipKey]);
  function skipSet(exIndex: number, row: Row, skip: boolean) {
    if (row.logged || hold?.key === row.key) return;
    skipRows(exIndex, [row.key], skip);
  }
  /** Skips (or restores) several unlogged working sets at once, such as the rest of an exercise. */
  function skipRows(exIndex: number, keys: string[], skip: boolean) {
    const next = exercises.map((ex, i) => i !== exIndex ? ex : { ...ex, working: ex.working.map((r) => keys.includes(r.key) && !r.logged && hold?.key !== r.key ? { ...r, skipped: skip } : r) });
    setExercises(next);
    const pair=pairFor(activePairs,items[exIndex].id);
    if(pair&&skip){
      const a=next[items.findIndex(i=>i.id===pair.first)].working,b=next[items.findIndex(i=>i.id===pair.second)].working;
      const resolved=next[exIndex].working.filter(r=>keys.includes(r.key)&&[...a,...b].some(other=>other.setNo===r.setNo&&other.logged)&&pairRest(pair,a,b,r.setNo)!==null);
      if(resolved.length){setRest({endsAt:secondsFromNow(pair.restSec),total:pair.restSec});beep(REST_START);}
    }
    try { localStorage.setItem(skipKey, JSON.stringify(next.flatMap((ex) => ex.working.filter((r) => r.skipped).map((r) => r.key)))); } catch {}
  }
  const exercisesRef = useRef(exercises);
  useEffect(() => {
    exercisesRef.current = exercises;
  }, [exercises]);
  const [checked, setChecked] = useState<number[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const writing=useRef(new Set<string>());
  const [saveState,setSaveState]=useState<"idle"|"local"|"synced"|"error">("idle");
  const syncFailed=useRef(false);
  const [feelKey, setFeelKey] = useState<string | null>(null);
  // A logged set whose feel the person chose to change; others stay locked.
  const [feelEdit, setFeelEdit] = useState<string | null>(null);
  // The exercise whose empty seat or pin setting is being added (from Options).
  const [seatEditFor, setSeatEditFor] = useState<string | null>(null);
  // The exercise whose tools row (Replace, Rest, Seat, Muscles, Skip) is open.
  const [toolsFor, setToolsFor] = useState<string | null>(null);
  const [rest, setRest] = useState<Rest | null>(null);
  /** A short line in the bottom bar saying how the next set changed after a feel. */
  const [nudge, setNudge] = useState<string | null>(null);
  useEffect(() => {
    if (!nudge) return;
    const t = setTimeout(() => setNudge(null), 4000);
    return () => clearTimeout(t);
  }, [nudge]);
  /** A timed set being held (plank): counts down, then logs the set. */
  const [hold, setHold] = useState<{ exIndex: number; key: string; startedAt: number; endsAt: number; total: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  // Finished while offline: waiting for the outbox to reach the server.
  const [finishedOffline, setFinishedOffline] = useState(false);
  const online = useOnline();
  const pending = usePendingCount(workoutId);

  // Changes the database refused (not retried) are shown, never silent.
  useEffect(
    () => onOutboxFailure((message) => {syncFailed.current=true;setSaveState("error");setError(`A change could not be saved. ${plainError(message, "Refresh the page and check your last sets.")}`);}),
    [],
  );

  // Opened with changes still on the phone from last time: this page was
  // rendered without them, so reload once they have reached the server.
  const reloadAfterSync = useRef(false);
  const [openedAt]=useState(()=>Date.now());
  // Counted once per workout, when it is first opened with nothing logged.
  useEffect(() => {
    if (demo || props.hasLoggedSets) return;
    try {
      const key = `wt-started-${workoutId}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    track("workout_started", { exercises: items.length });
  }, [demo, props.hasLoggedSets, workoutId, items.length]);
  useEffect(() => {
    if (demo) return;
    pendingRestoreCount(workoutId,openedAt)
      .then((n) => {
        if (n > 0) reloadAfterSync.current = true;
      })
      .catch(() => {});
  }, [demo, workoutId,openedAt]);
  useEffect(() => {
    if (pending === 0 && reloadAfterSync.current) {
      reloadAfterSync.current = false;
      window.location.reload();
    }
  }, [pending]);

  // Finished offline: go to History as soon as everything has synced.
  useEffect(() => {
    if (finishedOffline && pending === 0) {
      router.push(`/history/${workoutId}`);
      router.refresh();
    }
  }, [finishedOffline, pending, router, workoutId]);

  /**
   * Applies an edit to the day's exercises (in the plan, or for this workout
   * only), then refreshes the page, which remounts the logger with the new
   * exercises. Queued sets are
   * sent first so nothing lands against a changed day. Needs a connection.
   */
  async function applyEdit(
    // openId: the exercise to open after the remount, such as one just added.
    op: (supabase: ReturnType<typeof createClient>) => PromiseLike<DbResult & { slotChanged?: boolean; openId?: string }>,
    structural = true,
  ): Promise<string | null> {
    if (!editing && !props.customSession) return null;
    if (editLock.current || refreshing) return "An exercise change is already in progress.";
    if (!navigator.onLine) return "You're offline. Changing exercises needs a connection.";
    editLock.current = true;
    setEditBusy("Syncing your sets…");
    try {
      await flush();
      const left = await pendingCount(workoutId);
      if (left > 0) return `${left} ${left === 1 ? "change is" : "changes are"} still syncing. Try again in a moment.`;
      const supabase = createClient();
      setEditBusy("Saving exercise changes…");
      const res = await op(supabase);
      if (res.error) return friendlyError(res.error);
      if (editing && !editing.sessionOnly && (structural || res.slotChanged)) await markCustom(supabase, editing.plan);
      try {
        sessionStorage.setItem(uiKey, JSON.stringify({ rest, openId: res.openId ?? openId, ...(!structural?{retained:exercises}: {}) } satisfies SavedUi));
      } catch {}
      setEditItemId(null);
      setAddingExercise(false);
      startRefresh(() => router.refresh());
      return null;
    } catch {
      return "Could not change the exercise. Check your connection and try again.";
    } finally {
      editLock.current = false;
      setEditBusy(null);
    }
  }

  /** Cancelling runs on the server after every queued set, so it needs a connection. */
  async function readyToCancel(): Promise<string | null> {
    if (!navigator.onLine) return "You're offline. Cancelling needs a connection.";
    await flush();
    const left = await pendingCount(workoutId);
    return left > 0 ? `${left} ${left === 1 ? "change is" : "changes are"} still syncing. Try again in a moment.` : null;
  }
  const [notes, setNotes] = useState<Record<string, ExerciseNote>>(props.notes ?? {});
  const [editingNote, setEditingNote] = useState<string | null>(null);
  // Editing the day: which exercise's sheet is open, or the add picker.
  const [editItemId, setEditItemId] = useState<string | null>(null);
  // "Muscles worked" sheet for one exercise (components/anatomy).
  const [demoOpen, setDemoOpen] = useState<{ name: string; demo: string; groups: string[] } | null>(null);
  const [musclesFor, setMusclesFor] = useState<{ name: string; groups: string[] } | null>(null);
  const [addingExercise, setAddingExercise] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [editBusy, setEditBusy] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const editLock = useRef(false);
  const [addToPlan, setAddToPlan] = useState(false);
  const uiKey = `wt-ui-${workoutId}`;

  // Seat or pin settings changed during this workout, by exercise id.
  const [settings, setSettings] = useState<Record<string, string | null>>({});
  // Exercises started this workout move up, in the order they were started
  // (lib/session.ts workoutOrder): do Pec Deck while the cable is busy and
  // Lateral Raise is next instead of missed. The order only changes when
  // moving between exercises, never under the finger mid-set.
  const startedRef = useRef<number[]>(props.startedIndexes ?? []);
  const [order, setOrder] = useState(() => workoutOrder(props.session.length, props.startedIndexes ?? []));
  // One exercise open at a time; finishing one opens the next unfinished.
  // A fresh start opens only the warm-up; the first exercise opens once it
  // is done, skipped or folded (Aman, 2 Dec).
  const freshStart = props.checklist.length > 0 && !props.session.some((ex) => [...ex.warmups, ...ex.working].some((r) => r.logged));
  const [openId, setOpenId] = useState<string | null>(() => freshStart ? null : nextOpenExercise(order.map((i) => props.session[i])));
  // First-time tips (components/guide): on the open exercise's next set to
  // log, the feel slider once it appears, and the alternate pills (first).
  const openIndex = exercises.findIndex((e) => e.exerciseId === openId);
  const guideRowKey = openIndex >= 0 && viewOf(exercises[openIndex]).working === "rows" ? (exercises[openIndex].working.find((r) => !r.logged && !r.skipped)?.key ?? null) : null;
  useTip("tip:alternates", openIndex >= 0 && Boolean(props.options?.[items[openIndex]?.id]));
  useTip("tip:log-set", guideRowKey !== null && hold === null);
  useTip("tip:feel", feelKey !== null);
  // The warm-up starts open on a fresh workout, everything else closed (Aman, 2 Dec).
  const [warmupOpen, setWarmupOpen] = useState(freshStart);
  // The cool-down opens once every exercise is done.
  const [cooldownOpen, setCooldownOpen] = useState(() => nextOpenExercise(props.session) === null);
  // After an edit the logger remounts; bring back the rest timer and the open exercise.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(uiKey);
      if (!saved) return;
      sessionStorage.removeItem(uiKey);
      const ui = JSON.parse(saved) as SavedUi;
      /* eslint-disable react-hooks/set-state-in-effect -- restoring browser-only state after a remount */
      if (ui.rest && (ui.rest.pausedLeft != null || isFuture(ui.rest.endsAt))) setRest(ui.rest);
      // A finished exercise stays closed (Aman, 6 Dec: adding one reopened a done exercise).
      const reopen = props.session.find(e=>e.exerciseId===ui.openId);
      if (reopen && !isExerciseDone(reopen)) { setOpenId(ui.openId); setWarmupOpen(false); }
      if (ui.retained) setExercises(prev=>retainCustomInputs(prev,ui.retained!));
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      // Nothing saved or storage unavailable.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-time restore after structural remount
  }, [uiKey]);
  const scrollTo = useRef<string | null>(null);
  /** Set after a tick to the logged set's key: bring the next set into view once the screen has updated (Aman, 1 Dec). */
  const scrollToNext = useRef<{ key: string; exact: boolean } | null>(null);
  /**
   * Moving on after an exercise's last set (Aman, 1 Dec): ticking it opens
   * the next unfinished exercise after a few seconds, or a moment after the
   * feel is picked. Unticking or opening another exercise cancels it.
   */
  const advance = useRef<{ exIndex: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  function cancelAdvance() {
    if (advance.current) clearTimeout(advance.current.timer);
    advance.current = null;
  }
  function scheduleAdvance(exIndex: number, ms: number) {
    cancelAdvance();
    const timer = setTimeout(() => {
      advance.current = null;
      const list = exercisesRef.current;
      if (!list[exIndex] || !isExerciseDone(list[exIndex])) return;
      // The next unfinished one in the order shown, with this exercise moved up if it was done early.
      const shown = workoutOrder(list.length, startedRef.current);
      openExercise(nextOpenExercise(shown.map((i) => list[i]), shown.indexOf(exIndex)));
    }, ms);
    advance.current = { exIndex, timer };
  }
  useEffect(() => () => cancelAdvance(), []);

  function openExercise(id: string | null) {
    cancelAdvance();
    setOrder(workoutOrder(exercises.length, startedRef.current));
    scrollTo.current = id;
    setOpenId(id);
    if (id !== null) setWarmupOpen(false);
    if (id === null) {
      setCooldownOpen(true);
      scrollTo.current = "cooldown";
    }
  }

  /** Warm-up done, skipped or folded: close it and open the first unfinished exercise. */
  function finishWarmup() {
    setWarmupOpen(false);
    if (openId !== null || cooldownOpen) return;
    const next = nextOpenExercise(order.map((i) => exercises[i]));
    if (next) openExercise(next);
  }

  // Bring a newly opened exercise to the top, below the sticky header.
  useEffect(() => {
    const target = scrollTo.current;
    if (!target || (target !== openId && !(target === "cooldown" && cooldownOpen))) return;
    scrollTo.current = null;
    const el = document.getElementById(target === "cooldown" ? "cooldown" : `ex-${target}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [openId, cooldownOpen]);

  // After a set is logged, keep the next one in front of the person instead
  // of making them scroll: only moves when it is hidden under the header or
  // the bottom bar. Moving to another exercise scrolls by itself (above).
  useEffect(() => {
    const request = scrollToNext.current;
    if (!request) return;
    scrollToNext.current = null;
    // The next set to log; after an exercise's last set, that set and its feel chips.
    const next = request.exact ? null : nextAction(exercises, order, exercises.findIndex((e) => e.exerciseId === openId), (i) => viewOf(exercises[i]));
    const el = document.getElementById(`set-${next?.kind === "log" ? next.row.key : request.key}`);
    if (!el) return;
    const box = el.getBoundingClientRect();
    const bar = 170;
    if (box.top >= 80 && box.bottom <= window.innerHeight - bar) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollBy({ top: box.top - Math.max(96, (window.innerHeight - bar - box.height) / 2), behavior: reduce ? "auto" : "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when a logged set changes the screen
  }, [exercises]);

  // One clock for the elapsed time and the rest timer; a finished rest
  // beeps and buzzes once and clears. The ref keeps the side effects out of
  // the state updater.
  const restRef = useRef(rest);
  useEffect(() => {
    restRef.current = rest;
  }, [rest]);
  const holdRef = useRef(hold);
  useEffect(() => {
    holdRef.current = hold;
  }, [hold]);
  const finishHoldRef = useRef<(h: NonNullable<typeof hold>) => void>(() => {});
  useEffect(() => {
    const t = setInterval(() => {
      const current = Date.now();
      setNow(current);
      const h = holdRef.current;
      if (h && current >= h.endsAt) {
        holdRef.current = null;
        finishHoldRef.current(h);
      }
      const r = restRef.current;
      if (r && r.pausedLeft == null && current >= r.endsAt) {
        restRef.current = null;
        setRest(null);
        beep(REST_END);
        navigator.vibrate?.([200, 100, 200]);
      }
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // A "workout in progress" notification while the app is in the background.
  useWorkoutNotice({
    workoutId,
    name: props.routineName,
    startedAt: props.startedAt,
    active: !demo && !finishedOffline,
  });
  // A "Rest over" push when rest ends with the phone locked or Repd in the background.
  useRestAlert({ workoutId, rest, active: !demo && !finishedOffline });

  // Keep the screen awake during the workout (spec).
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        lock = await navigator.wakeLock?.request("screen");
      } catch {
        // Not supported or denied: the workout still works.
      }
    };
    const onVisible = () => document.visibilityState === "visible" && request();
    request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, []);

  // General warm-up ticks are a per-device convenience, kept in localStorage.
  const storageKey = `wt-warmup-${workoutId}`;
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return;
      const list = JSON.parse(saved) as number[];
      /* eslint-disable react-hooks/set-state-in-effect -- restoring browser-only state after hydration */
      setChecked(list);
      // Warm-up already ticked off on this device: carry on with the first exercise.
      if (freshStart && list.length >= props.checklist.length) {
        setWarmupOpen(false);
        setOpenId(nextOpenExercise(order.map((i) => props.session[i])));
      }
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      // Storage unavailable: start unticked.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per workout, after hydration
  }, [storageKey]);

  // Cool-down ticks, per device like the warm-up's.
  const [cooled, setCooled] = useState<number[]>([]);
  const cooldownKey = `wt-cooldown-${workoutId}`;
  useEffect(() => {
    try {
      const saved = localStorage.getItem(cooldownKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring browser-only state after hydration
      if (saved) setCooled(JSON.parse(saved));
    } catch {
      // Storage unavailable: start unticked.
    }
  }, [cooldownKey]);

  function toggleCooldown(i: number) {
    setCooled((prev) => {
      const next = prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i];
      try {
        localStorage.setItem(cooldownKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  // Warm-up and cool-down edited during the workout (Aman, 25 Dec). Until the
  // page reloads with the saved lines, they are rebuilt here from the edit.
  const [prepLines, setPrepLines] = useState<{ warmup: string[] | null; cooldown: string[] | null } | null>(null);
  const [prepEditing, setPrepEditing] = useState(false);
  const prepExercises = items.map((i) => ({ name: i.exercise.name, muscleGroups: i.exercise.muscleGroups }));
  const edited = prepLines ? dayPrep(prepExercises, prepLines.warmup, prepLines.cooldown) : null;
  const warmupItems = edited?.warmup ?? props.checklist;
  const cooldownItems = edited?.cooldown ?? props.cooldown;

  async function savePrep(warmup: string[] | null, cooldown: string[] | null): Promise<string | null> {
    if (!demo && props.prep) {
      if (typeof navigator !== "undefined" && !navigator.onLine) return "You're offline. Editing the warm-up needs a connection.";
      const supabase = createClient();
      const { error: err } = props.prep.target.kind === "routine"
        ? await supabase.from("routines").update({ warmup, cooldown }).eq("id", props.prep.target.id)
        : await supabase.from("workout_customizations").update({ warmup, cooldown }).eq("workout_id", props.prep.target.id);
      if (err) return plainError(err.message, "Couldn't save. Check your connection and try again.");
      track("plan_edited", { kind: "day_prep" });
    }
    setPrepLines({ warmup, cooldown });
    // The lines changed, so earlier ticks no longer point at the same steps.
    setChecked([]);
    setCooled([]);
    try {
      localStorage.removeItem(storageKey);
      localStorage.removeItem(cooldownKey);
    } catch {}
    if (!demo) router.refresh();
    return null;
  }

  function toggleChecklist(i: number) {
    const next = checked.includes(i) ? checked.filter((x) => x !== i) : [...checked, i];
    setChecked(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
    if (next.length === warmupItems.length) finishWarmup();
  }

  const updateRow = useCallback((exIndex: number, key: string, patch: Partial<Row>) => {
    setExercises((prev) =>
      prev.map((ex, i) =>
        i !== exIndex
          ? ex
          : {
              ...ex,
              warmups: ex.warmups.map((r) => (r.key === key ? { ...r, ...patch } : r)),
              working: ex.working.map((r) => (r.key === key ? { ...r, ...patch } : r)),
              ...(ex.drops ? { drops: ex.drops.map((r) => (r.key === key ? { ...r, ...patch } : r)) } : {}),
            },
      ),
    );
  }, [setExercises]);

  async function tick(exIndex: number, row: Row) {
    const item = items[exIndex];
    if (item.exercise.loadMode === "assisted" && !assistedRestored) return;
    const modes = canChooseSetMode(item.exercise), mode = modes ? setModeOf(row) : null;
    if (mode) { const problem = setModeProblem(mode, row); if (problem) { setError(problem); return; } }
    if (item.exercise.loadMode === "assisted" && (mode === null || mode !== "weighted") && (!validAssistance(mode === "bodyweight" ? 0 : row.assistanceKg) || row.reps == null || row.reps < 1)) { setError("Enter assistance of zero or more and at least one rep."); return; }
    // Each set keeps its own mode: assisted, bodyweight or weighted (set-mode.ts).
    row = { ...row, ...savedLoad(row, item.exercise) };
    if (!startedRef.current.includes(exIndex)) startedRef.current = [...startedRef.current, exIndex];
    const id = crypto.randomUUID();
    const logged = {
      id,
      exerciseId: item.exercise.id,
      setNo: row.setNo,
      setType: row.setType,
      weightKg: row.weightKg,
      addedKg: row.addedKg,
      reps: row.reps,
      durationSec: row.durationSec ?? null,
      assistanceKg: row.assistanceKg ?? null,
      rpe: null,
    };
    if(writing.current.has(row.key))return;
    writing.current.add(row.key);
    syncFailed.current=false;
    try {
      if(!demo)await enqueue(workoutId,{kind:"insertSet",row:{id,workout_id:workoutId,exercise_id:item.exercise.id,set_no:row.setNo,set_type:row.setType,weight_kg:row.weightKg,added_kg:row.addedKg,reps:row.reps,...(row.durationSec!=null?{duration_sec:row.durationSec}:{}),...(row.assistanceKg!=null?{assistance_kg:row.assistanceKg}:{})}});
    }catch{setError("Could not save on this device. Your input is kept; try again.");writing.current.delete(row.key);return;}
    writing.current.delete(row.key);
    if(!syncFailed.current)setSaveState("local");
    updateRow(exIndex, row.key, { logged });
    // In a superset, stay on this set's feel chips; the pick moves to the other exercise.
    scrollToNext.current = { key: row.key, exact: row.setType === "working" && Boolean(pairFor(activePairs, items[exIndex].id)) };
    // A superset warm-up has no feel to pick, so the tick itself moves to the
    // pair's next warm-up, A1 then A2, then to the first working set.
    const warmPair = row.setType === "warmup" ? pairFor(activePairs, items[exIndex].id) : undefined;
    if (warmPair) {
      const indexOf = (slot: string) => items.findIndex((i) => i.id === slot);
      const offered = (index: number) => {
        const ex = exercises[index];
        if (!ex || viewOf(ex).warmups !== "rows" || ex.working.some((r) => r.logged)) return [];
        return ex.warmups.map((r) => (r.key === row.key ? { ...r, logged } : r));
      };
      const slots = [warmPair.first, warmPair.second];
      const target = pairNextWarmup(
        warmPair,
        Object.fromEntries(slots.map((slot) => [slot, offered(indexOf(slot))])),
        Object.fromEntries(slots.map((slot) => [slot, exercises[indexOf(slot)]?.working ?? []])),
      );
      if (target) scrollToNext.current = { key: target.row.key, exact: true };
    }
    // A drop set after the exercise's last set: move on from here instead.
    if (row.setType === "drop" && exercisesRef.current[exIndex] && isExerciseDone(exercisesRef.current[exIndex])) scheduleAdvance(exIndex, ADVANCE_MS);
    if (row.setType === "working") {
      const list = exercisesRef.current;
      const doneAfter = (i: number) => Boolean(list[i]?.working.every((r) => r.key === row.key || r.logged || r.skipped));
      // In a superset, move on only once both exercises are done.
      const completedPair = pairFor(activePairs, items[exIndex].id);
      const pairDone = !completedPair || [completedPair.first, completedPair.second].every((slot) => doneAfter(items.findIndex((i) => i.id === slot)));
      if (doneAfter(exIndex) && pairDone) scheduleAdvance(exIndex, ADVANCE_MS);
      setWarmupOpen(false);
      setExercises((prev) =>
        prev.map((ex, i) => (i === exIndex ? { ...ex, working: carryWeightForward(ex.working, logged) } : ex)),
      );
    }
    setError(null);
    const pair=pairFor(activePairs,item.id);
    const pairRows=(slot:string)=>exercises[items.findIndex(i=>i.id===slot)]?.working.map(r=>r.key===row.key?{...r,logged}:r)??[];
    const restSec = row.setType === "warmup" ? WARMUP_REST_SEC : pair ? pairRest(pair,pairRows(pair.first),pairRows(pair.second),row.setNo) : (item.restSec ?? props.defaultRestSec);
    setRest(restSec===null?null:{ endsAt: secondsFromNow(restSec), total: restSec });
    if(restSec!==null)beep(REST_START);
    if (row.setType === "working") setFeelKey(row.key);
    if (demo) return;
    track("set_logged", { set_type: row.setType });

    void flush().then(async()=>{if(!syncFailed.current&&await pendingCount(workoutId)===0)setSaveState("synced");});
  }

  // A finished hold logs its set with the full time; the latest row is read
  // from state so a time changed during the hold is not lost.
  useEffect(() => {
    finishHoldRef.current = (h) => {
      setHold(null);
      beep(REST_END);
      navigator.vibrate?.([200, 100, 200]);
      const ex = exercisesRef.current[h.exIndex];
      const row = [...(ex?.warmups ?? []), ...(ex?.working ?? [])].find((r) => r.key === h.key);
      if (row && !row.logged) void tick(h.exIndex, { ...row, durationSec: h.total });
    };
  });

  function startHold(exIndex: number, row: Row) {
    const total = row.durationSec ?? items[exIndex].targetReps;
    const endsAt = secondsFromNow(total);
    setRest(null);
    beep(REST_START);
    setHold({ exIndex, key: row.key, startedAt: endsAt - total * 1000, endsAt, total });
  }

  /** Stopped early: the time actually held goes in the set, ready to log. */
  function stopHold() {
    const h = holdRef.current;
    if (!h) return;
    setHold(null);
    const held = Math.max(1, Math.round(h.total - (h.endsAt - secondsFromNow(0)) / 1000));
    updateRow(h.exIndex, h.key, { durationSec: held, repsEdited: true });
  }

  /** Adds a drop set under a logged working set, prefilled lighter (Aman, 1 Dec). */
  function addDrop(exIndex: number, parent: Row) {
    const ex = exercises[exIndex];
    if (!ex || !parent.logged) return;
    cancelAdvance();
    const row = nextDropRow(ex.exerciseId, parent, ex.drops ?? [], items[exIndex].exercise.weightStepKg);
    setExercises((prev) => prev.map((e, i) => (i === exIndex ? { ...e, drops: [...(e.drops ?? []), row] } : e)));
    scrollToNext.current = { key: row.key, exact: true };
    track("drop_set_added");
  }

  /** Removes a drop set that was added but not logged. */
  function removeDrop(exIndex: number, key: string) {
    setExercises((prev) => prev.map((e, i) => (i === exIndex ? { ...e, drops: (e.drops ?? []).filter((r) => r.key !== key || r.logged) } : e)));
  }

  async function untick(exIndex: number, row: Row) {
    if (!row.logged) return;
    const logged = row.logged;
    if (advance.current?.exIndex === exIndex) cancelAdvance();
    updateRow(exIndex, row.key, { logged: null });
    setLockHint(null);
    if (demo) return;
    await enqueue(workoutId, { kind: "deleteSet", id: logged.id, deletedAt: new Date().toISOString() });
  }

  /**
   * Does this slot as another of its options today. Not once a set is
   * logged on it (untick first), so sets never land on the wrong exercise.
   */
  function switchOption(exIndex: number, slotId: string, exerciseId: string) {
    const current = exercises[exIndex];
    const option = props.options?.[slotId]?.find((o) => o.exercise.id === exerciseId);
    if (!option || !current || current.exerciseId === exerciseId) return;
    // Added separately today: switching would show it twice and mix up its sets.
    if (exercises.some((e, i) => i !== exIndex && e.exerciseId === exerciseId)) {
      setError(`${option.exercise.name} is already in this workout. Log it there.`);
      return;
    }
    if ([...current.warmups, ...current.working].some((r) => r.logged)) {
      setLockHint(slotId);
      return;
    }
    if (hold?.exIndex === exIndex) setHold(null);
    setLockHint(null);
    setSwapped(prev=>{const next={...prev};delete next[slotId];return next;});
    if(!demo)saveAdjustment(workoutId,slotId,{exerciseId});
    setChoice((c) => ({ ...c, [slotId]: exerciseId }));
    setExercises((prev) => prev.map((e, i) => (i === exIndex ? option.session : e)));
    setOpenId((id) => (id === current.exerciseId ? exerciseId : id));
    if (!demo) saveChoice(workoutId, slotId, exerciseId);
    track("alternate_switched", { options: props.options?.[slotId]?.length ?? 0 });
  }

  /** How the set felt, as an RPE from the slider; the next set follows the nearest feel. */
  async function setFeel(exIndex: number, row: Row, rpe: number) {
    if (!row.logged) return;
    const feel = feelFromRpe(rpe) ?? "good";
    updateRow(exIndex, row.key, { logged: { ...row.logged, rpe } });
    setFeelKey(null);

    // Tweak the next unticked working set from how this one felt.
    const ex = exercises[exIndex];
    const next = ex.working.find((r) => r.setNo > row.setNo && !r.logged && !r.skipped);
    // In a superset, a pick moves the screen to the next set of the pair,
    // A1 then A2 then back (Aman, 1 Dec).
    const ratedPair = row.setType === "working" ? pairFor(activePairs, items[exIndex].id) : undefined;
    if (ratedPair) {
      const target = pairNextRow(ratedPair, Object.fromEntries(items.map((i, index) => [i.id, exercises[index]?.working ?? []])));
      if (target) scrollToNext.current = { key: target.row.key, exact: true };
    }
    // Rated the last set while the move on is pending: move on a moment
    // after the pick, so the choice is seen first.
    if (isExerciseDone(ex) && advance.current?.exIndex === exIndex) scheduleAdvance(exIndex, FEEL_SETTLE_MS);
    if (next && row.assistanceKg != null && next.assistanceKg === row.assistanceKg && !next.weightEdited && !next.repsEdited && feel === "easy" && (row.logged.reps ?? 0) >= items[exIndex].targetReps) {
      const assistanceKg = Math.max(0, Math.round((row.assistanceKg - items[exIndex].exercise.weightStepKg) * 100) / 100);
      updateRow(exIndex,next.key,{assistanceKg,reps:assistanceKg === 0 && row.assistanceKg === 0 ? (next.reps ?? 0)+1 : next.reps});
    }
    if (next && row.assistanceKg == null && next.assistanceKg == null) {
      const planned = { weightKg: next.weightKg, reps: next.reps ?? items[exIndex].targetReps };
      const adjusted = adjustNextSet({
        done: { weightKg: row.logged.weightKg, reps: row.logged.reps, addedKg: row.logged.addedKg },
        planned,
        targetReps: items[exIndex].targetReps,
        feel,
        equipment: items[exIndex].exercise.equipment,
        weightStepKg: items[exIndex].exercise.weightStepKg,
      });
      // A step up takes any add-on off (stepUp); otherwise the add-on stays.
      const addOn = adjusted.addedKg !== undefined ? { addedKg: adjusted.addedKg } : {};
      if (adjusted.weightKg !== planned.weightKg || adjusted.reps !== planned.reps) {
        updateRow(exIndex, next.key, { weightKg: adjusted.weightKg, reps: adjusted.reps, ...addOn });
        setNudge(`Set ${next.label} now ${formatSet({ weightKg: adjusted.weightKg, addedKg: adjusted.addedKg ?? next.addedKg, reps: adjusted.reps }, units)}, felt ${FEEL_LABEL[feel].toLowerCase()}`);
        // Later sets not changed by hand follow, so set 3 does not lag behind set 2.
        if (adjusted.weightKg !== planned.weightKg) {
          for (const r of ex.working) {
            if (r.setNo > next.setNo && !r.logged && !r.weightEdited && !r.repsEdited) {
              updateRow(exIndex, r.key, { weightKg: adjusted.weightKg, reps: adjusted.reps, ...addOn });
            }
          }
        }
      }
    }

    if (demo) return;
    await enqueue(workoutId, { kind: "setRpe", id: row.logged.id, rpe });
  }

  /**
   * Sets the exercise's seat or pin setting (empty clears it). It belongs
   * to the exercise, so it shows in every plan and every later workout.
   */
  async function saveSetting(exerciseId: string, value: string): Promise<boolean> {
    const setting = value.trim().slice(0, 20) || null;
    setError(null);
    if (!demo) await enqueue(workoutId, { kind: "setSetting", exerciseId, setting });
    setSettings((prev) => ({ ...prev, [exerciseId]: setting }));
    return true;
  }

  /** Saves, changes or (with empty text) removes an exercise's note. */
  async function saveNote(exerciseId: string, text: string): Promise<boolean> {
    const note = text.trim().slice(0, NOTE_MAX);
    const existing = notes[exerciseId];
    const put = (n: ExerciseNote | null) =>
      setNotes((prev) => {
        const next = { ...prev };
        if (n) next[exerciseId] = n;
        else delete next[exerciseId];
        return next;
      });
    setError(null);
    if (demo) {
      put(note ? { id: existing?.id ?? crypto.randomUUID(), note } : null);
      return true;
    }
    if (!note) {
      if (!existing) return true;
      await enqueue(workoutId, { kind: "deleteNote", id: existing.id });
      put(null);
      return true;
    }
    if (existing) {
      await enqueue(workoutId, { kind: "updateNote", id: existing.id, note });
      put({ ...existing, note });
      return true;
    }
    const id = crypto.randomUUID();
    await enqueue(workoutId, { kind: "insertNote", row: { id, workout_id: workoutId, exercise_id: exerciseId, note } });
    put({ id, note });
    return true;
  }

  function addSet(exIndex: number) {
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIndex) return ex;
        const last = ex.working[ex.working.length - 1];
        const no = (last?.setNo ?? 0) + 1;
        return {
          ...ex,
          working: [
            ...ex.working,
            {
              key: `${ex.exerciseId}-s${no}`,
              setType: "working",
              setNo: no,
              label: String(no),
              weightKg: last?.weightKg ?? null,
              assistanceKg: last?.assistanceKg ?? (items[i].exercise.loadMode === "assisted" ? items[i].exercise.defaultAssistanceKg ?? 0 : null),
              addedKg: last?.addedKg ?? 0,
              reps: last?.reps ?? items[i].targetReps,
              logged: null,
            },
          ],
        };
      }),
    );
  }

  /** "Add warm-up": a lighter set before the working sets, on any exercise. */
  function addWarmup(exIndex: number) {
    const { exercise, targetReps } = items[exIndex];
    const timed = exercise.tracking === "time";
    setSkipped((s) => s.filter((id) => id !== exercise.id));
    setExercises((prev) =>
      prev.map((ex, i) =>
        i !== exIndex
          ? ex
          : {
              ...ex,
              warmups: [
                ...ex.warmups,
                timed
                  ? {
                      ...nextWarmupRow(ex.exerciseId, ex.warmups, [], { targetReps, equipment: "bodyweight" }),
                      reps: null,
                      // A shorter hold to warm up: half the first set's time.
                      durationSec: Math.max(5, Math.round((ex.working[0]?.durationSec ?? targetReps) / 2)),
                    }
                  : nextWarmupRow(ex.exerciseId, ex.warmups, ex.working, {
                      targetReps,
                      equipment: exercise.equipment,
                      weightStepKg: exercise.weightStepKg,
                    }),
              ],
            },
      ),
    );
    track("warmup_set_added");
  }

  const allRows = exercises.flatMap((ex) => [...(skipped.includes(ex.exerciseId) ? [] : ex.warmups), ...ex.working.filter((r) => !r.skipped || r.logged)]);
  const doneCount = allRows.filter((r) => r.logged).length;
  const anyLogged = props.hasLoggedSets || doneCount > 0;
  const elapsed = Math.max(0, Math.floor((now - new Date(props.startedAt).getTime()) / 1000));
  const exercisesDone = exercises.filter(isExerciseDone).length;

  if (finishedOffline) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
        <CloudOff className="size-10 text-primary" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold">Workout finished</h1>
        <p className="mt-2 text-muted-foreground" aria-live="polite">
          Saved on this phone.{" "}
          {pending > 0
            ? `${pending} ${pending === 1 ? "change" : "changes"} will sync when you're back online. Keep the app open or reopen it later.`
            : "Syncing now…"}
        </p>
      </main>
    );
  }

  const editIndex = dayItems.findIndex((i) => i.id === editItemId);
  // Up and Down follow the order on screen: started exercises stay at the top (lib/session.ts workoutMove).
  const startedIds = new Set(items.filter((_, i) => exercises[i] && [...exercises[i].warmups, ...exercises[i].working].some((r) => r.logged)).map((i) => i.id));
  const moveTo = (dir: -1 | 1) => editItemId ? workoutMove(dayItems.map((i) => i.id), startedIds, editItemId, dir) : null;
  // Always edit the plan slot, including its own exercise and alternates.
  const editItem = editing?.slots.find((i) => i.id === editItemId);

  return (
    <div className="min-h-dvh pb-[calc(11rem+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-30 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center gap-2 px-2 py-2">
          <Button
            asChild
            variant="ghost"
            size="icon"
            aria-label={demo ? "Back to the demo" : "Back to Today (workout stays open)"}
          >
            <Link href={home}>
              <ChevronLeft />
            </Link>
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold">{props.routineName}</h1>
            {/* The elapsed time can differ by a second between server and phone. */}
            <p className="text-xs text-muted-foreground tabular-nums" suppressHydrationWarning>
              {clock(elapsed)} · {exercisesDone} of {exercises.length} exercises done
              {!demo && (pending > 0 || !online) && (
                <span className="text-primary" aria-live="polite">
                  {" · "}
                  {!online ? "Offline" : "Syncing"}
                  {pending > 0 && `, ${pending} waiting`}
                </span>
              )}
            </p>
          </div>
        </div>
        <Segments done={exercisesDone} total={exercises.length} className="mx-auto max-w-lg px-4 pb-2" label={`${exercisesDone} of ${exercises.length} exercises done, ${doneCount} of ${allRows.length} sets`} />
      </header>

      <main inert={Boolean(editBusy)||refreshing} aria-busy={Boolean(editBusy)||refreshing} className="mx-auto max-w-lg space-y-4 px-4 pt-4">
        {!demo&&props.customization&&<Button variant="secondary" className="h-auto min-h-11 w-full whitespace-normal py-3" aria-label="Customize workout" onClick={()=>{customRequest.current=null;setAdaptOpen(true);}}><Sparkles className="size-4 shrink-0" aria-hidden /><span className="min-w-0 text-left"><span className="block">Customize workout</span><span className="mt-0.5 block text-xs font-normal text-muted-foreground">Different equipment, focus or time · Review first</span></span></Button>}
        {demo && (
          <p className="rounded-xl border border-primary/40 bg-accent/40 p-3 text-sm">
            Demo workout with sample numbers. Tick sets, pick how they felt and watch the next set adjust.
            Nothing is saved.
          </p>
        )}
        {saveState!=="idle"&&<p role="status" className="text-xs text-muted-foreground">{saveState==="error"?"A save needs attention":saveState==="synced"?"Synced":pending>0?"Saved on this device · waiting to sync":"Saved on this device"}</p>}
        {!demo&&props.supersetState&&!props.supersetState.available&&<p role="status" className="rounded-xl border p-3 text-sm text-muted-foreground">Superset settings could not be loaded. Logging is available; refresh when connected to restore pairing and rest guidance.</p>}
        {error && (
          <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
            {error}
          </p>
        )}

        <ChecklistCard
          title="Warm-up"
          icon={<Flame className="size-4 text-muted-foreground" aria-hidden />}
          onEdit={() => setPrepEditing(true)}
          items={renameWarmupItems(warmupItems, items.map((item, i) => ({
            current: item.exercise.name,
            others: [props.items[i]?.exercise.name ?? "", ...(props.options?.[item.id] ?? []).map((o) => o.exercise.name)],
          })))}
          checked={checked}
          onToggle={toggleChecklist}
          open={warmupOpen}
          onOpenChange={(o) => (o ? setWarmupOpen(true) : finishWarmup())}
          onSkip={finishWarmup}
          // The next step after the warm-up, named, so a fresh screen says where to start (design review, 25 Dec).
          skipLabel={(() => {
            if (openId !== null || cooldownOpen) return undefined;
            const id = nextOpenExercise(order.map((i) => exercises[i]));
            const name = items.find((_, i) => exercises[i]?.exerciseId === id)?.exercise.name;
            return name ? `Start ${name}` : undefined;
          })()}
          footer={
            items[0] && exercises[0]?.warmups.length > 0
            && items[0].exercise.loadMode === "assisted"
              ? "Edit warm-up assistance below. More assistance makes the movement easier."
              : undefined
          }
        />

        {supersetOrder(order,items.map(i=>i.id),activePairs).map((exIndex, position) => {
          const ex = exercises[exIndex];
          const number = String(position + 1).padStart(2, "0");
          if (!ex) return null;
          const item = items[exIndex];
          const pr = props.prs[item.exercise.id];
          const setting = ex.exerciseId in settings ? settings[ex.exerciseId] : item.exercise.machineSetting;
          const workingDone = isExerciseDone(ex);
          const showWarmups = ex.warmups.length > 0 && !skipped.includes(ex.exerciseId);
          const view = viewOf(ex);
          const pair=pairFor(activePairs,item.id);
          const pairedOpen=pair&&items.some(i=>(i.id===pair.first||i.id===pair.second)&&i.exercise.id===openId);
          const open = openId === ex.exerciseId || Boolean(pairedOpen);
          const pairLabel=supersetLabel(activePairs,item.id);
          const pairNextId=pair?pairNext(pair,Object.fromEntries(items.map((i,index)=>[i.id,exercises[index]?.working??[]]))):null;
          const pairNextItem=items.find(i=>i.id===pairNextId);
          // A pair reads as one block: a neutral bar down the left of both cards and a tight gap between them.
          const pairClass=pair?cn("border-l-4 border-l-foreground/25",pair.second===item.id&&"mt-1.5!"):undefined;
          if (!open) {
            const loggedCount = ex.working.filter((r) => r.logged).length;
            return (
              <section
                key={ex.exerciseId}
                id={`ex-${ex.exerciseId}`}
                className={cn("relative scroll-mt-20 overflow-hidden rounded-2xl border bg-card", workingDone && "bg-card/50", pairClass)}
              >
                {/* Superset cards carry their A1/A2 badge instead, so one numbering per card. */}
                {!pairLabel && <GhostNumber value={number} />}
                <h2 className="relative">
                  <button
                    type="button"
                    onClick={() => openExercise(ex.exerciseId)}
                    aria-expanded={false}
                    className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className={cn("flex items-center gap-1.5 font-semibold", workingDone && "text-muted-foreground")}>
                        <span className={cn("truncate", workingDone && "line-through decoration-muted-foreground/60")}>{item.exercise.name}</span>{pairLabel&&<Badge variant="outline">{pairLabel}</Badge>}
                        {props.options?.[item.id] && (
                          <ArrowLeftRight className="size-3.5 shrink-0 text-muted-foreground" aria-label="Has alternates" />
                        )}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground tabular-nums">
                        {loggedCount} of {ex.working.length} sets
                        {!workingDone && (ex.last.length ? ` · Last ${formatSets(ex.last, units)}` : ` · ${formatTarget(item.targetSets, item.targetReps, item.exercise.tracking)}`)}
                      </span>
                    </span>
                    {notes[ex.exerciseId] && (
                      <StickyNote className="size-4 shrink-0 text-muted-foreground" aria-label="Has a note" />
                    )}
                    {workingDone ? (
                      <Check className="size-5 shrink-0 text-success" aria-label="Done" />
                    ) : (
                      <ChevronDown className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                    )}
                  </button>
                </h2>
              </section>
            );
          }
          const loggedWorking = ex.working.filter((r) => r.logged).length;
          return (
            <section
              key={ex.exerciseId}
              id={`ex-${ex.exerciseId}`}
              className={cn("scroll-mt-20 rounded-2xl border border-foreground/15 bg-card", pairClass)}
            >
              <div className="px-4 pt-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold leading-snug">{item.exercise.name}</h2>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                      <span>{exerciseMeta({ target: formatTarget(item.targetSets, item.targetReps, item.exercise.tracking), perHand: item.exercise.perHand, extra: isExtraItem(item) }).join(" · ")}</span>
                      {setting && <><span aria-hidden>·</span><SettingBadge plain value={setting} onSave={v=>saveSetting(ex.exerciseId,v)}/></>}
                      {!swapped[item.id] && props.options?.[item.id] && <><span aria-hidden>·</span>
                        <OptionChips
                        options={props.options[item.id]}
                        activeId={item.exercise.id}
                        onPick={(exerciseId) => switchOption(exIndex, item.id, exerciseId)}
                        lockedHint={lockHint === item.id ? `Sets are logged on ${item.exercise.name}. Untick them to switch.` : null}
                      />
                      </>}
                    </div>
                    {!setting && seatEditFor === ex.exerciseId && <SettingBadge value={null} startEditing onClose={() => setSeatEditFor(null)} onSave={async (v) => { const ok = await saveSetting(ex.exerciseId, v); if (ok) setSeatEditFor(null); return ok; }}/>}
                  </div>
                  {workingDone && <Check className="mt-2.5 size-6 text-success" aria-label="Exercise done" />}
                  {editing && !editing.sessionOnly && !isExtraItem(item) && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="-mt-1 shrink-0 text-muted-foreground"
                      onClick={() => setEditItemId(item.id)}
                      aria-label={`Edit ${item.exercise.name}`}
                    >
                      <Pencil />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn("-mt-1 shrink-0 text-muted-foreground", toolsFor === ex.exerciseId && "bg-muted text-foreground")}
                    onClick={() => setToolsFor((t) => (t === ex.exerciseId ? null : ex.exerciseId))}
                    aria-expanded={toolsFor === ex.exerciseId}
                    aria-label={`More for ${item.exercise.name}: warm-up set, note, replace, rest, muscles`}
                  >
                    <MoreHorizontal />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="-mr-2 -mt-1 shrink-0 text-muted-foreground"
                    onClick={() => setOpenId(null)}
                    aria-expanded
                    aria-label={`Collapse ${item.exercise.name}`}
                  >
                    <ChevronUp />
                  </Button>
                </div>
                <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                  <dl className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl bg-muted/60">
                    <div className="min-w-0 px-3 py-2">
                      <dt className="text-xs uppercase tracking-wide">Sets</dt>
                      <dd className="mt-0.5 text-base font-semibold text-foreground tabular-nums">{loggedWorking}<span className="text-xs font-normal text-muted-foreground">/{ex.working.length}</span></dd>
                      <dd><Segments done={loggedWorking} total={ex.working.length} className="mt-1.5" /></dd>
                    </div>
                    <StatCell label="Last" text={lastStat(ex.last, units)} />
                    <StatCell label="PR" icon={<Trophy className="size-3 text-primary" aria-hidden />} text={pr ? formatSet(pr, units) : null} />
                  </dl>
                  {ex.last.length === 0 && !pr && <p className="pt-1">First time: log what you do and it becomes your starting point</p>}
                  {(() => {
                    // Why the sets are filled in as they are, until the first one is logged or a weight is changed by hand.
                    if (workingDone || ex.working.some((r) => r.logged || r.weightEdited)) return null;
                    const loads = ex.last.flatMap((s) => (s.weightKg === null ? [] : [s.weightKg + s.addedKg]));
                    const note = aimNote(ex.aim, loads.length ? Math.max(...loads) : null, item.targetReps, (kg) => `${fromKg(kg, units)} ${units}`);
                    return note && <p className="flex gap-1.5 pt-1"><TrendingUp className="mt-0.5 size-3 shrink-0" aria-hidden /><span>{note}</span></p>;
                  })()}
                  {item.exercise.equipment === "bodyweight" && item.exercise.tracking !== "time" && !props.bodyWeightKg && (
                    <p>Log your body weight on Today to count it as this exercise&apos;s load</p>
                  )}
                  {(() => {
                    // Always one tap away in the card, not behind ⋯ (Aman, 25 Dec).
                    const found = demoFor(item.exercise.name, item.exercise.equipment);
                    return found && (
                      // A real button, so it reads as something to tap (Aman, 25 Dec).
                      <Button variant="tonal" className="my-1.5 w-full justify-start px-4" onClick={() => { track("exercise_demo_opened", { from: "workout", demo: found }); setDemoOpen({ name: item.exercise.name, demo: found, groups: item.exercise.muscleGroups }); }} aria-label={`How to do ${item.exercise.name}`}>
                        <CirclePlay aria-hidden />
                        <span className="whitespace-nowrap font-semibold">How to do it</span>
                        <span className="hidden truncate font-normal text-muted-foreground min-[360px]:inline">Pictures and steps</span>
                        <ChevronRight className="ml-auto" aria-hidden />
                      </Button>
                    );
                  })()}
                  {item.exercise.equipment === "barbell" && (() => {
                    const row = ex.working.find((r) => !r.logged && !r.skipped && r.weightKg !== null) ?? ex.working.find((r) => r.weightKg !== null);
                    if (!row || row.weightKg === null) return null;
                    const total = fromKg(row.weightKg + row.addedKg, units);
                    const plates = platesPerSide(total, bar.value, units);
                    return (
                      <button type="button" className="-my-2 flex min-h-11 w-full items-center gap-1.5 text-left" onClick={() => { setPlatesFor(total); track("plates_opened"); }} aria-label={`Plates per side for ${total} ${units}`}>
                        <Disc className="size-3 shrink-0" aria-hidden />
                        <span>Plates a side for {total} {units}: <span className="text-foreground">{plates.belowBar ? "lighter than the bar" : platesText(plates.perSide)}</span></span>
                      </button>
                    );
                  })()}
                  {props.stalls?.[ex.exerciseId] && !stallDone.includes(ex.exerciseId) && !ex.working.some((r) => r.logged) && (() => {
                    const step = stepKg(item.exercise.equipment, item.exercise.weightStepKg);
                    const top = Math.max(0, ...ex.working.map((r) => r.weightKg ?? 0));
                    const lighter = step !== null && top > step ? deloadWeight(top, step) : null;
                    return (
                      <div className="mt-2 rounded-xl border border-border bg-muted/40 p-3 text-sm" role="note">
                        <p className="font-medium text-foreground">No new best in {props.stalls[ex.exerciseId]} sessions</p>
                        <p className="mt-1 text-xs">Your estimated max has stayed flat. A lighter day, about 10% less, or a different exercise for a few weeks often gets it moving again.</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {lighter !== null && <Button variant="secondary" className="min-h-11" onClick={() => {
                            setExercises((prev) => prev.map((e, i) => i !== exIndex ? e : { ...e, working: e.working.map((r) => r.logged || r.skipped || r.weightKg === null ? r : { ...r, weightKg: lighter, addedKg: 0, weightEdited: true }) }));
                            setStallDone((d) => [...d, ex.exerciseId]);
                            track("stall_hint_used", { action: "lighter" });
                          }}>Go lighter: {fromKg(lighter, units)} {units}</Button>}
                          {!demo && <Button variant="ghost" className="min-h-11" onClick={() => { setSwapIndex(exIndex); track("stall_hint_used", { action: "swap" }); }}>Swap exercise</Button>}
                          <Button variant="ghost" className="min-h-11 text-muted-foreground" onClick={() => { setStallDone((d) => [...d, ex.exerciseId]); track("stall_hint_used", { action: "dismiss" }); }}>Not now</Button>
                        </div>
                      </div>
                    );
                  })()}
                  {props.lastNotes?.[ex.exerciseId] && (
                    <p className="flex gap-1.5">
                      <StickyNote className="mt-0.5 size-3 shrink-0" aria-hidden />
                      <span className={MASK}>Last note: {props.lastNotes[ex.exerciseId]}</span>
                    </p>
                  )}
                </div>
                {pair&&<div className="mt-3 rounded-xl border bg-muted/40 p-3 text-sm">
                  <p className="font-medium text-foreground">Superset {pairLabel} · Rest after pair {clock(pair.restSec)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">With {items.find(i=>i.id===(pair.first===item.id?pair.second:pair.first))?.exercise.name}</p>
                  {pairNextItem&&pairNextItem.id!==item.id&&<Button variant="ghost" className="mt-1 min-h-11 w-full justify-start px-0" onClick={()=>openExercise(pairNextItem.exercise.id)}>Next: {supersetLabel(activePairs,pairNextItem.id)} · {pairNextItem.exercise.name}</Button>}
                </div>}
                {toolsFor === ex.exerciseId && <div className="mt-3">
                    <div className="mb-2 grid grid-cols-4 gap-1.5">
                      <ActionTile icon={<Flame />} label="Warm-up set" onClick={() => { addWarmup(exIndex); setWarmupsShown((w) => [...w, ex.exerciseId]); }} ariaLabel={`Add a warm-up set to ${item.exercise.name}`} />
                      <ActionTile icon={<StickyNote />} label={notes[ex.exerciseId] ? "Edit note" : "Note"} onClick={() => setEditingNote(ex.exerciseId)} ariaLabel={`${notes[ex.exerciseId] ? "Edit the" : "Add a"} note for ${item.exercise.name}`} />
                      <ActionTile icon={<ArrowLeftRight />} label="Replace" onClick={()=>setSwapIndex(exIndex)} ariaLabel={`Replace exercise ${item.exercise.name}`} />
                      {pairingAvailable&&<ActionTile icon={<ArrowLeftRight />} label="Superset" onClick={()=>setPairSlot(item.id)} ariaLabel={`${pair?"Edit superset":"Pair as superset"} for ${item.exercise.name}`} />}
                      <ActionTile icon={<Timer />} label={pair?"Pair rest":`Rest ${clock(item.restSec ?? props.defaultRestSec)}`} onClick={()=>pair?setPairSlot(item.id):setRestIndex(exIndex)} ariaLabel={`Rest timer for ${item.exercise.name}, ${clock(pair?.restSec??item.restSec ?? props.defaultRestSec)}`} />
                      {!setting && showSettingChip(null, item.exercise.equipment) && (
                        <ActionTile icon={<Armchair />} label="Seat" onClick={() => setSeatEditFor(ex.exerciseId)} ariaLabel={`Add a seat or pin setting for ${item.exercise.name}`} />
                      )}
                      {item.exercise.muscleGroups.length > 0 && (
                        <ActionTile icon={<PersonStanding />} label="Muscles" onClick={() => setMusclesFor({ name: item.exercise.name, groups: item.exercise.muscleGroups })} ariaLabel={`Muscles worked by ${item.exercise.name}`} />
                      )}
                      {/* Only for an exercise with no history yet; later records go through the plan's exercise sheet. */}
                      {!demo && item.exercise.tracking !== "time" && !pr && ex.last.length === 0 && (
                        <ActionTile icon={<Trophy />} label="Add record" onClick={() => setRecordFor(item.exercise.id)} ariaLabel={`Add a previous record for ${item.exercise.name}`} />
                      )}
                    </div>
                    {ex.working.some((r) => !r.logged && !r.skipped) && (
                      <Button variant="ghost" className="-ml-2 px-2 text-muted-foreground" onClick={() => skipRows(exIndex, ex.working.filter((r) => !r.logged && !r.skipped).map((r) => r.key), true)}>
                        <SkipForward /> Skip remaining sets
                      </Button>
                    )}
                    {(editing || props.customSession) && isExtraItem(item) && (
                      <div className="-ml-2 mt-1 flex flex-wrap">
                        {editing && !editing.sessionOnly && <Button
                          variant="ghost"
                          className="px-2 text-primary"
                          onClick={async () => {
                            const err = await applyEdit(async (s) => {
                              const res = await addExercise(
                                s,
                                editing.routineId,
                                dayItems,
                                { exerciseId: item.exercise.id, name: item.exercise.name, equipment: item.exercise.equipment },
                                { sets: item.targetSets, reps: item.targetReps, restSec: item.restSec },
                              );
                              if (!res.error) {await clearExtraPair(item);removeExtra(workoutId, item.exercise.id);}
                              return res;
                            });
                            if (err) setError(err);
                          }}
                        >
                          <Plus /> Add to {props.routineName}
                        </Button>}
                        {![...ex.warmups, ...ex.working].some((r) => r.logged) && (
                          <Button
                            variant="ghost"
                            className="px-2 text-muted-foreground"
                            onClick={async () => {
                              const err = await applyEdit(async (s) => {
                                await clearExtraPair(item);
                                removeExtra(workoutId, item.exercise.id);
                                if(isCustomSlot(item))return s.rpc("remove_custom_workout_exercise",{p_workout:workoutId,p_slot:item.id});
                                return { error: null };
                              }, false);
                              if (err) setError(err);
                            }}
                          >
                            <X /> Remove
                          </Button>
                        )}
                      </div>
                    )}
                </div>}
              </div>

              {view.warmups === "line" ? (
                <WarmupLine rows={ex.warmups} units={units} onOpen={() => { setWarmupsShown((w) => [...w, ex.exerciseId]); setWarmupsHidden((w) => w.filter((id) => id !== ex.exerciseId)); }} onTick={(row) => tick(exIndex, row)} />
              ) : view.warmups === "rows" && (
                <div className="mt-3 border-t border-dashed px-2 pb-1" role="group" aria-label="Warm-up sets">
                  <button type="button" onClick={() => { setWarmupsShown((w) => w.filter((id) => id !== ex.exerciseId)); setWarmupsHidden((w) => [...w, ex.exerciseId]); }} className="flex min-h-11 w-full items-center justify-between gap-2 px-2 text-left" aria-expanded>
                    <span className="flex items-center gap-2 text-sm text-muted-foreground"><Flame className="size-4" aria-hidden />Warm-up sets</span>
                    <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">{ex.warmups.filter(r=>r.logged).length} of {ex.warmups.length} logged<ChevronUp className="size-4" aria-hidden /></span>
                  </button>
                  {ex.warmups.map((row) => (
                    <div key={row.key} id={`set-${row.key}`} className="scroll-mt-24 scroll-mb-40">
                    <SetRow
                      row={row}
                      assistedTracking={item.exercise.loadMode === "assisted"}
                      modes={canChooseSetMode(item.exercise)}
                      units={units}
                      perHand={item.exercise.perHand}
                      warmup
                      onMore={canChooseSetMode(item.exercise) ? () => setSetMenu({ exIndex, key: row.key }) : undefined}
                      timed={item.exercise.tracking === "time"}
                      holdLeft={hold?.key === row.key ? Math.max(0, Math.ceil((hold.endsAt - now) / 1000)) : null}
                      onHoldStart={hold ? undefined : () => startHold(exIndex, row)}
                      onHoldStop={stopHold}
                      onChange={(patch) => updateRow(exIndex, row.key, patch)}
                      onTick={() => tick(exIndex, row)}
                      onUntick={() => untick(exIndex, row)}
                    />
                    </div>
                  ))}
                  {ex.warmups.some((r) => !r.logged) && (
                    <button
                      type="button"
                      onClick={() => setSkipped((s) => [...s, ex.exerciseId])}
                      className="min-h-11 px-2 text-xs text-muted-foreground underline underline-offset-4"
                    >
                      Skip warm-up sets
                    </button>
                  )}
                </div>
              )}

              <div className={cn("border-t px-2", !showWarmups && "mt-3")} role="group" aria-label="Working sets">
                <>
                {(() => {
                  // One line for the add-on instead of a field under every set.
                  const open = ex.working.filter((r) => !r.logged && !r.skipped && r.weightKg !== null && r.addedKg > 0);
                  if (!open.length) return null;
                  const same = open.every((r) => r.addedKg === open[0].addedKg);
                  return <button type="button" onClick={() => setSetMenu({ exIndex, key: open[0].key })} className="flex min-h-11 w-full items-center justify-between gap-2 px-2 text-left text-sm">
                    <span className="text-muted-foreground">{same ? `Add-on ${fromKg(open[0].addedKg, units)} ${units} on each set` : "Add-on differs by set"}</span>
                    <span className="font-medium text-primary">Edit</span>
                  </button>;
                })()}
                {ex.working.map((row, i) => (
                  <div key={row.key} id={`set-${row.key}`} className={cn("scroll-mt-24 scroll-mb-40", i > 0 && "border-t border-border/60")}>
                    {row.skipped && !row.logged ? (
                      <div className="flex min-h-11 items-center justify-between px-2 text-sm text-muted-foreground">
                        <span>Set {row.label} skipped</span>
                        <Button variant="ghost" onClick={() => skipSet(exIndex, row, false)}>Undo skip</Button>
                      </div>
                    ) : <SetRow
                      row={row}
                      assistedTracking={item.exercise.loadMode === "assisted"}
                      modes={canChooseSetMode(item.exercise)}
                      guide={row.key === guideRowKey ? "tip:log-set" : undefined}
                      units={units}
                      perHand={item.exercise.perHand}
                      timed={item.exercise.tracking === "time"}
                      holdLeft={hold?.key === row.key ? Math.max(0, Math.ceil((hold.endsAt - now) / 1000)) : null}
                      onHoldStart={hold ? undefined : () => startHold(exIndex, row)}
                      onHoldStop={stopHold}
                      onChange={(patch) => updateRow(exIndex, row.key, patch)}
                      onTick={() => tick(exIndex, row)}
                      onUntick={() => untick(exIndex, row)}
                      onMore={() => setSetMenu({ exIndex, key: row.key })}
                      feel={row.logged && row.logged.rpe !== null && feelDisplay({ rowKey: row.key, justLogged: feelKey, editing: feelEdit, rpe: row.logged.rpe }) === "summary"
                        ? <FeelChip rpe={row.logged.rpe} onChange={() => setFeelEdit(row.key)} /> : undefined}
                      extra={
                        // A drop set is offered on the latest logged set once its feel card has closed,
                        // so the feel card asks one thing only (design review, 25 Dec).
                        row.logged && canDrop(item.exercise) && row.key === [...ex.working].reverse().find((r) => r.logged)?.key
                        && feelDisplay({ rowKey: row.key, justLogged: feelKey, editing: feelEdit, rpe: row.logged.rpe }) !== "chips"
                        // One pending drop at a time; once it is logged, Drop again adds a double drop.
                        && !(ex.drops ?? []).some((d) => d.setNo === row.setNo && !d.logged)
                          ? <button type="button" onClick={() => addDrop(exIndex, row)} className="flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg px-1.5 text-xs font-medium text-foreground active:bg-muted" aria-label={`Add a drop set after set ${row.label}: ${formatSet(nextDropRow(ex.exerciseId, row, ex.drops ?? [], item.exercise.weightStepKg), units)}`}><Plus className="size-3.5" aria-hidden />Drop</button>
                          : undefined
                      }
                    />}
                    {row.logged && feelDisplay({ rowKey: row.key, justLogged: feelKey, editing: feelEdit, rpe: row.logged.rpe }) === "chips" && (
                      <FeelChips
                        label={`How did set ${row.label} feel?`}
                        guide={feelKey === row.key ? "tip:feel" : undefined}
                        rpe={row.logged.rpe}
                        onPick={(rpe) => { setFeelEdit(null); void setFeel(exIndex, row, rpe); }}
                      />
                    )}
                    {(ex.drops ?? []).filter((d) => d.setNo === row.setNo).map((d) => (
                      <div key={d.key} id={`set-${d.key}`} className="ml-6 scroll-mt-24 scroll-mb-40 border-l-2 border-dashed border-border" role="group" aria-label={`Drop set after set ${row.label}`}>
                        <SetRow
                          row={d}
                          units={units}
                          perHand={item.exercise.perHand}
                          onChange={(patch) => updateRow(exIndex, d.key, patch)}
                          onTick={() => tick(exIndex, d)}
                          onUntick={() => untick(exIndex, d)}
                          onMore={d.logged ? undefined : () => removeDrop(exIndex, d.key)}
                          removeLabel="Remove this drop set"
                        />
                      </div>
                    ))}

                  </div>
                ))}
                </>
                {editingNote === ex.exerciseId ? (
                  <NoteEditor
                    initial={notes[ex.exerciseId]?.note ?? ""}
                    canRemove={Boolean(notes[ex.exerciseId])}
                    onSave={async (text) => {
                      if (await saveNote(ex.exerciseId, text)) setEditingNote(null);
                    }}
                    onCancel={() => setEditingNote(null)}
                  />
                ) : (
                  <>
                    {notes[ex.exerciseId] && (
                      <button
                        type="button"
                        onClick={() => setEditingNote(ex.exerciseId)}
                        className="mx-2 mt-1 flex w-[calc(100%-1rem)] gap-2 rounded-xl bg-secondary/60 px-3 py-2 text-left text-sm"
                        aria-label={`Edit note: ${notes[ex.exerciseId].note}`}
                      >
                        <StickyNote className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                        <span className={`min-w-0 whitespace-pre-wrap break-words ${MASK}`}>{notes[ex.exerciseId].note}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => addSet(exIndex)}
                      className="mx-0 mb-2 mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed text-sm font-medium text-muted-foreground active:bg-muted"
                    >
                      <Plus className="size-4" /> Add set
                    </button>
                  </>
                )}
              </div>
            </section>
          );
        })}

        {editing &&
          (addingExercise ? (
            <fieldset disabled={Boolean(editBusy) || refreshing} aria-busy={Boolean(editBusy) || refreshing} className="min-w-0 rounded-2xl border bg-card p-2">
              <p className="px-2 pt-2 text-sm font-medium">Add an exercise</p>
              {!editing.sessionOnly&&<div role="radiogroup" aria-label="Add it to" className="mx-2 mt-2 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                {[
                  { plan: false, label: "This workout only" },
                  { plan: true, label: `Also add to ${props.routineName}` },
                ].map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    role="radio"
                    aria-checked={addToPlan === o.plan}
                    onClick={() => setAddToPlan(o.plan)}
                    className={cn(
                      "min-h-11 truncate rounded-lg px-2 text-sm",
                      addToPlan === o.plan ? "bg-card font-medium shadow-sm" : "text-muted-foreground",
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>}
              <p className="px-2 pt-1.5 text-xs text-muted-foreground">
                {editing.sessionOnly ? "Just for this workout. Use Customize workout to save a version for later." : addToPlan
                  ? `It stays in ${props.routineName} for next time.`
                  : `Just for today. ${props.routineName} in your plan stays as it is.`}
              </p>
              <AddExercise
                units={units}
                library={editing.library}
                targetsFor={(id) => defaultTargets(id, slots(dayItems), editing.planSlots)}
                // Alternates not on screen can be added too (Aman: Lat Pulldown was hidden as an alternate).
                existingIds={[]}
                inWorkoutIds={items.map((i) => i.exercise.id)}
                onOpenExisting={(id) => { setAddingExercise(false); openExercise(id); }}
                onCancel={() => setAddingExercise(false)}
                onAdd={async (pick) => {
                  const err = await applyEdit(
                    addToPlan && !editing.sessionOnly
                      ? (s) =>
                          addExercise(s, editing.routineId, dayItems, pick, defaultTargets(pick.exerciseId, slots(dayItems), editing.planSlots)).then((r) => ({ ...r, openId: r.exerciseId }))
                      : async (s) => {
                          const { id, error } = await exerciseIdFor(s, pick);
                          if (id) addExtra(workoutId, id, pick.targets);
                          return { error, openId: id ?? undefined };
                        },
                    addToPlan && !editing.sessionOnly,
                  );
                  if (err) setError(err);
                }}
              />
            </fieldset>
          ) : (
            <div className={dayItems.length > 1 ? "grid grid-cols-2 gap-2" : undefined}>
              <Button variant="outline" disabled={Boolean(editBusy) || refreshing} className="w-full" onClick={() => setAddingExercise(true)}>
                <Plus /> Add exercise
              </Button>
              {dayItems.length > 1 && (
                <Button variant="outline" disabled={Boolean(editBusy) || refreshing} className="w-full" onClick={() => setReordering(true)}>
                  <ArrowUpDown /> Reorder
                </Button>
              )}
            </div>
          ))}

        <div id="cooldown" className="scroll-mt-20">
          <ChecklistCard
            title="Cool-down"
            icon={<Wind className="size-4 text-muted-foreground" aria-hidden />}
            items={cooldownItems}
            onEdit={() => setPrepEditing(true)}
            checked={cooled}
            onToggle={toggleCooldown}
            open={cooldownOpen}
            onOpenChange={setCooldownOpen}
          />
        </div>

        {/* The only Finish, after the cool-down, so the page never ends on Cancel.
            Outlined until a set is logged, so it never outshines the first tick. */}
        <Button size="lg" variant={anyLogged ? "default" : "outline"} className={cn("w-full", anyLogged && NEUTRAL_CTA)} onClick={() => setFinishing(true)}>
          Finish workout
        </Button>
        {demo ? (
          <Button asChild variant="ghost" className="w-full text-muted-foreground">
            <Link href={home}>
              <X /> Leave demo workout
            </Link>
          </Button>
        ) : (
          <CancelWorkoutButton
            workoutId={workoutId}
            loggedSets={doneCount}
            className="w-full text-muted-foreground"
            beforeCancel={readyToCancel}
          />
        )}
      </main>

      {prepEditing && (
        <PrepSheet
          dayName={props.routineName}
          exercises={prepExercises}
          warmup={prepLines ? prepLines.warmup : props.prep?.warmup ?? null}
          cooldown={prepLines ? prepLines.cooldown : props.prep?.cooldown ?? null}
          note={demo || !props.prep ? "Sample workout: the change shows here only." : props.prep.target.kind === "routine" ? "Saves to this day in your plan, so it is there next time too." : "Saves to this workout."}
          onSave={savePrep}
          onClose={() => setPrepEditing(false)}
        />
      )}

      {(editBusy || refreshing) && (
        <div role="status" className="fixed inset-x-4 top-[calc(env(safe-area-inset-top)+1rem)] z-50 mx-auto flex max-w-md items-center gap-2 rounded-xl border bg-card p-3 text-sm shadow-lg">
          <Loader2 className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
          {editBusy ?? "Updating your workout…"}
        </div>
      )}

      {(rest || nudge) && (
        <ActionBar
          next={rest ? (() => {
            // In a superset the next set alternates A1 and A2, so the pair decides it.
            const pair = openIndex >= 0 ? pairFor(activePairs, items[openIndex]?.id ?? "") : undefined;
            const paired = pair ? pairNextRow(pair, Object.fromEntries(items.map((i, index) => [i.id, exercises[index]?.working ?? []]))) : null;
            const next: NextAction = paired
              ? { kind: "log", exIndex: items.findIndex((i) => i.id === paired.slot), row: paired.row }
              : nextAction(exercises, order, openIndex, (i) => viewOf(exercises[i]));
            return upNextText(next, (i) => items[i]?.exercise.name ?? "Next exercise", (row) => formatSet(row, units));
          })() : null}
          rest={rest ? { remaining: rest.pausedLeft ?? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)), total: rest.total, paused: rest.pausedLeft != null } : null}
          onRestAdd={() => setRest((r) => r && (r.pausedLeft != null ? { ...r, pausedLeft: r.pausedLeft + 15, total: r.total + 15 } : { endsAt: r.endsAt + 15000, total: r.total + 15 }))}
          onRestReset={() => setRest((r) => r && { endsAt: secondsFromNow(r.total), total: r.total })}
          onRestPause={() => setRest((r) => r && (r.pausedLeft != null
            ? { endsAt: secondsFromNow(r.pausedLeft), total: r.total }
            : { ...r, pausedLeft: Math.max(0, Math.ceil((r.endsAt - Date.now()) / 1000)) }))}
          onRestSkip={() => setRest(null)}
          nudge={nudge}
        />
      )}

      {swapIndex !== null && items[swapIndex] && (
        <QuickSwapSheet
          key={items[swapIndex].exercise.id}
          original={items[swapIndex].exercise}
          library={swapLibrary}
          excludedIds={items
            .filter((_, i) => i !== swapIndex)
            .map((i) => i.exercise.id)}
          demo={demo}
          locked={[
            ...exercises[swapIndex].warmups,
            ...exercises[swapIndex].working,
          ].some((r) => r.logged !== null)}
          onClose={() => setSwapIndex(null)}
          onSwap={async (pick) => {
            const item = items[swapIndex];
            if (
              [
                ...exercises[swapIndex].warmups,
                ...exercises[swapIndex].working,
              ].some((r) => r.logged)
            )
              throw new Error(
                "Untick logged sets before swapping this exercise.",
              );
            const replacement = await prepareReplacement(pick);
            if (
              items.some(
                (e, i) => i !== swapIndex && e.exercise.id === replacement.id,
              )
            )
              throw new Error("That exercise is already in this workout.");
            const previous =
              !demo && navigator.onLine
                ? await getPreviousSessions(
                    createClient(),
                    [replacement.id],
                    workoutId,
                  ).catch(() => new Map())
                : new Map();
            const replacementTarget=isCustomSlot(item)&&replacement.tracking!==item.exercise.tracking?(replacement.tracking==="time"?30:10):item.targetReps;
            const session = buildSession(
              [{ ...item, exercise: replacement, targetReps:replacementTarget }],
              previous,
              [],
            )[0];
            if (!demo) {
              if (isCustomSlot(item)) {
                if(isExtraItem(item)){await clearExtraPair(item);removeExtra(workoutId,item.exercise.id);}
                await enqueue(workoutId,{kind:"setCustomExercise",workoutId,slotId:item.id,previousId:item.exercise.id,exerciseId:replacement.id});
                saveAdjustment(workoutId,item.id,{exerciseId:replacement.id,targetReps:replacementTarget});
              } else if (isExtraItem(item)) {
                await clearExtraPair(item);
                removeExtra(workoutId, item.exercise.id);
                addExtra(workoutId, replacement.id, {sets:item.targetSets,reps:item.targetReps,restSec:item.restSec});
              } else
                saveAdjustment(workoutId, item.id, {
                  exerciseId: replacement.id,
                });
            }
            setSwapped((prev) => ({
              ...prev,
              [item.id]: { exercise: replacement, session, targetReps:replacementTarget },
            }));
            setExercises((prev) =>
              prev.map((e, i) => (i === swapIndex ? session : e)),
            );
            setOpenId(replacement.id);
            if (hold?.exIndex === swapIndex) setHold(null);
            if (!demo && navigator.onLine) {
              try {
                sessionStorage.setItem(
                  uiKey,
                  JSON.stringify({ rest, openId: replacement.id, retained:exercises.filter((_,i)=>i!==swapIndex) } satisfies SavedUi),
                );
              } catch {}
              await flush();
              startRefresh(() => router.refresh());
            }
          }}
        />
      )}
      {adaptOpen && props.customization && (
        <CustomWorkoutSheet
          source={props.customization.source}
          library={swapLibrary}
          workoutId={workoutId}
          current={items.map(customExercise)}
          kept={items.filter((item,i)=>isExtraItem(item)||[...exercises[i].warmups,...exercises[i].working].some(r=>r.logged||r.skipped)).map(customExercise)}
          onClose={()=>setAdaptOpen(false)}
          beforeGenerate={async()=>{
            await flush();if(syncFailed.current)throw new Error("A change could not sync. Check the sync error before customizing.");
            if(await pendingCount(workoutId)>0)throw new Error("Your sets are still syncing. Try creating the draft once they have synced.");
            const {data,error}=await createClient().from("workout_customizations").select("revision").eq("workout_id",workoutId).maybeSingle();
            if(error)throw new Error("Could not check your current workout. Try again once connected.");
            customRevision.current=data?.revision??0;
          }}
          beforeSave={async()=>{await flush();if(await pendingCount(workoutId)>0)throw new Error("Your sets are still syncing. Try saving once they have synced.");}}
          onSaved={revision=>{if(revision!==null)customRevision.current=revision;startRefresh(()=>router.refresh());}}
          onUse={async (day,sourceRoutineId)=>{
            if (!navigator.onLine) throw new Error("Connect to apply this workout. Your existing workout stays available offline.");
            await flush();
            if (syncFailed.current) throw new Error("A change could not sync. Check the sync error before customizing.");
            if (await pendingCount(workoutId)>0) throw new Error("Your sets are still syncing. Try again once they have synced.");
            const locked=items.filter((_,i)=>[...exercises[i].warmups,...exercises[i].working].some(r=>r.logged));
            const {error}=await createClient().rpc("use_custom_workout",{p_workout:workoutId,p_start:false,
              p_revision:customRevision.current,p_request:customRequest.current??(customRequest.current=crypto.randomUUID()),p_name:day.name,p_items:customPayload(day),p_source_routine:sourceRoutineId,
              p_locked:locked.map(i=>i.exercise.id)});
            if(error) throw new Error(error.message.includes("changed")||error.message.includes("New sets")?"The workout changed. Close this review and try again.":error.message.includes("different equipment")?error.message:"Could not apply the workout. Your review is still here. Try again.");
            const protectedIds=new Set(locked.map(i=>i.exercise.id));
            try { sessionStorage.setItem(uiKey,JSON.stringify({rest,openId,retained:exercises.filter(e=>protectedIds.has(e.exerciseId))} satisfies SavedUi)); } catch {}
            setHold(null);
            startRefresh(()=>router.refresh());
          }}
        />
      )}

      {pairSlot&&<SupersetSheet scope="workout" first={pairSlot} items={items.map(i=>({id:i.id,name:i.exercise.name}))} pairs={activePairs} defaultRest={props.defaultRestSec} futureIds={editing&&!editing.sessionOnly?editing.slots.map(i=>i.id):[]} onClose={()=>setPairSlot(null)} onSave={async (change,future)=>{
        try {
          const next=changeSuperset(pairs,change.first,change.second,change.restSec);
          if(!demo)await enqueue(workoutId,{kind:"setSuperset",change:{...change,...(future&&editing?{routineId:editing.routineId}:{})}});
          setPairs(next);if(!syncFailed.current)setSaveState("local");return null;
        }catch{return "Could not save the pairing on this device. Try again.";}
      }}/>}
      {restIndex !== null && items[restIndex] && (
        <RestTimerSheet
          key={items[restIndex].id}
          exerciseName={items[restIndex].exercise.name}
          seconds={items[restIndex].restSec ?? props.defaultRestSec}
          description={
            demo
              ? "Try a duration in this sample workout."
              : isCustomSlot(items[restIndex]) || isExtraItem(items[restIndex])
                ? "Saved for this exercise in this session."
                : `Saved for this exercise in ${props.routineName}. Offline changes sync when you reconnect.`
          }
          onClose={() => setRestIndex(null)}
          onSave={async (seconds) => {
            const item = items[restIndex];
            if (!demo) {
              if (isCustomSlot(item)) await enqueue(workoutId,{kind:"setCustomRest",workoutId,slotId:item.id,restSec:seconds});
              else if (editing && !editing.sessionOnly && !isExtraItem(item))
                await enqueue(workoutId, {
                  kind: "setRest",
                  routineExerciseId: item.id,
                  restSec: seconds,
                });
              saveAdjustment(workoutId, item.id, { restSec: seconds });
            }
            setRestChoices((prev) => ({ ...prev, [item.id]: seconds }));
            if (rest)
              setRest(
                seconds > 0
                  ? { endsAt: secondsFromNow(seconds), total: seconds }
                  : null,
              );
          }}
        />
      )}

      {setMenu && (() => {
        const ex = exercises[setMenu.exIndex], item = items[setMenu.exIndex];
        const row = ex && [...ex.warmups, ...ex.working].find((r) => r.key === setMenu.key);
        if (!row || row.logged) return null;
        const remaining = ex.working.filter((r) => !r.logged && !r.skipped && r.weightKg !== null);
        const modes = canChooseSetMode(item.exercise);
        return <SetMenuSheet row={row} units={units} perHand={item.exercise.perHand}
          mode={modes ? setModeOf(row) : null}
          onMode={modes ? (m) => { updateRow(setMenu.exIndex, row.key, { ...loadForMode(row, m, item.exercise, rememberedLoad(ex)), setMode: m, weightEdited: true }); setSetMenu(null); } : undefined}
          canAddOn={!modes && row.weightKg !== null && row.assistanceKg == null && item.exercise.tracking !== "time"}
          remaining={row.setType === "working" ? remaining.length : 0}
          onClose={() => setSetMenu(null)}
          onAddOn={(addedKg, all) => {
            const keys = all ? remaining.map((r) => r.key) : [row.key];
            setExercises((prev) => prev.map((e, i) => i !== setMenu.exIndex ? e : { ...e, warmups: e.warmups.map((r) => keys.includes(r.key) ? { ...r, addedKg, weightEdited: true } : r), working: e.working.map((r) => keys.includes(r.key) ? { ...r, addedKg, weightEdited: true } : r) }));
            setSetMenu(null);
          }}
          onSkip={row.setType === "working" && hold?.key !== row.key ? () => { skipSet(setMenu.exIndex, row, true); setSetMenu(null); } : undefined}
        />;
      })()}

      {platesFor !== null && <PlatesSheet total={platesFor} units={units} bar={bar.value} onBar={bar.set} onClose={() => setPlatesFor(null)} />}

      {recordFor && (() => {
        const exIndex = items.findIndex((i) => i.exercise.id === recordFor);
        if (exIndex < 0) return null;
        return <RecordSheet exercise={items[exIndex].exercise} units={units} onClose={() => setRecordFor(null)} onSaved={(saved) => {
          setRecordFor(null);
          // Today's untouched working sets start from the record, like a suggestion would.
          if (items[exIndex].exercise.loadMode !== "assisted" && items[exIndex].exercise.tracking !== "time")
            setExercises((prev) => prev.map((ex, i) => i !== exIndex ? ex : { ...ex, working: ex.working.map((r) => r.logged || r.weightEdited || r.repsEdited || r.assistanceKg != null ? r : { ...r, weightKg: saved.weightKg, addedKg: 0, reps: saved.reps }) }));
          router.refresh();
        }} />;
      })()}

      {editing && editItem && editIndex >= 0 && (
          <ExerciseSheet
            units={units}
            key={editItem.id}
            item={editItem}
            onAddRecord={demo ? undefined : () => { setEditItemId(null); setRecordFor(editItem.exercise.id); }}
            defaultRestSec={props.defaultRestSec}
            canMoveUp={moveTo(-1) !== null}
            canMoveDown={moveTo(1) !== null}
            moveHint={startedIds.has(editItem.id) ? "Started exercises stay at the top today. Use Reorder to change the plan order." : undefined}
            library={editing.library}
            existingIds={[...items.map((i) => i.exercise.id), ...Object.values(props.options ?? {}).flatMap((o) => o.map((x) => x.exercise.id))]}
            onSave={(edits) => applyEdit((s) => saveExerciseEdits(s, editItem, edits, isCustomSlot(editItem) ? workoutId : undefined), false)}
            onMove={async (dir) => {
              const ids = moveTo(dir);
              if (!ids) return;
              const err = await applyEdit((s) => props.customSession ? reorderCustomWorkout(s, workoutId, ids) : reorderExercises(s, dayItems, ids));
              if (err) setError(err);
            }}
            onSwap={(pick) => applyEdit((s) => isCustomSlot(editItem) ? swapCustomExercise(s, workoutId, editItem, pick) : swapExercise(s, editItem, pick))}
            onAddAlternate={(pick) => applyEdit((s) => isCustomSlot(editItem) ? editCustomAlternate(s, workoutId, editItem, { add: pick }) : addAlternate(s, editItem, pick))}
            onRemoveAlternate={(exerciseId) => applyEdit((s) => isCustomSlot(editItem) ? editCustomAlternate(s, workoutId, editItem, { remove: exerciseId }) : removeAlternate(s, editItem, exerciseId))}
            onRemove={async () => {
              const logged = exercises[editIndex]?.working.some((r) => r.logged) || exercises[editIndex]?.warmups.some((r) => r.logged);
              const ok = await confirmDialog({
                title: `Remove ${editItem.exercise.name}?`,
                message: `It comes out of ${isCustomSlot(editItem) ? "this workout" : `${props.routineName} in your plan`}.${logged ? " Sets you logged for it today stay in your history." : ""}`,
                confirmLabel: "Remove",
                destructive: true,
              });
              if (!ok) return;
              const err = await applyEdit((s) => isCustomSlot(editItem) ? removeCustomExercise(s, workoutId, editItem) : removeExercise(s, editItem));
              if (err) setError(err);
            }}
            onClose={() => setEditItemId(null)}
          />
      )}

      {editing && reordering && (
        <ReorderSheet
          items={dayItems.map((item) => ({
            id: item.id,
            name: item.exercise.name,
            detail: formatTarget(item.targetSets, item.targetReps, item.exercise.tracking),
          }))}
          hint={`Exercises you have started stay at the top today. ${editing.sessionOnly ? "This only changes this workout." : `This also changes ${props.routineName} in your plan.`}`}
          onSave={(ids) => applyEdit((s) => props.customSession ? reorderCustomWorkout(s, workoutId, ids) : reorderExercises(s, dayItems, ids))}
          onClose={() => setReordering(false)}
        />
      )}

      {demoOpen && <ExerciseDemoSheet name={demoOpen.name} demo={demoOpen.demo} groups={demoOpen.groups} onClose={() => setDemoOpen(null)} />}
      {musclesFor && (
        <MusclesSheet exerciseName={musclesFor.name} groups={musclesFor.groups} onClose={() => setMusclesFor(null)} />
      )}

      {finishing && (
        <FinishSheet
          workoutId={workoutId}
          anyLogged={anyLogged}
          completion={workoutCompletion(exercises)}
          demo={demo}
          onClose={() => setFinishing(false)}
          onDone={(result) => {
            if (!demo && result !== "discarded") {
              track("workout_finished", {
                synced: result === "saved",
                working_sets: exercises.reduce((n, ex) => n + ex.working.filter((r) => r.logged).length, 0),
                minutes: Math.round(elapsed / 60),
              });
            }
            if (result === "queued") {
              setFinishing(false);
              setFinishedOffline(true);
              return;
            }
            // A finished workout opens its History page, where its analysis appears.
            router.push(demo ? "/demo?finished=1" : result === "saved" ? `/history/${workoutId}` : "/");
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

/**
 * One quiet line under the exercise name naming the slot's other options
 * ("or Pull-up"); the name above is today's. One tap switches.
 */
/** Main actions on the workout screen: neutral, like the rest of the screen; the accent marks PRs, ticks and the timer. */
const NEUTRAL_CTA = "bg-foreground text-background hover:bg-foreground/90";

/** A row of short bars, one per step, filled for the ones done. */
function Segments({ done, total, className, label }: { done: number; total: number; className?: string; label?: string }) {
  if (total <= 0) return null;
  return (
    <div className={cn("flex gap-1", className)} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn("h-1 min-w-0 flex-1 rounded-full transition-colors", i < done ? "bg-foreground" : "bg-foreground/15")} />
      ))}
    </div>
  );
}

/** A large faded order number behind a card, as in a printed plan. Decoration only. */
function GhostNumber({ value }: { value: string }) {
  return (
    <span aria-hidden className="pointer-events-none absolute -bottom-3 right-12 select-none text-6xl font-black leading-none tracking-tighter text-foreground/[0.06] tabular-nums">
      {value}
    </span>
  );
}

/** An exercise's warm-up sets as one line until opened: progress, the next set and a tick that logs it. */
function WarmupLine({ rows, units, onOpen, onTick }: { rows: Row[]; units: Units; onOpen: () => void; onTick: (row: Row) => void }) {
  const next = rows.find((r) => !r.logged);
  const logged = rows.filter((r) => r.logged).length;
  return (
    <div className="mt-3 flex min-h-12 items-center gap-1 border-t border-dashed px-2 text-sm text-muted-foreground">
      <button type="button" onClick={onOpen} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2 text-left" aria-expanded={false} aria-label={`Show warm-up sets, ${logged} of ${rows.length} logged`}>
        <Flame className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 truncate tabular-nums">
          Warm-up {logged}/{rows.length}
          {next ? <> · <span className="text-foreground">{formatSet(next, units)}</span></> : " · done"}
        </span>
        <ChevronDown className="size-4 shrink-0" aria-hidden />
      </button>
      {next && (
        <button type="button" onClick={() => onTick(next)} className="flex size-11 shrink-0 items-center justify-center" aria-label={`Log warm-up set ${next.label}, ${formatSet(next, units)}`}>
          <TickCircle on={false} small />
        </button>
      )}
    </div>
  );
}

/** One cell of an exercise's stats strip: the load large, the reps under it. */
/** The bar weight used for the plate calculator, remembered on this device per unit. */
function useBar(units: Units) {
  const key = `repd:bar:${units}`;
  const [value, setValue] = useState(BARS[units][0]);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(key));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring browser-only state after hydration
      if (BARS[units].includes(saved)) setValue(saved);
    } catch {}
  }, [key, units]);
  const set = (v: number) => {
    setValue(v);
    try { localStorage.setItem(key, String(v)); } catch {}
  };
  return { value, set };
}

/** Plates per side for a barbell weight (backlog item 8). Nothing is saved but the bar choice. */
function PlatesSheet({ total, units, bar, onBar, onClose }: { total: number; units: Units; bar: number; onBar: (v: number) => void; onClose: () => void }) {
  const [text, setText] = useState(String(total));
  const value = Number(text.replace(",", "."));
  const valid = text.trim() !== "" && Number.isFinite(value) && value > 0 && value < 1000;
  const result = valid ? platesPerSide(value, bar, units) : null;
  return <Sheet title="Plates per side" onClose={onClose}>
    <div className="space-y-4">
      <label className="block text-sm font-medium">
        Total weight ({units})
        <Input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} className="mt-1" />
      </label>
      <section aria-label="Bar">
        <h3 className="mb-2 text-sm font-medium">Bar</h3>
        <div className="flex gap-2">
          {BARS[units].map((b) => <Button key={b} variant={b === bar ? "default" : "secondary"} className="min-h-11 flex-1" aria-pressed={b === bar} onClick={() => onBar(b)}>{b} {units}</Button>)}
        </div>
      </section>
      <section aria-live="polite" className="rounded-2xl border bg-card p-4">
        {!result ? <p className="text-sm text-muted-foreground">Enter a weight.</p>
          : result.belowBar ? <p className="text-sm text-muted-foreground">That is lighter than the {bar} {units} bar.</p>
          : <>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Each side</p>
            {result.perSide.length === 0 ? <p className="mt-1 text-lg font-semibold">Just the bar</p>
              : <>
                {/* One side of the bar, drawn: heavier plates are taller, innermost first (design review, 25 Dec). */}
                <div className="relative mt-3 flex h-16 items-center gap-1 overflow-hidden pl-8" aria-hidden>
                  <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-muted-foreground/40" />
                  {result.perSide.map((p, i) => <span key={i} className="relative w-6 shrink-0 rounded-sm bg-foreground/80" style={{ height: `${Math.round(28 + 36 * Math.min(1, p / (units === "kg" ? 25 : 45)))}px` }} />)}
                </div>
                <ul className="mt-1 flex gap-1 overflow-hidden pl-8" aria-label="Plates on each side">
                  {result.perSide.map((p, i) => <li key={i} className="w-6 shrink-0 text-center text-xs font-semibold tabular-nums">{p}</li>)}
                </ul>
              </>}
            <p className="mt-3 text-xs text-muted-foreground">{platesText(result.perSide)} {units} a side, plus the {bar} {units} bar.</p>
            {result.leftover > 0 && <p className="mt-1 text-xs text-muted-foreground">{result.leftover} {units} cannot be made with standard plates.</p>}
          </>}
      </section>
      <Button variant="ghost" className="w-full" onClick={onClose}>Done</Button>
    </div>
  </Sheet>;
}

function StatCell({ label, text, icon }: { label: string; text: string | null; icon?: React.ReactNode }) {
  const { main, rest } = splitStat(text ?? "");
  return (
    <div className="min-w-0 px-3 py-2">
      <dt className="flex items-center gap-1 text-xs uppercase tracking-wide">{icon}{label}</dt>
      <dd className="mt-0.5 truncate text-base font-semibold text-foreground tabular-nums">{text ? main : "–"}</dd>
      {rest && <dd className="truncate tabular-nums">{rest}</dd>}
    </div>
  );
}

function OptionChips({
  options,
  activeId,
  onPick,
  lockedHint,
}: {
  options: SlotOption[];
  activeId: string;
  onPick: (exerciseId: string) => void;
  lockedHint: string | null;
}) {
  return (
    <>
      <span role="group" aria-label="Do this as" data-guide="tip:alternates" className="inline-flex flex-wrap items-center gap-x-1.5">
        <ArrowLeftRight className="size-3.5 shrink-0" aria-hidden />
        <span>or</span>
        {options.filter((o) => o.exercise.id !== activeId).map((o, i, rest) => (
          <span key={o.exercise.id} className="contents">
            <button type="button" onClick={() => onPick(o.exercise.id)} aria-label={`Do ${o.exercise.name} instead`} className="flex min-h-11 max-w-48 items-center">
              <span className="truncate font-medium text-primary underline-offset-4 active:underline">{o.exercise.name}</span>
            </button>
            {i < rest.length - 1 && <span aria-hidden>·</span>}
          </span>
        ))}
      </span>
      {lockedHint && (
        <p role="status" className="basis-full text-xs text-muted-foreground">
          {lockedHint}
        </p>
      )}
    </>
  );
}

/** One even tile in an exercise's Options row: an icon over a short label. */
function ActionTile({ icon, label, ariaLabel, onClick, href }: { icon: React.ReactNode; label: string; ariaLabel: string; onClick?: () => void; href?: string }) {
  const cls = "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl bg-muted/50 px-1 text-[11px] font-medium text-foreground transition-colors active:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground";
  const body = <>{icon}<span className="max-w-full truncate">{label}</span></>;
  return href
    ? <Link href={href} onClick={onClick} aria-label={ariaLabel} className={cls}>{body}</Link>
    : <button type="button" onClick={onClick} aria-label={ariaLabel} className={cls}>{body}</button>;
}

/** The last assistance and added weight used in an exercise, to prefill a mode switch. */
function rememberedLoad(ex: SessionExercise) {
  const rows = [...ex.warmups, ...ex.working].reverse();
  return {
    assistanceKg: rows.map((r) => r.logged?.assistanceKg ?? r.assistanceKg ?? 0).find((v) => v > 0) ?? null,
    addedKg: rows.map((r) => r.logged?.addedKg ?? r.addedKg).find((v) => v > 0) ?? null,
  };
}

function SetRow({
  row,
  guide,
  units,
  warmup = false,
  timed = false,
  assistedTracking = false,
  modes = false,
  holdLeft = null,
  onHoldStart,
  onHoldStop,
  onChange,
  onTick,
  onUntick,
  onMore,
  removeLabel,
  feel,
  extra,
}: {
  row: Row;
  /** Marks the row for a first-time tip (data-guide). */
  guide?: string;
  units: Units;
  perHand: boolean;
  warmup?: boolean;
  /** Logged as seconds held (plank) instead of reps. */
  timed?: boolean;
  assistedTracking?: boolean;
  /** Offer Assisted, Bodyweight and Weighted for this set (set-mode.ts). */
  modes?: boolean;
  /** Seconds left while this set's hold is running, else null. */
  holdLeft?: number | null;
  /** Starts the countdown; missing while another set is being held. */
  onHoldStart?: () => void;
  onHoldStop?: () => void;
  onChange: (patch: Partial<Row>) => void;
  onTick: () => void;
  onUntick: () => void;
  /** Opens the set's ⋯ menu: add-on weight and Skip set. */
  onMore?: () => void;
  /** Makes the set-number button a remove button (an unlogged drop set) with this label. */
  removeLabel?: string;
  /** The locked feel chip, shown inside a logged row. */
  feel?: React.ReactNode;
  /** One more action in a logged row, before its feel (the drop set button). */
  extra?: React.ReactNode;
}) {
  const done = row.logged !== null;
  const mode = modes ? setModeOf(row) : null;
  const assisted = mode ? mode === "assisted" : assistedTracking || row.assistanceKg != null;
  const holding = holdLeft !== null;
  // The add-on sits inside the weight box ("57.5 +3.75 kg"), so every set stays one line.
  const weightSuffix = !assisted && mode === null && row.addedKg > 0 ? `+${fromKg(row.addedKg, units)} ${units}` : units;
  // A logged set is one compact line: what was done, its feel, and the tick to undo.
  // Logged sets step back (quiet text, no boxes) so the sets still to do stand out.
  if (row.logged) return <div data-guide={guide} className="flex min-h-12 items-center gap-1 px-2 text-muted-foreground">
    <span className="flex w-11 shrink-0 justify-center text-sm tabular-nums">{row.label}</span>
    <span className="min-w-0 flex-1 truncate px-1.5 tabular-nums">{modes && setModeOf(row.logged) === "bodyweight" && row.logged.reps != null ? `Bodyweight × ${row.logged.reps}` : formatSet(row.logged, units)}</span>
    {extra}
    {feel}
    <button type="button" onClick={onUntick} className="flex size-11 shrink-0 items-center justify-center" aria-label={`Undo set ${row.label}`} aria-pressed><TickCircle on small={warmup}/></button>
  </div>;
  // A hold with no weight (a plank) has no weight box: the time, its timer
  // and the tick then fit one line at 390 px. Weight goes on with the set's
  // add-on, shown as a small label.
  const hideWeight = timed && !assisted && mode === null && row.weightKg === null;

  return <div data-guide={guide}>
    <div className="flex min-h-14 flex-wrap items-center gap-1 px-2 py-1">
      {onMore && !done ? <button type="button" onClick={onMore} disabled={holding} className={cn("flex h-11 w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-muted/70 text-sm font-medium tabular-nums leading-none active:bg-secondary", warmup && "text-muted-foreground")} aria-label={removeLabel ?? (modes ? `Set ${row.label} type: assisted, bodyweight or weighted` : `Set ${row.label} options: skip or add-on weight`)}>
        {row.label}{removeLabel ? <X className="size-4 text-muted-foreground" aria-hidden /> : <ChevronDown className="size-4 text-foreground/70" aria-hidden />}
      </button> : <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center text-sm font-medium tabular-nums", warmup && "text-muted-foreground")}>{row.label}</span>}
      {hideWeight ? (row.addedKg > 0 ? <span className="shrink-0 px-1 text-xs text-muted-foreground tabular-nums">+{fromKg(row.addedKg, units)} {units}</span> : null)
      : mode === "bodyweight" ? <span className="flex min-h-11 min-w-12 flex-1 items-center px-2 text-sm font-medium">Bodyweight</span>
      : mode === "weighted" ? <NumberField label={`Set ${row.label} added weight`} value={row.addedKg ? fromKg(row.addedKg,units) : null} onChange={value => onChange({addedKg:value === null ? 0 : toKg(value,units),weightEdited:true})} disabled={done} prefix="+" suffix={units} className="min-w-12 flex-1" />
      : <NumberField label={`Set ${row.label} ${assisted ? "assistance" : "weight"}`} value={assisted ? row.assistanceKg == null ? null : fromKg(row.assistanceKg,units) : row.weightKg === null ? null : fromKg(row.weightKg,units)} onChange={value => onChange(assisted ? {assistanceKg:value === null ? null : toKg(value,units),weightEdited:true} : {weightKg:value === null ? null : toKg(value,units),weightEdited:true})} disabled={done} prefix={assisted && modes ? "Help" : undefined} suffix={weightSuffix} className="min-w-12 flex-1" />}
      {timed ? <>
        {holding ? <span className="min-w-16 text-center text-lg font-semibold tabular-nums text-primary" aria-live="polite">{clock(holdLeft)}</span> : <DurationStepper label={row.label} value={row.durationSec ?? null} disabled={done} onChange={durationSec => onChange({durationSec,repsEdited:true})} />}
        {!done && (holding || onHoldStart) && <button type="button" onClick={holding ? onHoldStop : onHoldStart} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary" aria-label={holding ? `Stop the timer on set ${row.label}` : `Start a ${row.durationSec ?? 0} second timer for set ${row.label}`}>{holding ? <Square className="size-4"/> : <Play className="size-4"/>}</button>}
      </> : !warmup && !done ? <>
        <div className="hidden min-w-0 max-w-full min-[380px]:block"><RepsStepper label={row.label} value={row.reps} compact={false} onChange={reps => onChange({reps,repsEdited:true})}/></div>
        <NumberField label={`Set ${row.label} reps`} value={row.reps} onChange={value => onChange({reps:value === null ? null : Math.round(value),repsEdited:true})} integer suffix="reps" className="min-w-12 flex-1 min-[380px]:hidden" />
      </> : <NumberField label={`Set ${row.label} reps`} value={row.reps} onChange={value => onChange({reps:value === null ? null : Math.round(value),repsEdited:true})} disabled={done} integer suffix="reps" className="min-w-12 flex-1" />}
      <button type="button" onClick={done ? onUntick : onTick} className="ml-auto flex size-11 shrink-0 items-center justify-center" aria-label={done ? `Undo set ${row.label}` : `Log set ${row.label}`} aria-pressed={done}><TickCircle on={done} small={warmup}/></button>
    </div>
    {assisted && !modes && <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 px-3"><span className="text-xs text-muted-foreground">{row.assistanceKg === 0 ? "Bodyweight · no assistance" : "Assistance"}</span><button type="button" className="min-h-11 px-2 text-sm font-medium text-primary" onClick={() => onChange({assistanceKg:0,weightEdited:true})}>{row.assistanceKg === 0 ? "Bodyweight selected" : "Use bodyweight"}</button></div>}
  </div>;
}

/** A set's menu (tap the set number): skip it, or change the add-on for this set or every unlogged set. */
function SetMenuSheet({ row, units, perHand, canAddOn, remaining, onClose, onAddOn, onSkip, mode = null, onMode }: {
  row: Row; units: Units; perHand: boolean; canAddOn: boolean; remaining: number;
  onClose: () => void; onAddOn: (addedKg: number, all: boolean) => void; onSkip?: () => void;
  /** Set type for bodyweight movements, chosen from a list like other lifting apps. */
  mode?: SetMode | null; onMode?: (mode: SetMode) => void;
}) {
  const [text, setText] = useState(row.addedKg > 0 ? String(fromKg(row.addedKg, units)) : "");
  const value = text.trim() === "" ? 0 : Number(text.replace(",", "."));
  const valid = Number.isFinite(value) && value >= 0 && toKg(value, units) <= 999.99;
  const kg = valid ? toKg(value, units) : 0;
  return <Sheet title={`Set ${row.label}`} onClose={onClose}>
    <div className="space-y-4">
      {onMode && <section aria-label="Set type">
        <h3 className="mb-2 text-sm font-medium">Set type</h3>
        <ul className="divide-y overflow-hidden rounded-2xl border">
          {SET_MODES.map((m) => <li key={m}>
            <button type="button" onClick={() => onMode(m)} aria-pressed={mode === m} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-muted">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-primary" aria-hidden>{m === "assisted" ? "A" : m === "bodyweight" ? "B" : "W"}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{SET_MODE_LABEL[m]}</span>
                <span className="block text-xs text-muted-foreground">{m === "assisted" ? "Machine help. Less help is harder." : m === "bodyweight" ? "Just your body weight." : "Weight added with a belt or vest."}</span>
              </span>
              {mode === m && <Check className="size-5 shrink-0 text-primary" aria-label="Selected" />}
            </button>
          </li>)}
        </ul>
      </section>}
      {/* Skipping is the common reason to open this, so it comes before the add-on. */}
      {onSkip && <Button variant="outline" className="w-full" onClick={onSkip}><SkipForward /> Skip set {row.label}</Button>}
      {canAddOn && <section className="space-y-2">
        <label className="block text-sm font-medium">
          Add-on weight ({units}){perHand ? " per hand" : ""}
          <Input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="0" className="mt-1" />
        </label>
        <p className="text-xs text-muted-foreground">A small plate or pin added to the main weight. Leave empty for none.</p>
        {!valid && <p role="alert" className="text-sm text-destructive">Enter 0 or more.</p>}
        <Button size="lg" className="w-full" disabled={!valid || (kg === 0 && row.addedKg === 0)} onClick={() => onAddOn(kg, false)}>{kg > 0 || row.addedKg === 0 ? "Use for this set" : "Remove from this set"}</Button>
        {remaining > 1 && (kg > 0 || row.addedKg > 0) && <Button variant="secondary" className="w-full" disabled={!valid} onClick={() => onAddOn(kg, true)}>{kg > 0 ? `Use for all ${remaining} unlogged sets` : `Remove from all ${remaining} unlogged sets`}</Button>}
      </section>}
      <Button variant="ghost" className="w-full" onClick={onClose}>Cancel</Button>
    </div>
  </Sheet>;
}

/** A collapsible checklist card: the warm-up before, the cool-down after. */
function ChecklistCard({
  title,
  icon,
  items,
  checked,
  onToggle,
  open,
  onOpenChange,
  footer,
  onSkip,
  skipLabel,
  onEdit,
}: {
  title: string;
  icon: React.ReactNode;
  items: WarmupItem[];
  checked: number[];
  onToggle: (i: number) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  footer?: string;
  onSkip?:()=>void;
  /** Turns Skip into the named next step ("Start Barbell Bench Press"). */
  skipLabel?: string;
  /** Opens the warm-up and cool-down editor. */
  onEdit?: () => void;
}) {
  return (
    <section className="rounded-2xl border bg-card px-4 py-2">
      <h2>
        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          aria-expanded={open}
          className="flex min-h-11 w-full items-center gap-2 text-left font-semibold"
        >
          {icon} {title}
          <span className="ml-auto text-xs font-normal text-muted-foreground">
            {checked.length}/{items.length}
          </span>
          {open ? (
            <ChevronUp className="size-5 text-muted-foreground" aria-hidden />
          ) : (
            <ChevronDown className="size-5 text-muted-foreground" aria-hidden />
          )}
        </button>
      </h2>
      {open && (
        <>
          <ul className="mt-1">
            {items.map((item, i) => {
              const on = checked.includes(i);
              return (
                <li key={item.text}>
                  <button
                    type="button"
                    onClick={() => onToggle(i)}
                    className="flex min-h-11 w-full items-center gap-3 py-1 text-left text-sm"
                    aria-pressed={on}
                  >
                    <TickCircle on={on} small />
                    <span className="min-w-0">
                      <span className={cn("block", on && "text-muted-foreground line-through")}>{item.text}</span>
                      {item.forExercises.length > 0 && (
                        <span className="block text-xs text-muted-foreground">for {item.forExercises.join(", ")}</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {onSkip&&(skipLabel
            ? <Button className={cn("mt-2 w-full", NEUTRAL_CTA)} onClick={onSkip}><Play /> {skipLabel}</Button>
            : <Button variant="ghost" className="mt-1 w-full" onClick={onSkip}>Skip preparation for now</Button>)}
          {onEdit && <Button variant="ghost" className="mt-1 w-full text-muted-foreground" onClick={onEdit}><Pencil /> Edit {title.toLowerCase()}</Button>}
          {footer && <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">{footer}</p>}
        </>
      )}
    </section>
  );
}

/**
 * The seat or pin badge in an exercise header. Tap to change it; with no
 * setting yet it offers "+ Seat / pin".
 */
function SettingBadge({ value, onSave, plain = false, startEditing = false, onClose }: {
  value: string | null;
  onSave: (v: string) => Promise<boolean>;
  /** Shown as quiet text in the exercise's meta line instead of a chip. */
  plain?: boolean;
  /** Opens straight into the form (adding from Options). */
  startEditing?: boolean;
  onClose?: () => void;
}) {
  const [editing, setEditingState] = useState(startEditing);
  const setEditing = (on: boolean) => { setEditingState(on); if (!on) onClose?.(); };
  const [text, setText] = useState(value ?? "");
  const [busy, setBusy] = useState(false);

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setText(value ?? "");
          setEditing(true);
        }}
        className="-my-2 flex min-h-11 items-center"
        aria-label={value ? `Change setting: ${settingLabel(value)}` : "Add seat or pin setting"}
      >
        {value && plain ? (
          <span className="font-medium text-foreground underline decoration-dotted underline-offset-4">{settingLabel(value)}</span>
        ) : value ? (
          <Badge variant="accent">{settingLabel(value)}</Badge>
        ) : (
          <Badge variant="outline">+ Seat / pin</Badge>
        )}
      </button>
    );
  }

  const save = async (v: string) => {
    setBusy(true);
    const ok = await onSave(v);
    setBusy(false);
    if (ok) setEditing(false);
  };
  return (
    <form
      className="flex w-full items-center gap-1.5 pt-1"
      onSubmit={(e) => {
        e.preventDefault();
        save(text);
      }}
    >
      <label className="sr-only" htmlFor="machine-setting">
        Seat or pin setting
      </label>
      <input
        id="machine-setting"
        autoFocus
        value={text}
        maxLength={20}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. 5 or pin 7"
        className="h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base outline-none focus-visible:border-ring"
      />
      <Button type="submit" disabled={busy}>
        {busy ? "…" : "Save"}
      </Button>
      <Button type="button" variant="ghost" onClick={() => setEditing(false)} disabled={busy}>
        Cancel
      </Button>
    </form>
  );
}

const NOTE_MAX = 500;

/** Inline note box; opens only when asked for, saves on Save. */
function NoteEditor({
  initial,
  canRemove,
  onSave,
  onCancel,
}: {
  initial: string;
  canRemove: boolean;
  onSave: (text: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const save = async (value: string) => {
    setBusy(true);
    await onSave(value);
    setBusy(false);
  };
  return (
    <div className="space-y-2 px-2 pb-3 pt-1">
      <label className="sr-only" htmlFor="exercise-note">
        Note for this exercise
      </label>
      <textarea
        id="exercise-note"
        autoFocus
        value={text}
        maxLength={NOTE_MAX}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        placeholder="e.g. seat felt low, left shoulder twinge"
        className="w-full rounded-xl border bg-background p-3 text-base outline-none focus-visible:border-ring"
      />
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => save(text)} disabled={busy}>
          {busy ? "Saving…" : "Save note"}
        </Button>
        {canRemove && (
          <Button variant="ghost" className="text-destructive" onClick={() => save("")} disabled={busy}>
            Remove
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

const MAX_REPS = 100;
const MAX_HOLD_SEC = 3600;

/** Seconds held, with − and + in 5 s steps; done sets just show the time. */
function DurationStepper({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number | null;
  disabled: boolean;
  onChange: (sec: number | null) => void;
}) {
  if (disabled) return <span className="min-w-12 text-sm tabular-nums">{value === null ? "?" : formatDuration(value)}</span>;
  const step = (delta: number) => onChange(Math.min(MAX_HOLD_SEC, Math.max(5, (value ?? 0) + delta)));
  const button = "flex h-11 w-11 shrink-0 items-center justify-center text-foreground active:bg-secondary disabled:opacity-40";
  return (
    <div className="flex min-h-11 max-w-full min-w-0 flex-wrap items-center overflow-hidden rounded-lg border bg-background" role="group" aria-label={`Set ${label} time`}>
      <button type="button" className={button} onClick={() => step(-5)} disabled={value === null || value <= 5} aria-label={`5 seconds less on set ${label}`}>
        <Minus className="size-4" />
      </button>
      <NumberField
        label={`Set ${label} seconds`}
        value={value}
        onChange={(v) => onChange(v === null ? null : Math.min(MAX_HOLD_SEC, Math.max(1, Math.round(v))))}
        integer
        suffix="s"
        className="w-14 border-0"
      />
      <button type="button" className={button} onClick={() => step(5)} disabled={(value ?? 0) >= MAX_HOLD_SEC} aria-label={`5 seconds more on set ${label}`}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/** Reps with − and + buttons; the number itself can still be typed. */
function RepsStepper({
  label,
  value,
  compact,
  onChange,
}: {
  label: string;
  value: number | null;
  /** Narrower buttons when the pin add-on field also needs room. */
  compact: boolean;
  onChange: (reps: number | null) => void;
}) {
  const step = (delta: number) => onChange(Math.min(MAX_REPS, Math.max(1, (value ?? 0) + delta)));
  const button = cn(
    "flex h-11 min-w-11 shrink-0 items-center justify-center text-foreground active:bg-secondary disabled:opacity-40",
    compact ? "w-11" : "w-11",
  );
  return (
    // One bordered pill, so − 10 + reads as a unit next to the pin add-on +.
    <div
      className="flex min-h-11 max-w-full min-w-0 flex-wrap items-center overflow-hidden rounded-lg border bg-background"
      role="group"
      aria-label={`Set ${label} reps`}
    >
      <button
        type="button"
        className={button}
        onClick={() => step(-1)}
        disabled={value === null || value <= 1}
        aria-label={`One rep fewer on set ${label}`}
      >
        <Minus className="size-4" />
      </button>
      <NumberField
        label={`Set ${label} reps`}
        value={value}
        onChange={(v) => onChange(v === null ? null : Math.round(v))}
        integer
        className="h-11 w-12 rounded-none border-0 bg-transparent"
      />
      <button
        type="button"
        className={button}
        onClick={() => step(1)}
        disabled={value !== null && value >= MAX_REPS}
        aria-label={`One rep more on set ${label}`}
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  disabled,
  integer = false,
  prefix,
  suffix,
  className,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
  integer?: boolean;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? "" : String(value));
  return (
    <label className={cn("relative flex h-11 shrink-0 items-center rounded-lg border bg-background", disabled && "border-transparent bg-transparent", className)}>
      <span className="sr-only">{label}</span>
      {prefix && <span className="shrink-0 whitespace-nowrap pl-1.5 text-xs text-muted-foreground">{prefix}</span>}
      <input
        inputMode={integer ? "numeric" : "decimal"}
        value={shown}
        disabled={disabled}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const text = e.target.value.replace(",", ".");
          setDraft(text);
          if (text.trim() === "") onChange(null);
          else if (Number.isFinite(Number(text))) onChange(Number(text));
        }}
        onBlur={() => setDraft(null)}
        className="h-full w-full min-w-0 bg-transparent px-1.5 text-center text-base tabular-nums outline-none disabled:text-inherit"
        placeholder="–"
      />
      {suffix && <span className="pr-1.5 text-[11px] text-muted-foreground">{suffix}</span>}
    </label>
  );
}

function TickCircle({ on, small = false }: { on: boolean; small?: boolean }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border-2 transition-colors",
        small ? "size-6" : "size-8",
        on ? "border-success bg-success text-background" : "border-muted-foreground/50",
      )}
      aria-hidden
    >
      {on && <Check className={small ? "size-3.5" : "size-5"} strokeWidth={3} />}
    </span>
  );
}

/** Colour per stop: green for Easy through to red for Max; the thumb blends between them. */
const FEEL_COLOR = ["var(--success)", "var(--primary)", "color-mix(in oklab, var(--primary), var(--destructive))", "var(--destructive)"];

/** A logged set's feel once chosen, inside its row: locked, tap to change. */
function FeelChip({ rpe, onChange }: { rpe: number; onChange: () => void }) {
  const feel = feelFromRpe(rpe);
  const label = feel === null ? `RPE ${rpe}` : FEEL_LABEL[feel];
  return (
    <button type="button" onClick={onChange} className="flex min-h-11 shrink-0 items-center px-1" aria-label={`Felt ${label}. Change how this set felt`}>
      <span className="rounded-full bg-muted/60 px-2.5 py-1 text-xs font-medium" style={{ color: colorAt(positionOf(rpe), FEEL_COLOR) }}>{label}</span>
    </button>
  );
}

const FEEL_CHOICES = (["easy", "good", "hard", "max"] as const).map((f) => ({ feel: f, rpe: FEEL_RPE[f], label: FEEL_LABEL[f] }));

/**
 * How the set felt, as four one-tap chips right under the set (Aman, 1 Dec).
 * Optional: without a pick the next set stays as planned.
 */
function FeelChips({ label, rpe, onPick, guide }: { label: string; rpe: number | null; onPick: (rpe: number) => void; guide?: string }) {
  const picked = rpe === null ? null : feelFromRpe(rpe);
  // A tinted card that slides in under the set, so the next step after a tick is obvious (Aman, 1 Dec).
  return (
    <div className="px-2 pb-2">
      <div className="rounded-2xl border border-primary/50 bg-primary/10 p-2.5 animate-in fade-in slide-in-from-top-2 duration-300 motion-reduce:animate-none" role="group" aria-label={label} data-guide={guide}>
        <p className="mb-2 flex items-baseline justify-between gap-2 px-0.5">
          <span className="text-sm font-semibold">{label}</span>
          <span className="text-xs text-muted-foreground">Adjusts your next set</span>
        </p>
        <div className="grid grid-cols-4 gap-1.5">
          {FEEL_CHOICES.map((c, i) => (
            <button
              key={c.feel}
              type="button"
              onClick={() => onPick(c.rpe)}
              aria-pressed={picked === c.feel}
              className="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border-2 bg-card text-sm font-semibold active:scale-95 motion-reduce:active:scale-100"
              style={picked === c.feel ? { background: FEEL_COLOR[i], borderColor: FEEL_COLOR[i], color: "var(--background)" } : { borderColor: `color-mix(in srgb, ${FEEL_COLOR[i]} 55%, transparent)` }}
            >
              <span className="size-1.5 rounded-full" style={{ background: picked === c.feel ? "var(--background)" : FEEL_COLOR[i] }} aria-hidden />
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * The slim bar at the bottom while resting (Aman, 1 Dec): the rest timer
 * with pause, and its other controls behind ⋯, plus a short note when a
 * feel changed the next set. Sets are logged with their ticks only (Aman
 * removed the big Log button as an extra step); feel chips sit in the row.
 */
function ActionBar({ rest, onRestAdd, onRestReset, onRestPause, onRestSkip, nudge, next }: {
  rest: { remaining: number; total: number; paused: boolean } | null;
  /** What comes after the rest ("Next: Bench Press, set 2 · 82.5 kg × 4"). */
  next: string | null;
  onRestAdd: () => void;
  onRestReset: () => void;
  onRestPause: () => void;
  onRestSkip: () => void;
  nudge: string | null;
}) {
  const [menu, setMenu] = useState(false);
  // The bar mounts on the client with the logger, so reading localStorage here is safe.
  const [sound, setSound] = useState(soundOn);
  const pct = rest && rest.total > 0 ? (rest.remaining / rest.total) * 100 : 0;
  const open = menu && Boolean(rest);
  const item = "flex min-h-11 items-center gap-2 rounded-xl px-3 text-left text-sm active:bg-muted";
  return (
    <div className="fixed inset-x-0 bottom-[var(--update-tour-footer,0px)] z-40 border-t bg-background/95 pb-[max(env(safe-area-inset-bottom),0.5rem)] backdrop-blur">
      {open && <button type="button" aria-label="Close menu" tabIndex={-1} className="fixed inset-0 -z-10 cursor-default" onClick={() => setMenu(false)} />}
      <div className="relative mx-auto max-w-lg px-3 pt-2">
        {open && (
          <div className="absolute bottom-full right-3 mb-2 flex flex-col rounded-2xl border bg-popover p-1 shadow-lg" role="menu">
            <button type="button" role="menuitem" className={item} onClick={() => { onRestAdd(); setMenu(false); }}><Plus className="size-4" aria-hidden />Add 15 seconds</button>
            <button type="button" role="menuitem" className={item} onClick={() => { onRestReset(); setMenu(false); }}><RotateCcw className="size-4" aria-hidden />Restart rest</button>
            <button type="button" role="menuitemcheckbox" aria-checked={sound} className={item} onClick={() => { setSoundOn(!sound); setSound(!sound); }}>{sound ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}{sound ? "Mute beeps" : "Turn beeps on"}</button>
            <button type="button" role="menuitem" className={item} onClick={() => { onRestSkip(); setMenu(false); }}><X className="size-4" aria-hidden />Skip rest</button>
          </div>
        )}
        {nudge ? (
          <p role="status" className={cn("truncate text-center text-xs text-muted-foreground", rest ? "mb-1" : "pb-1")}>{nudge}</p>
        ) : null}
        {rest && (
          <div role="timer" aria-label="Rest timer" className="flex items-center gap-1">
            <Timer className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="pl-1 text-xs text-muted-foreground" aria-hidden>{rest.paused ? "Paused" : "Rest"}</span>
            <p className="w-14 shrink-0 pl-1 text-lg font-semibold tabular-nums" aria-live={rest.paused ? "off" : "polite"}>
              <span className="sr-only">{rest.paused ? "Rest paused, " : "Rest "}</span>{clock(rest.remaining)}
            </p>
            <div className="mx-1 h-1 min-w-6 flex-1 overflow-hidden rounded-full bg-foreground/15" aria-hidden>
              <div className={cn("h-full rounded-full transition-[width] duration-1000 ease-linear motion-reduce:transition-none", rest.paused ? "bg-muted-foreground" : "bg-primary")} style={{ width: `${pct}%` }} />
            </div>
            <button type="button" onClick={onRestPause} aria-pressed={rest.paused} aria-label={rest.paused ? "Resume rest timer" : "Pause rest timer"} className="flex size-11 items-center justify-center rounded-xl active:bg-muted">
              {rest.paused ? <Play className="size-4" /> : <Pause className="size-4" />}
            </button>
            <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={open} aria-label="More rest timer options" className="flex size-11 items-center justify-center rounded-xl text-muted-foreground active:bg-muted">
              <MoreHorizontal className="size-5" aria-hidden />
            </button>
          </div>
        )}
        {rest && next && <p className="-mt-1 truncate pb-1 pl-6 text-xs text-muted-foreground tabular-nums">{next}</p>}
      </div>
    </div>
  );
}

function FinishSheet({
  workoutId,
  anyLogged,
  completion,
  demo,
  onClose,
  onDone,
}: {
  workoutId: string;
  anyLogged: boolean;
  completion: ReturnType<typeof workoutCompletion>;
  demo: boolean;
  onClose: () => void;
  /** saved: finished and on the server; queued: finished on this phone, not synced yet; discarded. */
  onDone: (result: "saved" | "queued" | "discarded") => void;
}) {
  const [energy, setEnergy] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  async function save() {
    if (demo) return onDone("saved");
    setBusy(true);
    setError(null);
    try {
    // Queued after every set and effort, so it always arrives last.
    await enqueue(workoutId, {
      kind: "finishWorkout",
      id: workoutId,
      endedAt: new Date().toISOString(),
      energy,
      notes: notes.trim() || null,
    });
    await flush();
    onDone((await pendingCount(workoutId)) === 0 ? "saved" : "queued");
    } catch {
      setError("Could not save on this device. Your notes are kept; try again.");
      setBusy(false);
    }
  }

  async function discard() {
    if (demo) return onDone("discarded");
    if (!navigator.onLine) {
      setError("Discarding needs a connection. Leave it for now and cancel it from Today later.");
      return;
    }
    if (
      !(await confirmDialog({
        title: "Discard this workout?",
        message: "Nothing was logged.",
        confirmLabel: "Discard",
        destructive: true,
      }))
    )
      return;
    setBusy(true);
    const { error } = await createClient().from("workouts").delete().eq("id", workoutId);
    if (error) {
      setBusy(false);
      setError(plainError(error.message, "Could not finish the workout. Your sets are kept; try again."));
      return;
    }
    onDone("discarded");
  }

  return (
    <SheetFrame onClose={onClose} labelledBy="finish-title" className="max-h-[90dvh] overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <h2 id="finish-title" className="text-xl font-semibold">
            Finish workout
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>

        {anyLogged ? (
          <>
            <p className="mt-3 text-sm">{completion.completed} working {completion.completed === 1 ? "set" : "sets"} done{completion.skipped ? ` · ${completion.skipped} skipped` : ""}</p>{completion.unlogged > 0 && <p className="mt-1 text-sm text-muted-foreground">{completion.unlogged} {completion.unlogged === 1 ? "set was" : "sets were"} not ticked and will not be saved. Go back to tick them if you did them.</p>}<p className="mt-3 text-sm font-medium">Energy today (optional)</p>
            <div className="mt-2 grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setEnergy(n)}
                  aria-pressed={energy === n}
                  aria-label={n === 1 ? "1, very low" : n === 5 ? "5, very high" : String(n)}
                  className={cn(
                    "h-12 rounded-xl border text-lg font-semibold",
                    energy === n ? "border-primary bg-primary text-primary-foreground" : "bg-card",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            {/* The scale's ends in words, under the buttons they belong to. */}
            <div className="mt-1 flex justify-between px-1 text-xs text-muted-foreground" aria-hidden>
              <span>Very low</span>
              <span>Very high</span>
            </div>
            <label htmlFor="notes" className="mt-4 block text-sm font-medium">
              Notes (optional)
            </label>
            <textarea
              id="notes"
              ref={notesRef}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="mt-2 w-full rounded-xl border bg-card p-3 text-base outline-none focus-visible:border-ring"
              placeholder="Anything worth remembering"
            />
            {completion.completed === 0 ? (
              <>
                {/* Only warm-ups ticked: going back is the likelier intent. */}
                <Button size="lg" className={cn("mt-4 w-full", NEUTRAL_CTA)} onClick={onClose} disabled={busy}>
                  Back to workout
                </Button>
                <Button size="lg" variant="outline" className="mt-2 w-full" onClick={save} disabled={busy}>
                  {busy ? "Saving…" : "Save anyway"}
                </Button>
              </>
            ) : (
              <Button size="lg" className={cn("mt-4 w-full", NEUTRAL_CTA)} onClick={save} disabled={busy}>
                {busy ? "Saving…" : "Save workout"}
              </Button>
            )}
          </>
        ) : (
          <>
            <p className="mt-3 text-sm text-muted-foreground">No sets logged yet.</p>
            {/* Going back is the likelier intent; discarding stays one tap below it. */}
            <Button size="lg" className={cn("mt-4 w-full", NEUTRAL_CTA)} onClick={onClose} disabled={busy}>
              Back to workout
            </Button>
            <Button size="lg" variant="destructive" className="mt-2 w-full" onClick={discard} disabled={busy}>
              Discard workout
            </Button>
          </>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
      </SheetFrame>
  );
}

/** Whether a timestamp is still ahead (a restored rest that already ended is dropped). */
/** How long after an exercise's last set it waits before moving on, leaving time to pick a feel. */
const ADVANCE_MS = 4000;

function isFuture(ms: number): boolean {
  return ms > Date.now();
}

function secondsFromNow(sec: number): number {
  return Date.now() + sec * 1000;
}

function clock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
