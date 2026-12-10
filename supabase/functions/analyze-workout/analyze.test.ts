import { describe, expect, it, vi } from "vitest";
import { analyzeWorkout, loadWorkout, analyzeWeek, WEEK_PROMPT, buildSummary, sameDayLines, SYSTEM_PROMPT, compareWithPlan, compareWithPrevious, MODELS, PAID_MODEL, parseReview, saveReview, planSlots, sessionStats, type WorkoutData } from "./analyze";

const ENV = { SUPABASE_URL: "https://db.example", SUPABASE_SERVICE_ROLE_KEY: "service-123", OPENROUTER_API_KEY: "or-key-123" };

const set = (exercise: string, weightKg: number | null, reps: number, rpe: number | null = null, setNo = 1) => ({
  exercise,
  equipment: weightKg === null ? "bodyweight" : "barbell",
  perHand: false,
  setNo,
  weightKg,
  addedKg: 0,
  reps,
  rpe,
});

const DATA: WorkoutData = {
  userId: "u1",
  dayName: "Push",
  startedAt: "2026-10-14T09:00:00Z",
  endedAt: "2026-10-14T09:52:00Z",
  today: [set("Bench Press", 82.5, 6, 7.5, 1), set("Bench Press", 82.5, 5, 9, 2), set("Dips", null, 12)],
  last: { "Bench Press": [set("Bench Press", 80, 6, null, 1), set("Bench Press", 80, 6, null, 2)] },
  bestBefore: { "Bench Press": 80 },
  notes: { "Bench Press": "Left shoulder a bit tight" },
};

describe("buildSummary", () => {
  it("lists each exercise against last time, with feel, records and notes", () => {
    expect(buildSummary(DATA)).toBe(
      [
        "Session: Push, 52 min.",
        '- Bench Press (barbell): today 82.5kgx6, 82.5kgx5; felt good, hard; last time 80kgx6, 80kgx6; above observed earlier base load (was 80kg); note: "Left shoulder a bit tight".',
        "- Dips (bodyweight): today bodyweightx12; first time logged.",
      ].join("\n"),
    );
  });
});

describe("same day last time", () => {
  const previous = {
    startedAt: "2026-10-07T09:00:00Z",
    endedAt: "2026-10-07T09:48:00Z",
    sets: [set("Bench Press", 80, 6, null, 1), set("Bench Press", 80, 6, null, 2), set("Cable Fly", 20, 12, null, 1)],
  };
  it("counts sets and weight moved, doubling per-hand loads", () => {
    expect(sessionStats([set("Bench Press", 80, 6), { ...set("Curl", 10, 10), perHand: true }, set("Dips", null, 12)])).toEqual({
      sets: 3,
      dropSets: 0,
      volumeKg: 680,
      dropVolumeKg: 0,
    });
  });
  it("compares today with the last session of the same day", () => {
    expect(compareWithPrevious({ ...DATA, previous })).toEqual([
      "Last Push session, 7 days earlier: 48 min, 3 working sets, 1,200 kg moved.",
      "Today against it: 3 working sets, 908 kg moved (-24%).",
      "Done last Push but not today: Cable Fly.",
      "New compared with last Push: Dips.",
    ]);
  });
  it("adds nothing without an earlier session, and leads the summary when there is one", () => {
    expect(compareWithPrevious(DATA)).toEqual([]);
    expect(buildSummary({ ...DATA, previous }).split("\n")[1]).toBe("Last Push session, 7 days earlier: 48 min, 3 working sets, 1,200 kg moved.");
  });
});

describe("buildSummary privacy", () => {
  it("strips contact details from notes", () => {
    const text = buildSummary({ ...DATA, notes: { "Bench Press": "Trainer is jo@gym.com, 07700 900123" } });
    expect(text).toContain('note: "Trainer is [email], [phone]"');
  });
});

