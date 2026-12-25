import { describe, expect, it } from "vitest";
import { buildSession, startedIndexes, workoutMove, workoutOrder, isExerciseDone, carryWeightForward, nextOpenExercise, nextWarmupRow, setsView, nextAction, nextDropRow, upNextText, dropReps, canDrop, type Row, type SessionExerciseInput, type SessionSet } from "./session";

const incline: SessionExerciseInput = {
  exercise: { id: "incline", name: "Incline Bench Press", equipment: "machine", warmupEnabled: true, warmupTemplate: null },
  targetSets: 3,
  targetReps: 10,
  restSec: null,
};
const lateral: SessionExerciseInput = {
  exercise: { id: "lateral", name: "Lateral Raise", equipment: "cable", warmupEnabled: true, warmupTemplate: null },
  targetSets: 3,
  targetReps: 20,
  restSec: null,
};

const set = (exerciseId: string, setType: "warmup" | "working", setNo: number, weightKg: number | null, reps: number | null, extra: Partial<SessionSet> = {}): SessionSet => ({
  id: `${exerciseId}-${setType}-${setNo}`,
  exerciseId,
  setType,
  setNo,
  weightKg,
  addedKg: 0,
  reps,
  rpe: null,
  ...extra,
});

describe("buildSession", () => {
  it("Push from the Sheet import: Incline ramps 50% and 75%, Lateral Raise none", () => {
    const previous = new Map([
      ["incline", [set("incline", "working", 1, 15, 8)]],
      ["lateral", [set("lateral", "working", 1, 1.25, 12, { addedKg: 0.6 })]],
    ]);
    const [inc, lat] = buildSession([incline, lateral], previous, []);
    expect(inc.warmups.map((w) => [w.label, w.weightKg, w.reps])).toEqual([
      ["W1", 7.5, 10],
      ["W2", 12.5, 5],
    ]);
    expect(lat.warmups).toHaveLength(0);
    // One imported set pre-fills every working set; add-on weight is kept.
    // Every working set starts at the aim (15 kg, one more rep); last
    // session stays available for reference.
    expect(inc.working.map((w) => [w.label, w.weightKg, w.reps])).toEqual([
      ["1", 15, 9],
      ["2", 15, 9],
      ["3", 15, 9],
    ]);
    expect(inc.last).toEqual([{ weightKg: 15, addedKg: 0, reps: 8 }]);
    expect(lat.working[0].addedKg).toBe(0.6);
    expect(inc.aim).toMatchObject({ weightKg: 15, reps: 9 });
  });

  it("pre-fills every working set with the aim, not last session's numbers", () => {
    const previous = new Map([["incline", [set("incline", "working", 1, 17.5, 10), set("incline", "working", 2, 17.5, 8), set("incline", "working", 3, 15, 10)]]]);
    const [inc] = buildSession([incline], previous, []);
    expect(inc.aim).toMatchObject({ weightKg: 17.5, reps: 9 });
    expect(inc.working.map((w) => [w.weightKg, w.reps])).toEqual([[17.5, 9], [17.5, 9], [17.5, 9]]);
    expect(inc.last.map((s) => [s.weightKg, s.reps])).toEqual([[17.5, 10], [17.5, 8], [15, 10]]);
  });

  it("when ready to add weight, the sets and the warm-up ramp use the new weight", () => {
    const previous = new Map([["incline", [1, 2, 3].map((n) => set("incline", "working", n, 20, 10, { rpe: 7.5 }))]]);
    const [inc] = buildSession([incline], previous, []);
    expect(inc.aim).toMatchObject({ weightKg: 22.5, reps: 7, readyToIncrease: true });
    expect(inc.working.every((w) => w.weightKg === 22.5 && w.reps === 7)).toBe(true);
    // 50% and 75% of 22.5 kg, rounded to 2.5 kg.
    expect(inc.warmups.map((w) => w.weightKg)).toEqual([12.5, 17.5]);
  });

  it("no history: blank weight at target reps, one blank warm-up", () => {
    const [inc] = buildSession([incline], new Map(), []);
    expect(inc.working.every((w) => w.weightKg === null && w.reps === 10)).toBe(true);
    expect(inc.warmups).toEqual([expect.objectContaining({ label: "W1", weightKg: null, reps: 10 })]);
    expect(inc.aim).toBeNull();
  });

  it("merges sets already logged in this workout (resume), including extra sets", () => {
    const previous = new Map([["incline", [set("incline", "working", 1, 15, 8)]]]);
    const logged = [
      set("incline", "warmup", 1, 7.5, 10),
      set("incline", "working", 1, 17.5, 10, { rpe: 7.5 }),
      set("incline", "working", 4, 12.5, 12),
    ];
    const [inc] = buildSession([incline], previous, logged);
    expect(inc.warmups[0].logged?.id).toBe("incline-warmup-1");
    expect(inc.warmups[1].logged).toBeNull();
    expect(inc.working).toHaveLength(4);
    expect(inc.working[0]).toMatchObject({ weightKg: 17.5, reps: 10 });
    expect(inc.working[0].logged?.rpe).toBe(7.5);
    expect(inc.working[3]).toMatchObject({ label: "4", weightKg: 12.5, reps: 12 });
  });

  it("respects warm-ups switched off", () => {
    const off = { ...incline, exercise: { ...incline.exercise, warmupEnabled: false } };
    expect(buildSession([off], new Map(), [])[0].warmups).toEqual([]);
  });
});

