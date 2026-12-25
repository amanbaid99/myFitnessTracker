# Architecture

How Repd fits together today. For why things are the way they are, search
`DECISIONS.md`. Keep this file current when you add a screen, table or
moving part.

## Stack

| Layer | What |
| --- | --- |
| App | Next.js 16 (App Router, React 19, TypeScript strict), Tailwind CSS 4 |
| Data and auth | Supabase Postgres with row-level security, Supabase Auth (email and password, 6-digit codes) |
| Offline | Dexie (IndexedDB) outbox, `lib/outbox/` |
| AI | Supabase Edge Functions (Deno) calling OpenRouter models |
| Analytics | PostHog (events and session replay), `lib/analytics.ts` |
| Hosting | Vercel, deployed by GitHub Actions only (`vercel.json` turns off Vercel's own Git deploys) |
| Tests | Vitest (unit), plain SQL against local Postgres (`supabase/tests/`) |

## Plan day presentation

`PlanDays` presents collapsed regular/optional day cards. `planDayGroups` shares
ordering with `PlanEditor`, so labelled reorder actions stay within each visible
group. `DaySettingsSheet` uses the shared native `Sheet` through a body portal
to retain modality when its parent day moves. Saving/error/rollback states use
the existing owner-scoped edits; no extra storage or rotation calculation.

## Request flow

- `proxy.ts` runs on every request: refreshes the Supabase session cookie
  (`lib/supabase/proxy.ts`) and sends signed-out visitors to `/login`,
  except public paths (`/login`, `/auth/*`, `/demo`, `/privacy`, `/terms`,
  `/faq`, `/api/version`).
- Screens are Server Components that read through `lib/data.ts` (typed
  loaders, RLS limits every query to the signed-in user) and wrap reads in
  `load()`, which turns errors into a `DataError` notice instead of a 500.
- Writes happen in the browser with `lib/supabase/client.ts`, then
  `router.refresh()`. The one Server Action is `startWorkout`
  (`app/actions.ts`).
- Both Supabase clients use `lib/supabase/skew-retry.ts`, which retries
  "JWT issued at future" refusals caused by phone clock skew.

## Screens (`app/`)

| Route | What |
| --- | --- |
| `(app)/` | Tabbed screens: shared layout with the tab bar (`components/bottom-nav.tsx`), profile button, update banner and the guide (`GuideProvider`) |
| `(app)/page.tsx` | Today: weekly analysis first, compact streak and activity row, next day in the rotation (`lib/rotation.ts`), one start or resume action, compact body weight card. Full analysis, weight chart and other workout days expand on demand. Sends new accounts to `/welcome` |
| `(app)/history`, `history/[id]` | Finished workouts; one workout with its recap (analysis and body map together) and fixable sets |
| `(app)/week` | Full weekly analysis with that week's body heatmap and muscle list (`MuscleMap`); This week or Last week (`?week=last`). Linked from Read full analysis on Today; sample at `/demo/week` |
| `(app)/progress`, `progress/[exerciseId]` | Four-chart overview (volume, one named lift, dated body weight and weekly workouts), URL-addressable detail views, muscle coverage and per-exercise history |
| `(app)/coach` | AI coach chat |
| `(app)/routines` | The active plan's days |
| `(app)/plans`, `plans/new`, `plans/[id]` | All plans; new-plan wizard (templates or "describe it" with AI); plan editor. `/plans/active` redirects to the active plan's editor |
| `(app)/settings`, `whats-new`, `starting-weights` | Settings (behind the initials button); What's new list; enter starting weights |
| `workout/[id]` | Full-screen workout logger (outside the tab layout). `logger.tsx` is the big client component |
| `welcome` | Onboarding: details, experience, days, setup, then a recommended plan |
| `demo`, `demo/workout/[day]` | Public demo on sample data (`lib/demo.ts`), nothing saved |
| `login`, `reset-password`, `auth/*` | Sign in, sign up, codes, sign out |
| `faq`, `privacy`, `terms` | Public pages (`lib/faq.ts`, `lib/legal.ts`) |
| `api/version` | Build id, used by the "Update ready" banner (`lib/version.ts`) |
| `api/export` | Export my data: workouts or body weight as CSV for the signed-in person (`lib/export.ts`) |

Every tab has a `loading.tsx` skeleton, and the tab bar shows a pending
state (`useLinkStatus`) until the screen arrives. `(app)/error.tsx` is the
fallback for the tabbed screens; `workout/[id]/error.tsx` handles a
dropped signal in the logger and retries by itself.

## The workout logger

`app/workout/[id]/page.tsx` loads the workout, its day, previous sessions
and PRs, then builds everything the logger shows with pure functions:

- `lib/session.ts` `buildSession`: per exercise, warm-up rows then working
  rows, pre-filled from this session's aim and merged with sets already
  logged (so a workout can be resumed).
- `lib/progression.ts`: the aim (double progression: hit every target on
  every set and it adds a weight step, with reps lowered to keep about
  the same volume (`repsForHeavier`); otherwise one more rep at the same
  weight) and `adjustNextSet` (Easy, Good, Hard, Max after a set).
- `lib/warmup.ts`: ramp-up sets; `lib/general-warmup.ts`,
  `lib/general-cooldown.ts`, `lib/routine-prep.ts`: the day's warm-up and
  cool-down checklists.
- `lib/alternates.ts`: a slot with alternates (Lat Pulldown or Pull-up)
  takes turns by history; every option's rows are built on the server so
  switching is instant and offline.
- `lib/workout-extras.ts`: exercises added for this workout only (cookie
  per workout).
- `lib/tracking.ts`: timed exercises (planks), logged as seconds.
- `lib/assistance.ts`: positive machine help, per-set reverse progression,
  validated assisted-input restoration and pending-op replay without re-inserting.
  Assisted exercise defaults use `load_mode` and `default_assistance_kg`; sets
  carry `assistance_kg` independently of editable library metadata. Zero means
  bodyweight. The normal progression path stays unchanged. Temporary defaults
  and machine steps extend the existing extras cookie, not plan membership.
- `assisted_session_progress`: owner-scoped invoker view for help/reps and
  bodyweight-set history. Assisted sets retain null lifted load and are excluded
  from normal volume, e1RM and PR views while counting towards muscle coverage.
  `components/progress/assisted-progress.tsx` shows this separately, including
  access to old standard-weight records. Daily analysis and AI Coach label help
  explicitly; Edge code must be deployed separately after review.

Set skips stay on the phone per workout and can be undone; they do not
create logged sets or change the plan.

Every saved change the logger makes (log, undo, feel, note, seat) goes into the
**outbox** (`lib/outbox/`): ops are stored in IndexedDB and sent in order,
idempotently, so logging works through a dead spot.
`components/outbox-sync.tsx` (root layout) flushes on load, when back
online, when the app returns to the foreground and every 15 s, and then
refreshes the screen, except the workout screen, which already shows what
was logged (re-fetching it on a weak signal used to crash it). Structural
edits (changing the day mid-workout) need a connection and go through
`applyEdit` in the logger.

## Database (`supabase/migrations/`)

Applied in filename order; CI applies new ones to the live database when
they reach the default branch. Main objects:

| Object | What |
| --- | --- |
| `profiles` | One per user (signup trigger `handle_new_user`): name, units, rest, onboarding answers, body weight from the welcome flow, `seen_tips` (guide) |
| `plans`, `routines`, `routine_exercises` | A plan has days (routines) with exercise slots (sets, reps, rest). `create_plan` builds one from JSON; `set_active_plan` switches the active one |
| `routine_exercise_alternates` | Other exercises a slot takes turns with |
| `exercises` | The user's exercise library: equipment, seat setting, per hand, weight step, tracking (reps or time), warm-up settings. Archived, never deleted |
| `workouts`, `sets` | A workout and its sets (warm-up or working). Sets are append-only: soft delete, `correct_set` to fix one. `cancel_workout` |
| `exercise_notes` | A note per exercise per workout |
| `body_weights` | One weight per user per day |
| `insights` | AI workout and weekly reviews (written by `analyze-workout`; clients may only set `read_at`) |
| `coach_usage` | Daily AI request count (`count_coach_question`) |
| `feedback` | In-app feedback and bug reports |
| Views | `working_sets` (load and Epley e1RM), `exercise_prs`, `exercise_session_best`, `workout_muscle_sets` |

`supabase/seed.sql` (generated by `pnpm seed:generate` from the original
Google Sheet, `lib/sheet-import.ts`) seeds Aman's first plan.
`supabase/tests/auth-stub.sql` fakes Supabase's auth schema for local
tests.

## AI (`supabase/functions/`)

Three Edge Functions. Logic is in `handler.ts` / `analyze.ts` (plain
`fetch`, unit tested under Node); `index.ts` is the Deno entry. They call
OpenRouter (paid model first, free models as backup) and strip contact
details before sending (`redact.ts`). A user gets 20 AI requests a day.

| Function | Called by | Auth |
| --- | --- | --- |
| `analyze-workout` | The `analyze_workout` trigger (`notify_analyze_workout`, via pg_net) when a workout is finished (`ended_at` set). Writes a `workout_review` to `insights`, then a Monday to Sunday India-time `weekly_review` snapshot | No JWT; checks the `x-webhook-secret` header against a random secret kept in Supabase Vault (`analyze_webhook_secret()`, service role only). Uses the service role key inside the function only |
| `ask-coach` | The Coach tab and "Ask coach" in History | JWT; reads with the caller's own token |
| `draft-plan` | "Describe your plan" in the new-plan wizard; also muscle suggestions (`mode: "muscles"` for one exercise, `"muscles_batch"` for up to 20 in one request, used by the Today card and Suggest all) | JWT |

Secrets live only in Supabase (`OPENROUTER_API_KEY` as a function secret,
the webhook secret in Vault, plus Supabase's own). Nobody needs to know
the webhook secret; the old `WEBHOOK_SECRET` function secret is unused. **CI does not deploy these functions**: after a
change is merged they must be deployed by hand, for example
`supabase functions deploy ask-coach` (and `--no-verify-jwt` for
`analyze-workout`), or with the Supabase MCP `deploy_edge_function`
tool. Ask Aman before deploying.

## Guide, analytics and updates

- `lib/update-tours.ts`: owner-approved release batches. `UPDATE_TOURS`
  alone controls automatic invitations; the November batch was approved for release on 6 Nov.
  The intro runs first; approved update invitations appear only on Today.
  One existing `mark_seen` key per batch records starting or skipping it.
  Legacy text release notes remain an archive, not automatic popups.
- `app/demo/layout.tsx` and `UpdateTourFrame`: safe sample walkthroughs with
  Previous, Next, Skip and Finish. URL state preserves the step across reload
  and browser Back. All destinations are restricted to `/demo` routes.
  Example workout changes use local data and never call AI or save records;
  plan/preferences examples are read-only. A measured footer reserves its
  space, including under larger text. The sample logger's rest panel uses
  that offset while a tour is present; ordinary logger layout is unchanged.

- `lib/guide.ts` and `components/guide/guide-provider.tsx`: intro tour
  (once, on Today), first-time tips (`useTip` plus `data-guide`), What's
  new entries (Aman-approved only). Seen keys are stored per account via
  `mark_seen`.
- `lib/analytics.ts`: PostHog, only on the real site. Event names are a
  typed union. Session replay masks inputs and anything with `MASK`.
  Exception capture is off, so client crashes show only as console errors
  in session recordings (`console_logs_log_entries` in PostHog SQL).
- `components/update/`: checks `/api/version` and offers a reload when a
  newer build is live. `public/sw.js` is the service worker.

## CI and deploys (`.github/workflows/`)

| Workflow | What |
| --- | --- |
| `ci.yml` | Every push and PR: lint, typecheck, tests, build, migrations plus RLS checks. Then on the default branch only: apply new migrations to the live database, deploy to Vercel production. Other branches: preview deploy, except `ui/review-*` which validate without deploying |
| `migrate.yml` | Manual: migration status, dry run, repairs |
| `seed.yml` | Manual, once: seed a user from `supabase/seed.sql` |
| `keepalive.yml` | Daily ping so the free Supabase project does not pause |
| `prod-logs.yml` | Manual, read only: recent 5xx and error logs from Vercel |


## Anatomy

The Human Anatomy Explorer remains a separate linked site. Finished
workouts use WorkoutRecap to combine the independently updating analysis and
body overview in one responsive card. They show an automatic static front/back body map before the AI review is ready.
The existing SQL muscle view supplies set contributions; active working
sets plus exercise metadata supply an illustrative shading index (ten
reps or thirty seconds per unit, half for supporting muscles; the most
worked muscle in that workout is fully red and the rest are shaded
against it, `rankedWorkload`). This is not stored volume or measured
muscle activation. WorkoutMuscles sits in the recap next to the analysis
and lists unmapped exercises with an owner-scoped mapping editor. The 3D
iframe loads only after View detailed anatomy. Only known muscle ids, numeric shading, theme, camera
view and the dimming style reach the atlas; iframe requests omit the referrer.
Every link faces the main muscle (`viewFor`) and asks for `dim=soft`, which
the atlas supports from HumanAnatomy PR #3; older atlas versions ignore it.
Progress also opens the whole atlas (`atlasLink`).

### Exercise demos ("How to")

`lib/exercise-demos.ts` maps names plus equipment to a RepDB drawing
(`demoFor`), `components/exercise/demo-sheet.tsx` shows it from the logger's
⋯ menu and the plan's exercise sheet. Pictures are static files in
`public/exercises` (cached by the service worker once seen) and the steps are
`lib/exercise-demo-steps.json`, a chunk loaded when a demo opens. To add one:
add a row to `DEMOS`, the resized 440 px WebP files and its steps, look at the
drawing, and run the tests, which check that every file and step is there.
The drawings are RepDB's, used under its free tier with a visible credit; see
`public/exercises/LICENSE.md` before copying them anywhere.

MusclePicker is shared by AddExercise, ExerciseSheet, PlanDraftEditor and
the recap. It calls draft-plan with mode=muscles and just the exercise
name/equipment. Proposals stay separate until accepted; Add/Save persists
them to exercises.muscle_groups through the signed-in client and RLS.
Existing exercises in a draft only change when musclesConfirmed is set.
The function uses its existing model fallback and daily coach quota. It
needs a separate deployment with JWT verification enabled after merge.

### Today layout

HomeHero groups WeeklyReviewCard and India-time activity markers into one
surface. WeeklyReviewCard retains its dedicated /week link and polling.
Start and Resume share HomeWorkoutCard below that summary. An open session
replaces Start with Resume in the same slot; alternate-workout selection
and cancellation keep their existing operations. HomeWorkoutRecap links
directly to History using its bordered, lightly tinted surface and a
local date tile. BodyWeightCard keeps its existing save and chart behavior.
Public /demo mirrors the weekly/workout hierarchy and links to /demo/week.

### History timeline

History loads its existing latest 100 sessions and one batched aggregate
query from history-data.ts for active working-set counts and saved workout
reviews. Failure of the optional metadata query shows a notice instead of
blocking navigation. HistoryTimeline receives only id, dates, name, source
and summary metadata, not workout notes. Pure history.ts helpers filter by
name, local dates and source, grouping by local Monday weeks or month/year.
Client mounting avoids server/browser timezone mismatches. /demo/history
renders the same component with generic sample data and demo recap links.

Today mobile focus previews use a stacked label/body inset. The progress
footer uses seven day markers, a compact count/goal label and a full
accessible description. Plan name remains inside the alternate-workout
selector; Start and Resume behavior is unchanged.

Update application uses a shared client store in use-app-update.ts. The
banner and Settings subscribe with useSyncExternalStore, show busy controls
and status text, then reload after two animation frames so feedback paints.
Repeated requests are ignored; synchronous reload rejection restores retry.
Version checking and persisted workout data are unchanged.

### Progress views and data windows

ProgressOverview uses keyboard-accessible Strength/Muscles/Consistency tabs
with summary metrics. Strength filters stay in the parent across tab changes.
progress-range.ts sorts and filters sessions for the selected 4/12-week or
all-time period; latest, change and all-time best are labelled separately.
Muscles uses existing weighted set contributions for the current and previous
India-time report week, preserving UnmappedExercises and on-demand anatomy. Consistency
uses a collapsed 12-week calendar while the streak uses full workout dates.
progress-data.ts paginates minimal finished-workout metadata under owner RLS.
getSessionBests and getMuscleSets paginate stable SQL-view ordering too.
No database metrics are recalculated or stored by this UI. ExerciseProgressView
is shared by the signed-in detail and /demo/progress/[exerciseId]. E1rmChart
has period selection, units, click tooltips and a persistent session picker.


## Training feedback and human coaching (2026-11-04)

- `components/rest-duration.tsx` provides validated custom rest input in plan
  editing and workout adjustments. Settings has one Metric/Imperial preference
  for weight, height and circumference units; other measurement forms inherit
  it. Onboarding uses the shared measurement-system selector. `lib/previous-sessions.ts` is
  shared by server and browser reads; it has no server-only runtime dependency.
- Workout-only adjustments are a 48-hour cookie keyed by workout and routine
  slot, validated against the owner's exercise library on resume. They never
  rewrite logged sets. Plan edits remain explicit and online. Replacement
  progression uses the replacement exercise's own history.
- `weekly_exercise_volume` and `weekly_muscle_volume` are security-invoker SQL
  views. Reports compute metrics, never store them. Eligible external-load
  work excludes bodyweight, bands, time, warm-ups, deleted sets and non-app,
  incomplete or cancelled sessions. Per-hand loads use the entered value.
  Supporting muscles receive half credit; muscle totals overlap.
- `weekly_targets` stores intent, not a derived metric. Invoker triggers on
  plan activation/change and current-week workout creation capture the India
  Monday week once. Progress also ensures a current snapshot. Only the current
  target is editable. No past targets are invented.
- `/measurements` stores optional kg/cm readings and method-labelled body fat
  estimates. `save_body_measurement` atomically upserts the check-in and any
  supplied weight into the existing body-weight log. Monthly reminders use the
  device date, a new month plus 28-day gap, and latest measurement or weight.
  Preferences allow opt-out or seven-day snooze. Coverage uses 28 days of
  completed app workouts, requires three sessions and complete mappings, and
  respects selected goals, exclusions and recovery pauses.
- `/coaching` is human coaching, separate from AI Coach. Hashed invitations
  expire after seven days and are single use. A client previews the named
  coach and explicitly accepts. Measurements require separate opt-in.
  Existing workout/sets RLS remains owner-only; narrowly scoped security-definer
  RPCs check the authenticated coach, active connection and exact client on
  every read/write. They expose completed workouts, sets, SQL reports and the
  coach's reviewed observations. Workout notes and account details are omitted.
  Either party can revoke future reads. Client-owned assessment history remains
  available after revocation. Review dates prevent stale cues from appearing
  current. No automatic posture diagnosis or medical recommendations were added.
- New schema reads fall back when unavailable, preserving existing training
  screens during rollout. New writes return recoverable errors. Apply approved
  migrations before deploying the updated draft-plan Edge Function.


## Session controls and paused sharing (2026-11-04)

Settings has one Metric/Imperial preference. It controls kg/lb, height cm or
ft/in and circumference cm/in. Measurement forms inherit it instead of
providing independent selectors. Unedited profile measurements retain their
canonical values when saving other details. Rest editing lives in workouts
and plans, with a Rest timer chip and idempotent setRest outbox operation.
Rest-only operations are excluded from forced restore reloads.

QuickSwapSheet uses local library/template ranking and optional draft-plan
alternatives. DumbbellDaySheet requests adapt_day for unlogged planned slots,
validates a complete dumbbell-only preview, and applies accepted mappings and
targets atomically to the session cookie. Original plan rows and logged sets
are preserved. New library exercises are created only after acceptance; own
history is fetched, never copied from the old exercise. Offline swaps use
existing owned exercises. AI and new exercise creation need a connection.
The two new modes explicitly authenticate and consume the existing shared
quota. Provider prompts include redacted exercise names, planned sets/reps and
target muscles, not
profile measurements or coaching notes. Local browser tests run the actual
handler through synthetic auth/PostgREST with deterministic model responses.

Human coaching/client sharing is currently paused in the UI. Entry points
and assessment reminders are removed, and all /coaching routes return not
found. Existing tables, consent guards and private records remain; no data is
deleted or access broadened. AI Coach remains available.


Comparable weekly results use `analysisWeek` (Asia/Kolkata), shared with SQL
reports. `analysisActivity` drives Today markers and fallback counts plus
supporting Progress counts. Streak and 12-week calendar retain device-local
weeks and say so. Historical dates and goal snapshots are unchanged.


### Plan and shared UI refinement (2026-11-05)

PlanDraftEditor expands day summaries and remains the shared editor for
AI drafts, templates and onboarding. Existing plan writes are unchanged.
ExerciseSheet groups routine and global settings and uses a native modal
with a separate scrolling body and reachable Save. Plan/day options retain
non-drag reordering and confirmation paths. DemoNav links the three public
sample overviews; demo Progress includes local-only reports and coverage.
`releaseLinks` supports specific release destinations with legacy href
fallback. Theme changes retain all bases/accents and improve contrast;
reduced motion leaves JS timers unchanged.


## Reviewed custom workouts

`CustomWorkoutButton` opens the lazy-loaded `CustomWorkoutSheet` from Today;
Logger opens the same flow as Customize workout. Choices, exercise review
and save destinations are separate components. `lib/custom-workout.ts`
contains parsing, payload conversion, preserved-session rebuilding and
source fingerprints. The public `/demo/custom-workout` route uses local
samples and the real demo logger, never account writes or provider calls.

`draft-plan` mode `customize` reads the owner-scoped source plan and validates
current session exercises, preferences, protected exercises and structured
output. Day and whole-plan drafts share the existing daily quota and model
fallbacks. Only the reviewed final result is accepted by the browser.

The `custom_workouts` migration adds two owner-only tables:

- `workout_customizations`: named session prescriptions, stable slot IDs,
  targets/rest, optional preparation and alternate IDs, source day and
  revision. `has_prescription=false` marks names-only legacy history;
  historical targets are not inferred. Home-only sessions leave workouts.routine_id null; regular
  session adaptations keep their original rotation. Missing-table reads
  hide the new controls while existing screens keep working.
- `customization_saves`: append-only accepted save requests and exact
  payload/results for retry safety. It does not store discarded AI drafts
  or instructions. New copied plans are inactive; appending a day leaves
  the goal alone. Replacing existing days keeps IDs and rotation position,
  validates the source fingerprint, preserves open/known prescriptions and historical display names, without
  inferring unknown historical targets, and updates only future routine slots in one transaction.

All RPCs use invoker privileges and the caller's JWT/RLS. Snapshot rest and
known replacement operations use the existing ordered Dexie outbox. Old
setRest operations carry their queued workout context, allowing a missing
future-plan slot to update the original session snapshot instead. Set
inserts, correction, undo, soft-delete, finish and calculated metrics are
unchanged. History and analyze-workout prefer the session prescription's
name and alternate-aware plan comparison. Both changed Edge Functions need
explicit deployment; CI only deploys the app and approved migrations.

Planned and custom starts share an owner-scoped transaction lock and resume
an existing open session. Home reads prescription details only for open
sessions and the latest recap; optional metadata failure still leaves a
Resume action. Persisted extras keep the same replace/remove/rest behavior,
including when the source plan is no longer available.


### Evidence-led AI reports

`analyze-workout/context.ts` loads bounded, paginated owner-scoped history in
parallel: finished app-session metadata, weekly_exercise_volume,
exercise_session_best, workout_muscle_sets, weekly_targets and body_weights.
It uses the SQL values directly. Imports can contribute to volume/lift
comparisons; app activity and muscle commentary remain scoped to finished
app sessions. Failed or truncated optional reads are unavailable.

After saving the daily review, the weekly request returns its own analysis
and a four-week interpretation together. Both use the selected India-time
week; the longer view includes that week and three earlier weeks, with the
preceding four available as context. New bounded fields live in insights
`details.analysis` and `details.longerTerm`, alongside deterministic evidence
basis and period metadata. `lib/analysis-review.ts` validates the content for
both Deno and the UI. Existing title/summary rows still render.

Today is a reading-only preview. `AnalysisRefresh` on the weekly page sends
the existing owner-authenticated weekly retry request, shows progress and
polls for a new generation with a bounded wait. A short reuse window avoids
paying for an immediately repeated successful refresh. Recommendations are
visible on the weekly page and expandable in the daily recap. Refreshing an
old weekly review does not rewrite its daily review. Old daily copy changes
only for newly generated reviews. No SQL or announcement migration is needed;
the changed analyze-workout bundle must be deployed separately, retaining
Vault authentication and its existing JWT setting.


### Home training overview

The Home card still reads existing weekly insight snapshots, but displays
only their validated details.longerTerm four-week title and takeaway.
`home-training-overview.ts` selects the newest valid current window, then
the previous one, preserving India-time boundaries and freshness metadata.
Weekly-only legacy rows produce a refresh prompt, never relabelled advice.
The detail link includes the matching week and #training-overview anchor;
legacy/missing content links to the ordinary page so refresh remains easy
to reach. Home performs no generation or write request. The surrounding
weekly goal/streak and Start/Resume layout are unchanged.
The existing update tour uses data-guide=training-overview as its stable
target, retaining its approved copy and batch identity.


### Missed sets and saved-analysis revisions

History's AddMissedSet opens a native modal sheet. `lib/missed-sets.ts` owns
prefills, validation, gap numbering and stable display order. `add_missed_set`
is an authenticated SECURITY INVOKER RPC: it locks a finished owner workout,
requires an existing logged exercise and appends an idempotent client UUID at
the original finish time. Existing correction/soft-delete and SQL-derived
metrics remain authoritative. No new outbox operation is introduced.

`finished_sets_changed` updates workouts.sets_changed_at after inserts or soft
delete changes in finished workouts. Existing rows start NULL. `saveReview`
saves the loaded revision in insights.details.setsChangedAt. The recap compares
exact timestamp strings, including microseconds, and retains old analysis while
refresh is pending or fails. `claim_workout_review_refresh` uses caller JWT/RLS
and an atomic update of review_refresh_requested_at to suppress duplicate
refreshes for the same revision for 150 seconds. A new edit permits a new claim.
The Edge function remains backward compatible and requires a separate deploy;
only the reviewed migration is applied by merge CI after owner SQL approval.


### Optional plan days

`routines.is_optional` is an owner-controlled plan setting, default false.
`capture_workout_rotation` is a SECURITY INVOKER trigger that snapshots it as
`workouts.counts_for_rotation` at insert and forbids subsequent snapshot changes.
Old workouts retain true. Today-only custom workouts remain unanchored through
their existing null routine_id. There is no new metric or outbox operation.

`getRotationWorkouts` fetches the latest finished, uncancelled app workout among
the current regular routine IDs with counts_for_rotation=true. This is separate
from the 200-row recent History window. `suggestNextRoutineId` filters optional
days and exempt snapshots while keeping regular out-of-order and wrap behavior.
`getRecentWorkouts` keeps optional sessions for recaps, activity and last-done.

The plan editor creates or marks optional days; PlanDays and WorkoutChoices
show badges/manual Start actions. Starts use the existing server action and
owner RPC, including existing open-workout resumption. An all-optional plan
shows manual choices and secondary actions. Reads fall back when new columns
are absent, while writes never misrepresent an unsupported optional setting.
The migration must land with approval before staging's live-schema guard permits
this UI. No AI function or announcement deployment is needed.

Today uses one WorkoutChoices list: regular alternatives followed by optional
days with an Optional badge. It replaces the separate optional accordion. The
all-optional fallback uses the same chooser without inventing a next day.

## Supersets (schema approved)

`lib/supersets.ts` validates pair metadata and derives adjacency, A/B labels,
round rest and the next working row. `SupersetSheet` is shared between the plan
editor and logger. `routines.supersets` defaults to an empty array; new workouts
snapshot it into `workouts.supersets`. Legacy NULL remains unknown/unpaired.
The owner-scoped invoker `set_superset` locks the parent, validates membership
and conflicts, and optionally saves to the source plan in the same transaction.
`setSuperset` outbox operations retain pending pairs across refresh and keep
local save, pending sync and failed sync distinct. Ordinary set operations,
progression and SQL metrics are unchanged. Plan-slot removal cleans up only
future metadata. Extras retain their existing cookies and set-derived recovery.