describe("parseReview", () => {
  it("reads JSON wrapped in other text or thinking, and tidies dashes", () => {
    expect(parseReview('<think>hmm {"x":1}</think>Sure! {"title":"Solid push day","summary":"Bench went up — nice."}')).toEqual({
      title: "Solid push day",
      summary: "Bench went up, nice.",
    });
  });
  it("rejects replies without a usable title and summary", () => {
    expect(parseReview(null)).toBeNull();
    expect(parseReview("no json here")).toBeNull();
    expect(parseReview('{"title": "", "summary": "x"}')).toBeNull();
    expect(parseReview('{"title": 3, "summary": "x"}')).toBeNull();
    expect(parseReview('{"title": "...", "summary": "..."}')).toBeNull();
  });
  it("finds the answer at the end of thinking that quotes the prompt", () => {
    const reasoning = 'Format is {"title": "...", "summary": "..."}. Bench {went} up. {"title":"Bench up","summary":"82.5kg for 6."}';
    expect(parseReview(reasoning)).toEqual({ title: "Bench up", summary: "82.5kg for 6." });
  });
  it("keeps rich sections, rejects broken structures and leaves old stored reviews readable", () => {
    const analysis = { highlights: ["80kg for six reps became 82.5kg for six."], watch: "One comparison is preliminary.", nextFocus: "Repeat the next planned target." };
    const value = { title: "Bench moving", summary: "A small like-for-like improvement.", analysis, longerTerm: { title: "A baseline", summary: "Repeated sessions help establish a trend.", ...analysis } };
    expect(parseReview(JSON.stringify(value))).toEqual(value);
    expect(parseReview(JSON.stringify({ ...value, analysis: { ...analysis, highlights: [] } }))).toBeNull();
    expect(parseReview(JSON.stringify({ title: "Older review", summary: "Still available." }))).toEqual({ title: "Older review", summary: "Still available." });
  });
});

/** A fake PostgREST plus OpenRouter. */
function fakeFetch(modelReplies: (Response | Error)[]) {
  const replies = [...modelReplies];
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url.startsWith("https://openrouter.ai")) {
      const next = replies.shift() ?? new Response("{}", { status: 500 });
      if (next instanceof Error) throw next;
      return next;
    }
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    if (url.includes("/workouts?user_id=") && url.includes("source=eq.app")) return json([]); // no other sessions that day
    if (url.includes("/workouts?user_id=")) {
      return json([{ id: "w0", started_at: "2026-10-07T09:00:00Z", ended_at: "2026-10-07T09:50:00Z" }]);
    }
    if (url.includes("/workouts?")) {
      return json([{ user_id: "u1", routine_id: "r1", started_at: DATA.startedAt, ended_at: DATA.endedAt, routines: { name: "Push" } }]);
    }
    if (url.includes("/sets?workout_id=eq.w0")) {
      return json([
        { workout_id: "w0", exercise_id: "e1", set_no: 1, weight_kg: "80.00", added_kg: "0", reps: 6, rpe: null, exercises: { name: "Bench Press", equipment: "barbell", per_hand: false } },
      ]);
    }
    if (url.includes("/sets?workout_id=")) {
      return json([
        { workout_id: "w1", exercise_id: "e1", set_no: 1, weight_kg: "82.50", added_kg: "0", reps: 6, rpe: "7.5", exercises: { name: "Bench Press", equipment: "barbell", per_hand: false } },
      ]);
    }
    if (url.includes("/sets?user_id=")) {
      return json([
        { workout_id: "w0", exercise_id: "e1", set_no: 1, weight_kg: "80.00", added_kg: "0", reps: 6, rpe: null, exercises: { name: "Bench Press", equipment: "barbell", per_hand: false } },
      ]);
    }
    if (url.includes("/routine_exercises?")) return json([{ sort_order: 0, exercises: { name: "Bench Press" } }, { sort_order: 1, exercises: { name: "Dips" } }]);
    if (url.includes("/exercise_notes?")) return json([]);
    if (url.includes("/insights?")) return new Response(null, { status: 201 });
    return new Response("not found", { status: 404 });
  });
}

const modelOk = (content: string, model = MODELS[0]) => {
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(content); } catch { return new Response(JSON.stringify({ model, choices: [{ message: { content } }] })); }
  const analysis = { highlights: ["Bench load increased from 80kg to 82.5kg, with one fewer total rep."], watch: "A load increase with fewer reps is not a proven strength trend.", nextFocus: "Repeat the load and aim to maintain reps across sets." };
  const answer = { ...raw, analysis, longerTerm: { ...raw, ...analysis } };
  return new Response(JSON.stringify({ model, choices: [{ message: { content: JSON.stringify(answer) } }] }), { status: 200 });
};