describe("carryWeightForward", () => {
  const row = (setNo: number, weightKg: number | null, extra: Partial<Row> = {}): Row => ({
    key: `s${setNo}`,
    setType: "working",
    setNo,
    label: String(setNo),
    weightKg,
    addedKg: 0,
    reps: 10,
    logged: null,
    ...extra,
  });
  const logged = (setNo: number, weightKg: number) =>
    ({ id: `l${setNo}`, exerciseId: "x", setNo, setType: "working", weightKg, addedKg: 0, reps: 10, rpe: null }) as const;

  it("set 1 at 15 kg, set 2 at 17.5 kg: set 3 follows to 17.5 kg", () => {
    const rows = [row(1, 15, { logged: logged(1, 15) }), row(2, 17.5, { logged: logged(2, 17.5) }), row(3, 15), row(4, 15)];
    const out = carryWeightForward(rows, { setNo: 2, weightKg: 17.5, addedKg: 0 });
    expect(out.map((r) => r.weightKg)).toEqual([15, 17.5, 17.5, 17.5]);
    expect(out.map((r) => r.reps)).toEqual([10, 10, 10, 10]);
  });

  it("keeps weights typed by hand, logged sets and earlier sets", () => {
    const rows = [row(1, 15), row(2, 17.5, { logged: logged(2, 17.5) }), row(3, 20, { weightEdited: true }), row(4, 15, { logged: logged(4, 15) })];
    const out = carryWeightForward(rows, { setNo: 2, weightKg: 17.5, addedKg: 0 });
    expect(out.map((r) => r.weightKg)).toEqual([15, 17.5, 20, 15]);
  });

  it("takes the reps too when the weight changes: 15 kg x 10 on set 2 makes set 3 15 kg x 10", () => {
    const rows = [
      row(1, 12.5, { reps: 12, logged: { ...logged(1, 12.5), reps: 12 } }),
      row(2, 15, { reps: 10, weightEdited: true, logged: { ...logged(2, 15), reps: 10 } }),
      row(3, 12.5, { reps: 12 }),
    ];
    const out = carryWeightForward(rows, { setNo: 2, weightKg: 15, addedKg: 0, reps: 10 });
    expect(out[2]).toMatchObject({ weightKg: 15, reps: 10 });
  });

  it("leaves reps alone when the weight stays the same, or when they were changed by hand", () => {
    const same = carryWeightForward([row(1, 15), row(2, 15, { reps: 12 })], { setNo: 1, weightKg: 15, addedKg: 0, reps: 9 });
    expect(same[1].reps).toBe(12);
    const typed = carryWeightForward([row(1, 15), row(2, 12.5, { reps: 8, repsEdited: true })], { setNo: 1, weightKg: 15, addedKg: 0, reps: 10 });
    expect(typed[1]).toMatchObject({ weightKg: 15, reps: 8 });
  });

  it("carries the pin add-on too", () => {
    const out = carryWeightForward([row(1, 22.5), row(2, 22.5)], { setNo: 1, weightKg: 22.5, addedKg: 3.75 });
    expect(out[1]).toMatchObject({ weightKg: 22.5, addedKg: 3.75 });
  });
});