describe("analyzeWorkout", () => {
  it("saves the first usable review as a workout_review insight", async () => {
    const fetchFn = fakeFetch([modelOk('{"title":"Bench is moving","summary":"82.5kg for 6, up from 80."}')]);
    expect(await analyzeWorkout(ENV, fetchFn, "w1", () => {})).toBe("saved");

    const modelCall = fetchFn.mock.calls.find(([u]) => String(u).startsWith("https://openrouter.ai"))!;
    const sent = JSON.parse(String(modelCall[1]?.body));
    expect(sent.model).toBe(MODELS[0]);
    expect(sent.messages[1].content).toContain("Bench Press (barbell): today 82.5kgx6");
    expect(sent.messages[1].content).toContain("Last Push session, 7 days earlier: 50 min, 1 working set, 480 kg moved.");
    expect(sent.messages[1].content).toContain("Today against it: 1 working set, 495 kg moved (+3%).");
    const prevQuery = fetchFn.mock.calls.map(([u]) => String(u)).find((u) => u.includes("/workouts?user_id="))!;
    expect(prevQuery).toContain("routine_id=eq.r1");
    expect(prevQuery).toContain("started_at=lt.2026-10-14T09%3A00%3A00Z");
    const historyQuery = fetchFn.mock.calls.map(([u]) => String(u)).find(u => u.includes("sets?user_id="))!;
    expect(historyQuery).toContain("workouts.started_at=lt.2026-10-14T09%3A00%3A00Z");
    expect(sent.messages[1].content).not.toContain("u1");
    expect((modelCall[1]?.headers as Record<string, string>).Authorization).toBe("Bearer or-key-123");

    const save = fetchFn.mock.calls.find(([u]) => String(u).includes("/insights?"))!;
    expect(JSON.parse(String(save[1]?.body))).toMatchObject({
      user_id: "u1",
      kind: "workout_review",
      workout_id: "w1",
      period_start: "2026-10-14",
      title: "Bench is moving",
      generated_by: "openrouter",
      details: { model: MODELS[0] },
    });
  });

  it("falls back to the next model when one is busy, broken or rambling", async () => {
    const fetchFn = fakeFetch([
      new Response("rate limited", { status: 429 }),
      modelOk("I think the session was good."),
      modelOk('{"title":"Good session","summary":"Steady work."}', MODELS[2]),
    ]);
    const log = vi.fn();
    expect(await analyzeWorkout(ENV, fetchFn, "w1", log)).toBe("saved");
    const models = fetchFn.mock.calls
      .filter(([u]) => String(u).startsWith("https://openrouter.ai"))
      .map(([, init]) => JSON.parse(String(init?.body)).model);
    // The paid model goes first (no long thinking, short replies); free ones back it up.
    expect(models).toEqual(MODELS.slice(0, 3));
    expect(models[0]).toBe(PAID_MODEL);
    const paid = fetchFn.mock.calls.map(([, init]) => JSON.parse(String(init?.body ?? "{}"))).find((b) => b.model === PAID_MODEL);
    expect(paid.reasoning).toEqual({ enabled: false });
    expect(paid.max_tokens).toBe(1100);
    expect(log).toHaveBeenCalledWith("analyze-workout: model refused", { model: MODELS[0], status: 429, reason: "rate limited" });
  });

  it("saves nothing when every model fails, and never leaks the key", async () => {
    const fetchFn = fakeFetch([new TypeError("boom or-key-123"), new Response("", { status: 500 }), new Response("", { status: 503 })]);
    const log = vi.fn();
    expect(await analyzeWorkout(ENV, fetchFn, "w1", log)).toBe("no review");
    expect(fetchFn.mock.calls.some(([u]) => String(u).includes("/insights?"))).toBe(false);
    expect(JSON.stringify(log.mock.calls)).not.toContain("or-key-123");
  });
});