describe("nextOpenExercise", () => {
  const ex = (exerciseId: string, done: boolean[]) => ({
    exerciseId,
    working: done.map((d, i) => ({
      key: `${exerciseId}${i}`, setType: "working" as const, setNo: i + 1, label: String(i + 1),
      weightKg: 10, addedKg: 0, reps: 10,
      logged: d ? { id: `${exerciseId}${i}`, exerciseId, setNo: i + 1, setType: "working" as const, weightKg: 10, addedKg: 0, reps: 10, rpe: null } : null,
    })),
  });

  it("opens the first unfinished exercise", () => {
    expect(nextOpenExercise([ex("a", [true, true]), ex("b", [true, false]), ex("c", [false])])).toBe("b");
    expect(nextOpenExercise([ex("a", [false]), ex("b", [false])])).toBe("a");
  });

  it("after finishing one, moves to the next unfinished, wrapping to skipped ones", () => {
    const list = [ex("a", [false]), ex("b", [true]), ex("c", [true]), ex("d", [false])];
    expect(nextOpenExercise(list, 2)).toBe("d");
    expect(nextOpenExercise([ex("a", [false]), ex("b", [true]), ex("c", [true])], 2)).toBe("a");
  });

  it("null when everything is done", () => {
    expect(nextOpenExercise([ex("a", [true]), ex("b", [true])], 1)).toBeNull();
    expect(nextOpenExercise([ex("a", [true])])).toBeNull();
  });
});

describe("nextWarmupRow (Add warm-up)", () => {
  const working = [{ key: "dips-s1", setType: "working", setNo: 1, label: "1", weightKg: 20, addedKg: 0, reps: 10, logged: null }] as Row[];
  const opts = { targetReps: 10, equipment: "machine" };

  it("adds 50% x 10, then 75% x 5, then repeats the last one", () => {
    const w1 = nextWarmupRow("dips", [], working, opts);
    expect([w1.label, w1.setType, w1.weightKg, w1.reps]).toEqual(["W1", "warmup", 10, 10]);
    const w2 = nextWarmupRow("dips", [w1], working, opts);
    expect([w2.label, w2.weightKg, w2.reps]).toEqual(["W2", 15, 5]);
    const w3 = nextWarmupRow("dips", [w1, w2], working, opts);
    expect([w3.label, w3.weightKg, w3.reps]).toEqual(["W3", 15, 5]);
  });

  it("leaves the weight blank for bodyweight or with no weight yet", () => {
    expect(nextWarmupRow("dips", [], working, { ...opts, equipment: "bodyweight" }).weightKg).toBeNull();
    const blank = [{ ...working[0], weightKg: null }];
    expect(nextWarmupRow("dips", [], blank, opts)).toMatchObject({ weightKg: null, reps: 10 });
  });

  it("brings back warm-ups added by hand when a workout is resumed", () => {
    // Lateral Raise is not first, so it plans no warm-up; one was added and logged.
    const [, lat] = buildSession([incline, lateral], new Map(), [set("lateral", "warmup", 1, 2.5, 15)]);
    expect(lat.warmups.map((w) => [w.label, w.weightKg, w.reps, Boolean(w.logged)])).toEqual([["W1", 2.5, 15, true]]);
  });
});