describe("compareWithPlan", () => {
  const today = (names: string[]) => names.map((exercise, i) => ({ ...DATA.today[0], exercise, setNo: i + 1 }));

  it("lists what the plan had but today did not, and extras", () => {
    const d = { ...DATA, dayName: "Lower 1", plan: ["Leg Press", "Leg Extension", "Pallof Press"], today: today(["Leg Press", "Leg Extension", "Parallel bar Dips"]) };
    expect(compareWithPlan(d)).toEqual([
      "In the Lower 1 plan but not done today: Pallof Press.",
      "Done today but not in the plan: Parallel bar Dips.",
    ]);
  });

  it("counts any alternate of a slot as done", () => {
    const d = { ...DATA, dayName: "Upper 2", plan: [["Lat Pulldown", "Pull-up"], "Machine Row"], today: today(["Pull-up", "Machine Row"]) };
    expect(compareWithPlan(d)).toEqual(["Every exercise in the Upper 2 plan was done."]);
    expect(compareWithPlan({ ...d, today: today(["Machine Row"]) })).toEqual(["In the Upper 2 plan but not done today: Lat Pulldown or Pull-up."]);
  });

  it("reads a day's slots with their alternates", () => {
    expect(
      planSlots([
        { exercises: { name: "Lat Pulldown" }, routine_exercise_alternates: [{ exercises: { name: "Pull-up" } }] },
        { exercises: { name: "Machine Row" }, routine_exercise_alternates: [] },
        { exercises: { name: "Shrug" } },
        { exercises: null },
      ]),
    ).toEqual([["Lat Pulldown", "Pull-up"], "Machine Row", "Shrug"]);
  });

  it("never calls last time's off-plan lifts skipped, and flags a different session", () => {
    const prevSets = ["Leg Press", "Bayesian Curl", "Machine Row", "Rear Delt Fly"].map((exercise, i) => ({ ...DATA.today[0], exercise, setNo: i + 1 }));
    const d = {
      ...DATA,
      dayName: "Lower 1",
      plan: ["Leg Press", "Leg Extension"],
      today: today(["Leg Press", "Leg Extension"]),
      previous: { startedAt: "2026-10-07T09:00:00Z", endedAt: "2026-10-07T09:50:00Z", sets: prevSets },
    };
    const text = buildSummary(d);
    expect(text).toContain("Every exercise in the Lower 1 plan was done.");
    expect(text).toContain("Last Lower 1 had mostly different exercises (1 of 4 in common), so the totals are not like for like.");
    expect(text).not.toContain("but not today");
  });
});

describe("body weight", () => {
  const dips = { ...DATA.today[0], exercise: "Dips", equipment: "bodyweight", weightKg: null, addedKg: 0, reps: 10 };

  it("counts body weight plus add-on as the load of bodyweight sets", () => {
    expect(sessionStats([dips, { ...dips, addedKg: 5 }], 75).volumeKg).toBe(750 + 800);
    expect(sessionStats([dips]).volumeKg).toBe(0);
  });

  it("tells the model the body weight when bodyweight exercises were done", () => {
    const text = buildSummary({ ...DATA, today: [dips], bodyWeightKg: 74.8 });
    expect(text).toContain("Body weight: 74.8kg (the load of bodyweight exercises, plus any add-on).");
    expect(text).toContain("Dips (bodyweight): today bodyweightx10");
    expect(buildSummary({ ...DATA, today: DATA.today.filter(s => s.weightKg !== null), bodyWeightKg: 74.8 })).not.toContain("Body weight:");
  });
});

describe("timed sets", () => {
  it("describes a plank as seconds held and counts it as a set", () => {
    const plank = { ...DATA.today[0], exercise: "Plank", equipment: "bodyweight", weightKg: null, addedKg: 0, reps: null, durationSec: 45 };
    expect(buildSummary({ ...DATA, today: [plank] })).toContain("Plank (bodyweight): today 45s hold");
    expect(sessionStats([plank]).sets).toBe(1);
  });
});