describe("skipping working sets", () => {
  it("finishes an exercise after one logged set and two skipped sets, without logging the skips", () => {
    const [ex] = buildSession([incline], new Map(), [set("incline", "working", 1, 15, 10)]);
    ex.working[1].skipped = true;
    ex.working[2].skipped = true;
    expect(isExerciseDone(ex)).toBe(true);
    expect(nextOpenExercise([ex])).toBeNull();
    expect(ex.working.filter((r) => r.logged)).toHaveLength(1);
    ex.working[2].skipped = false;
    expect(isExerciseDone(ex)).toBe(false);
    expect(nextOpenExercise([ex])).toBe("incline");
  });
});

describe("workoutMove", () => {
  const ids = ["a", "b", "c", "d"];
  it("swaps with the neighbour when nothing is started", () => {
    expect(workoutMove(ids, new Set(), "c", -1)).toEqual(["a", "c", "b", "d"]);
    expect(workoutMove(ids, new Set(), "a", 1)).toEqual(["b", "a", "c", "d"]);
  });
  it("skips started exercises so the move shows on screen", () => {
    // A and C started: the screen shows A, C, B, D. Moving D up must put it above B.
    const next = workoutMove(ids, new Set(["a", "c"]), "d", -1)!;
    expect(next).toEqual(["a", "d", "b", "c"]);
    expect(workoutOrder(4, [0, 3]).map((i) => next[i])).toEqual(["a", "c", "d", "b"]);
  });
  it("cannot move a started exercise or past the ends", () => {
    expect(workoutMove(ids, new Set(["c"]), "c", -1)).toBeNull();
    expect(workoutMove(ids, new Set(["a"]), "b", -1)).toBeNull();
    expect(workoutMove(ids, new Set(), "d", 1)).toBeNull();
    expect(workoutMove(ids, new Set(), "x", 1)).toBeNull();
  });
});

describe("workoutOrder", () => {
  it("keeps the plan when nothing is started", () => {
    expect(workoutOrder(3, [])).toEqual([0, 1, 2]);
  });
  it("moves an exercise done early above the ones skipped past", () => {
    // Plan: Lateral Raise (0), Pec Deck (1), Rows (2). Cable busy: Pec Deck first.
    expect(workoutOrder(3, [1])).toEqual([1, 0, 2]);
    expect(workoutOrder(3, [1, 0])).toEqual([1, 0, 2]);
    expect(workoutOrder(4, [0, 2])).toEqual([0, 2, 1, 3]);
  });
  it("ignores repeats and indexes out of range", () => {
    expect(workoutOrder(2, [1, 1, 5, -1])).toEqual([1, 0]);
  });
});

describe("startedIndexes", () => {
  it("lists exercises by their first logged set", () => {
    const ids = ["lateral", "pec", "row"];
    const logged = [{ exerciseId: "pec" }, { exerciseId: "pec" }, { exerciseId: "lateral" }, { exerciseId: "other" }];
    expect(startedIndexes(ids, logged)).toEqual([1, 0]);
  });
});

describe("setsView", () => {
  const row = (key: string, logged: boolean) => ({ key, logged: logged ? { id: key } : null }) as unknown as Row;
  const none = { warmupsSkipped: false, warmupsShown: false, warmupsHidden: false };
  const ex = (w: boolean[], k: boolean[]) => ({ warmups: w.map((l, i) => row(`w${i}`, l)), working: k.map((l, i) => row(`s${i}`, l)) });

  it("shows warm-ups first with the working sets open too", () => {
    expect(setsView(ex([false, false], [false, false]), none)).toEqual({ warmups: "rows", working: "rows" });
    expect(setsView(ex([true, false], [false]), none)).toEqual({ warmups: "rows", working: "rows" });
  });
  it("folds the warm-ups and opens the working sets once warm-ups are done or skipped", () => {
    expect(setsView(ex([true, true], [false]), none)).toEqual({ warmups: "line", working: "rows" });
    expect(setsView(ex([false], [false]), { ...none, warmupsSkipped: true })).toEqual({ warmups: "none", working: "rows" });
  });
  it("never hides working sets once one is logged", () => {
    expect(setsView(ex([true, false], [true, false]), none)).toEqual({ warmups: "line", working: "rows" });
  });
  it("follows the person's own open and fold", () => {
    expect(setsView(ex([false], [false]), { ...none, warmupsHidden: true })).toEqual({ warmups: "line", working: "rows" });
    expect(setsView(ex([true], [false]), { ...none, warmupsShown: true })).toEqual({ warmups: "rows", working: "rows" });
  });
  it("has nothing to fold without warm-ups", () => {
    expect(setsView(ex([], [false]), none)).toEqual({ warmups: "none", working: "rows" });
  });
});

describe("nextAction", () => {
  const row = (key: string, logged: boolean, skipped = false) => ({ key, logged: logged ? { id: key } : null, skipped }) as unknown as Row;
  const ex = (id: string, w: boolean[], k: boolean[]) => ({ exerciseId: id, warmups: w.map((l, i) => row(`${id}w${i}`, l)), working: k.map((l, i) => row(`${id}s${i}`, l)) });
  const none = { warmupsSkipped: false, warmupsShown: false, warmupsHidden: false };
  const viewsFor = (list: ReturnType<typeof ex>[]) => (i: number) => setsView(list[i], none);

  it("logs the next warm-up while warm-ups come first, then the working sets", () => {
    const list = [ex("a", [true, false], [false, false])];
    expect(nextAction(list, [0], 0, viewsFor(list))).toMatchObject({ kind: "log", row: { key: "aw1" } });
    const done = [ex("a", [true, true], [true, false])];
    expect(nextAction(done, [0], 0, viewsFor(done))).toMatchObject({ kind: "log", row: { key: "as1" } });
  });
  it("skips skipped sets", () => {
    const list = [ex("a", [], [true, false, false])];
    list[0].working[1] = row("as1", false, true);
    expect(nextAction(list, [0], 0, viewsFor(list))).toMatchObject({ kind: "log", row: { key: "as2" } });
  });
  it("opens the next unfinished exercise in screen order, then finishes", () => {
    const list = [ex("a", [], [true]), ex("b", [], [true]), ex("c", [], [false])];
    expect(nextAction(list, [2, 0, 1], 0, viewsFor(list))).toEqual({ kind: "open", exIndex: 2 });
    expect(nextAction(list, [0, 1, 2], -1, viewsFor(list))).toEqual({ kind: "open", exIndex: 2 });
    const all = [ex("a", [], [true]), ex("b", [], [true])];
    expect(nextAction(all, [0, 1], 1, viewsFor(all))).toEqual({ kind: "finish" });
  });
});