describe("weekly analysis", () => {
  it("uses the full week, excludes warm-ups and deleted sets, and saves a separate snapshot", async () => {
    const working = { workout_id: "w1", exercise_id: "e1", set_no: 1, weight_kg: 20, added_kg: 0, reps: 10, duration_sec: null, rpe: 8, exercises: { name: "Bench", equipment: "barbell", per_hand: false }, set_type: "working", deleted_at: null };
    const fetchFn = vi.fn<typeof fetch>(async (url, init) => {
      if (String(url).includes("/workouts?")) return Response.json([
        { id: "w1", started_at: DATA.startedAt, ended_at: DATA.endedAt, routines: { name: "Push" }, sets: [working, { ...working, exercises: { ...working.exercises, name: "Warmup" }, set_type: "warmup" }] },
        { id: "w2", started_at: "2026-10-15T09:00:00Z", ended_at: "2026-10-15T10:00:00Z", routines: { name: "Pull" }, sets: [{ ...working, exercises: { ...working.exercises, name: "Row" } }, { ...working, exercises: { ...working.exercises, name: "Deleted" }, deleted_at: DATA.endedAt }] },
      ]);
      if (String(url).startsWith("https://openrouter.ai")) {
        const body = JSON.parse(String(init?.body));
        expect(body.messages[0].content).toBe(WEEK_PROMPT);
        expect(body.messages[1].content).toContain("Completed sessions so far: 2");
        expect(body.messages[1].content).toContain("Bench");
        expect(body.messages[1].content).toContain("Row");
        expect(body.messages[1].content).not.toContain("Warmup");
        expect(body.messages[1].content).not.toContain("Deleted");
        return modelOk('{"title":"Steady week","summary":"Keep a rest day between hard sessions."}');
      }
      return new Response(null, { status: 201 });
    });
    await analyzeWeek(ENV, fetchFn, "w1", DATA, () => {});
    const query = String(fetchFn.mock.calls[0][0]);
    expect(query).toContain("user_id=eq.u1");
    expect(query).toContain("source=eq.app&cancelled_at=is.null&ended_at=not.is.null");
    expect(query).toContain("started_at=gte.2026-10-11T18%3A30%3A00.000Z");
    expect(query).toContain("started_at=lt.2026-10-18T18%3A30%3A00.000Z");
    const saved = JSON.parse(String(fetchFn.mock.calls.at(-1)![1]?.body));
    expect(saved).toMatchObject({ kind: "weekly_review", workout_id: "w1", period_start: "2026-10-12", period_end: "2026-10-18", details: { workoutCount: 2, coveredThrough: "2026-10-15T10:00:00Z" } });
    expect(saved.details.analysisVersion).toBe(2);
    expect(saved.details.longerTerm).toBeTruthy();
    expect(saved).not.toHaveProperty("analysis");
    expect(saved).not.toHaveProperty("longerTerm");
  });

  it("runs after saving the workout review and isolates a failed weekly request", async () => {
    const base = fakeFetch([modelOk('{"title":"Good session","summary":"Steady work."}')]);
    const fetchFn = vi.fn<typeof fetch>(async (url, init) => {
      if (String(url).includes("&source=eq.app&")) {
        expect(base.mock.calls.some(([, options]) => String(options?.body).includes('"kind":"workout_review"'))).toBe(true);
        throw new Error("weekly read failed");
      }
      return base(url, init);
    });
    const log = vi.fn();
    expect(await analyzeWorkout(ENV, fetchFn, "w1", log)).toBe("saved");
    expect(log).toHaveBeenCalledWith("analyze-workout: weekly review failed");
  });
});

it("uses optional energy, redacted session notes and actual planned set targets", () => {
  const text = buildSummary({ ...DATA, energy: 2, sessionNote: "A short day; ask coach@example.com", planTargets: [{ names: ["Bench Press"], sets: 3, reps: 6, tracking: "reps" }] });
  expect(text).toContain("Planned Bench Press: 3 sets of 6 reps; 2 working sets logged in this session.");
  expect(text).toContain("Self-reported energy: 2/5");
  expect(text).toContain("A short day; ask [email]");
  expect(text).not.toContain("coach@example.com");
});

it("does not call work missing when it was logged in another session that day", () => {
  const lines = compareWithPlan({ ...DATA, plan: ["Bench Press", "Pull Up"], sameDay: [{ startedAt: DATA.startedAt, name: "Morning", sets: [set("Pull Up", null, 6)] }] });
  expect(lines).toContain("Every exercise in the Push plan was done.");
});

it("does not invent historical plan adherence from today's routine", () => {
  const lines = compareWithPlan({ ...DATA, plan: ["Bench Press", "Cable Fly"], planReference: true });
  expect(lines.join(" ")).toContain("Not confirmed as the historical prescription");
  expect(lines.join(" ")).not.toContain("but not done today");
});

it("does not start an expired weekly model job", async () => {
  const fetchFn = vi.fn<typeof fetch>();
  await analyzeWeek(ENV, fetchFn, "w1", DATA, () => {}, Date.now() - 1);
  expect(fetchFn).not.toHaveBeenCalled();
});

it("analyses an ad hoc custom session against its reviewed prescription, with actual exercise history",async()=>{
  const base=fakeFetch([modelOk('{"title":"Custom session complete","summary":"Pressing work logged."}')]);
  const json=(x:unknown)=>new Response(JSON.stringify(x));
  const fetchFn=vi.fn<typeof fetch>(async(input,init)=>{
    const url=String(input);
    if(url.includes('/workout_customizations?'))return json([{name:'Upper today',items:[{exerciseId:'e1'},{exerciseId:'e2'}]}]);
    if(url.includes('/exercises?user_id='))return json([{id:'e1',name:'Bench Press'},{id:'e2',name:'Plank'}]);
    if(url.includes('/workouts?id='))return json([{user_id:'u1',routine_id:null,started_at:DATA.startedAt,ended_at:DATA.endedAt,routines:null}]);
    return base(input,init);
  });
  expect(await analyzeWorkout(ENV,fetchFn,'w1',()=>{})).toBe('saved');
  const call=base.mock.calls.find(([url])=>String(url).startsWith('https://openrouter.ai'))!;
  const summary=JSON.parse(String(call[1]?.body)).messages[1].content;
  expect(summary).toContain('Upper today');expect(summary).toContain('Plank');
  expect(fetchFn.mock.calls.some(([url])=>String(url).includes('/routine_exercises?'))).toBe(false);
  expect(fetchFn.mock.calls.find(([url])=>String(url).includes('/workout_customizations?'))?.[0]).toContain('user_id=eq.u1');
});

it("keeps frozen alternate choices available to the recap comparison",async()=>{
 const base=fakeFetch([]),json=(v:unknown)=>new Response(JSON.stringify(v));
 const f=vi.fn<typeof fetch>(async(input,init)=>{
  const url=String(input);
  if(url.includes("/workout_customizations?"))return json([{name:"Original Upper",items:[{exerciseId:"e1",alternateIds:["e2"]}]}]);
  if(url.includes("/exercises?user_id="))return json([{id:"e1",name:"Bench Press"},{id:"e2",name:"Push-up"}]);
  return base(input,init);
 });
 expect((await loadWorkout(ENV,f,"w1"))?.plan).toEqual([["Bench Press","Push-up"]]);
});

it("does not invent a plan comparison for an older session without a recorded prescription",async()=>{
 const base=fakeFetch([]),json=(v:unknown)=>new Response(JSON.stringify(v));
 const f=vi.fn<typeof fetch>(async(input,init)=>String(input).includes('/workout_customizations?')?json([{name:'Previous Upper',has_prescription:false,items:[]}]):base(input,init));
 const result=await loadWorkout(ENV,f,'w1');expect(result?.dayName).toBe('Previous Upper');expect(result?.plan).toBeNull();
});

describe("other sessions the same day", () => {
  const day: WorkoutData = {
    ...DATA,
    dayName: "Pull-ups",
    today: [set("Pull Up", null, 8, 9, 1), set("Pull Up", null, 7, 9, 2)],
    last: {},
    bestBefore: {},
    notes: {},
    sameDay: [{ startedAt: "2026-10-14T02:30:00Z", name: "Morning push-ups", sets: [set("Push Up", null, 20, 9.5, 1), set("Push Up", null, 18, 9.5, 2)] }],
  };
  it("lists the day's other sessions with their time in India and how they felt", () => {
    expect(sameDayLines(day)).toEqual(["Other sessions the same day:", "- 08:00 Morning push-ups: Push Up bodyweightx20, bodyweightx18 (felt hard)."]);
    expect(buildSummary(day)).toContain("Other sessions the same day:");
    expect(sameDayLines(DATA)).toEqual([]);
  });
  it("asks for a review of the whole day", () => {
    expect(SYSTEM_PROMPT).toContain("review the day as a whole");
  });
});

it("describes assistance as machine help and excludes it from lifted volume even with known bodyweight",()=>{
 const assisted={...set("Assisted dips",null,10),equipment:"machine",assistanceKg:25};
 const unassisted={...assisted,assistanceKg:0,setNo:2};
 const data={...DATA,today:[assisted,unassisted],bodyWeightKg:75,last:{"Assisted dips":[{...assisted,assistanceKg:30}]}};
 expect(sessionStats(data.today,75)).toEqual({sets:2,dropSets:0,volumeKg:0,dropVolumeKg:0});
 const summary=buildSummary(data);expect(summary).toContain("25kg assistance (machine help, not lifted load)x10");expect(summary).toContain("unassisted bodyweightx10");expect(summary).toContain("compare corresponding set numbers");
});