describe("drop sets", () => {
  const parent = { key: "b-s2", setType: "working", setNo: 2, label: "2", weightKg: 80, addedKg: 0, reps: 8, logged: { id: "p", exerciseId: "b", setNo: 2, setType: "working", weightKg: 80, addedKg: 0, reps: 6, rpe: null } } as Row;
  it("prefills about 20% lighter, rounded down to the step, with a few more reps", () => {
    expect(nextDropRow("b", parent, [], 2.5)).toMatchObject({ setType: "drop", setNo: 2, label: "D", weightKg: 62.5, reps: 9, logged: null });
    expect(nextDropRow("b", parent, [], 5).weightKg).toBe(60);
  });
  it("drops again from the last drop for a double drop", () => {
    const first = { ...nextDropRow("b", parent, [], 2.5), logged: { id: "d", exerciseId: "b", setNo: 2, setType: "drop", weightKg: 62.5, addedKg: 0, reps: 6, rpe: null } } as Row;
    const second = nextDropRow("b", parent, [first], 2.5);
    expect(second.weightKg).toBe(50);
    expect(second.key).not.toBe(first.key);
  });
  it("always goes lighter, and keeps bodyweight as bodyweight", () => {
    expect(nextDropRow("b", { ...parent, logged: { ...parent.logged!, weightKg: 5 } }, [], 2.5).weightKg).toBe(2.5);
    expect(nextDropRow("b", { ...parent, logged: { ...parent.logged!, weightKg: null } }, [], 2.5).weightKg).toBeNull();
  });
  it("fits weight-and-reps exercises only", () => {
    expect(canDrop({ tracking: "reps", loadMode: "standard" })).toBe(true);
    expect(canDrop({ tracking: "time" })).toBe(false);
    expect(canDrop({ loadMode: "assisted" })).toBe(false);
  });
  it("brings logged drop sets back under their set after a reload", () => {
    const item = { exercise: { id: "b", name: "Bench", equipment: "barbell", warmupEnabled: false, warmupTemplate: null }, targetSets: 2, targetReps: 8, restSec: null };
    const logged = [
      { id: "1", exerciseId: "b", setNo: 1, setType: "working" as const, weightKg: 80, addedKg: 0, reps: 8, rpe: null },
      { id: "2", exerciseId: "b", setNo: 1, setType: "drop" as const, weightKg: 60, addedKg: 0, reps: 8, rpe: null },
      { id: "3", exerciseId: "b", setNo: 1, setType: "drop" as const, weightKg: 45, addedKg: 0, reps: 6, rpe: null },
    ];
    const [ex] = buildSession([item], new Map(), logged);
    expect(ex.drops?.map((d) => [d.key, d.weightKg, d.logged?.id])).toEqual([["b-d1-1", 60, "2"], ["b-d1-2", 45, "3"]]);
    expect(ex.working.find((r) => r.setNo === 1)?.logged?.id).toBe("1");
  });
});

describe("dropReps", () => {
  it("adds reps for the lighter weight, more after an easier set", () => {
    // 63 kg x 12 felt Good, dropping to 50 kg: 17.
    expect(dropReps({ fromKg: 63, reps: 12, rpe: 7.5, toKg: 50, afterDrop: false })).toBe(17);
    expect(dropReps({ fromKg: 63, reps: 12, rpe: 9, toKg: 50, afterDrop: false })).toBe(15);
    expect(dropReps({ fromKg: 63, reps: 12, rpe: 10, toKg: 50, afterDrop: false })).toBe(12);
  });
  it("adds fewer after an earlier drop and caps at half again", () => {
    expect(dropReps({ fromKg: 50, reps: 17, rpe: null, toKg: 40, afterDrop: true })).toBe(20);
    expect(dropReps({ fromKg: 100, reps: 4, rpe: 6, toKg: 50, afterDrop: false })).toBe(6);
  });
  it("keeps the reps for bodyweight or no lighter weight", () => {
    expect(dropReps({ fromKg: null, reps: 10, rpe: 7.5, toKg: null, afterDrop: false })).toBe(10);
    expect(dropReps({ fromKg: 5, reps: 10, rpe: 7.5, toKg: 5, afterDrop: false })).toBe(10);
  });
});

describe("upNextText", () => {
  const name = (i: number) => ["Bench Press", "Lateral Raise"][i];
  const row = (over: Partial<Row>) => ({ key: "k", setType: "working", setNo: 2, label: "2", weightKg: 82.5, addedKg: 0, reps: 4, logged: null, ...over }) as Row;
  it("names the exercise, the set and what to do", () => {
    expect(upNextText({ kind: "log", exIndex: 0, row: row({}) }, name, () => "82.5 kg × 4")).toBe("Next: Bench Press, set 2 · 82.5 kg × 4");
    expect(upNextText({ kind: "log", exIndex: 1, row: row({ setType: "warmup", setNo: 1, label: "W1" }) }, name, () => "")).toBe("Next: Lateral Raise, warm-up 1");
  });
  it("points to the next exercise, then the finish", () => {
    expect(upNextText({ kind: "open", exIndex: 1 }, name, () => "")).toBe("Next: Lateral Raise");
    expect(upNextText({ kind: "finish" }, name, () => "")).toBe("Next: finish workout");
  });
});