it("saves the revision loaded before generation so a later edit remains stale",async()=>{
 const fetchFn=vi.fn<typeof fetch>(async()=>new Response(null,{status:201}));
 const revision="2026-11-12T10:00:00.123456+00:00";
 await saveReview(ENV,fetchFn,"w1",{...DATA,setsChangedAt:revision},{title:"Saved review",summary:"Recorded before the next edit."},MODELS[0]);
 expect(JSON.parse(String(fetchFn.mock.calls[0][1]?.body)).details.setsChangedAt).toBe(revision);
});

describe("drop sets", () => {
  const drop = (weightKg: number, reps: number) => ({ ...set("Lat Pulldown", weightKg, reps, null, 1), equipment: "machine", drop: true });
  const pulldown = (weightKg: number, reps: number, setNo: number) => ({ ...set("Lat Pulldown", weightKg, reps, null, setNo), equipment: "machine" });
  const today = [pulldown(27, 10, 1), drop(20, 10), drop(13, 12)];
  const lastTime = [pulldown(27, 10, 1), pulldown(27, 10, 2), pulldown(27, 9, 3)];
  const data: WorkoutData = {
    ...DATA,
    dayName: "Pull",
    today,
    last: { "Lat Pulldown": lastTime },
    bestBefore: { "Lat Pulldown": 27 },
    notes: {},
    planTargets: [{ names: ["Lat Pulldown"], sets: 3, reps: 10, tracking: "reps" }],
    planReference: false,
    previous: { startedAt: "2026-10-07T09:00:00Z", endedAt: "2026-10-07T09:50:00Z", sets: lastTime },
  };

  it("marks drop sets and counts them apart from working sets", () => {
    expect(sessionStats(today)).toEqual({ sets: 1, dropSets: 2, volumeKg: 626, dropVolumeKg: 356 });
    const text = buildSummary(data);
    expect(text).toContain("today 27kgx10, drop set 20kgx10, drop set 13kgx12");
    expect(text).toContain("Planned Lat Pulldown: 3 sets of 10 reps; 1 working sets logged in this session, plus 2 drop sets; 32 reps in all against 30 planned.");
    expect(text).toContain("work: today 1 working set (10 reps) + 2 drop sets (22 reps), 626 kg moved of which 356 kg in drop sets; last time 3 working sets (29 reps), 783 kg moved");
    expect(text).toContain("Today against it: 1 working set + 2 drop sets, 626 kg moved (-20%).");
    expect(text).toContain("Drop sets are lighter sets done straight after a working set");
  });

  it("keeps drop sets out of the heaviest earlier weight and leaves sessions without them unchanged", () => {
    expect(buildSummary({ ...data, today: [pulldown(27, 10, 1), drop(30, 5)] })).not.toContain("above observed earlier base load");
    expect(buildSummary(DATA)).not.toMatch(/drop set/i);
  });

  it("tells the model how to read drop sets", () => {
    expect(SYSTEM_PROMPT).toContain("never describe one working set plus drop sets as just one set");
    expect(WEEK_PROMPT).toContain("Drop sets are lighter sets");
  });

  it("loads drop sets with the working sets, but not into the best weight before", async () => {
    const json = (v: unknown) => new Response(JSON.stringify(v));
    const row = (weight: number, type: string, workout = "w1") => ({ workout_id: workout, exercise_id: "e1", set_no: 1, weight_kg: weight, added_kg: 0, reps: 10, rpe: null, set_type: type, exercises: { name: "Lat Pulldown", equipment: "machine", per_hand: false } });
    const f = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("/workouts?id=eq.")) return json([{ user_id: "u1", routine_id: null, started_at: DATA.startedAt, ended_at: DATA.endedAt, routines: null }]);
      if (url.includes("/sets?workout_id=eq.w1")) return json([row(27, "working"), row(20, "drop")]);
      if (url.includes("/sets?user_id=")) return json([row(27, "working", "w0"), row(40, "drop", "w0")]);
      return json([]);
    });
    const loaded = await loadWorkout(ENV, f, "w1");
    expect(loaded?.today.map((s) => s.drop ?? false)).toEqual([false, true]);
    expect(loaded?.last["Lat Pulldown"]).toHaveLength(2);
    expect(loaded?.bestBefore["Lat Pulldown"]).toBe(27);
    const setQueries = f.mock.calls.map(([u]) => String(u)).filter((u) => u.includes("/sets?"));
    expect(setQueries.length).toBeGreaterThan(0);
    expect(setQueries.every((u) => u.includes("set_type=in.(working,drop)"))).toBe(true);
  });
});
