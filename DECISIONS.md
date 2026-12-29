# Decisions

Append-only log. Newest at the bottom.

## 2026-09-25: Milestone 0 (approved: build in this repo)

- **Fresh repo.** Build in `myFitnessTracker`; port selected files from
  `fitnessTracker` rather than refactor it. See `docs/milestone-0-review.md`.
- **New Supabase project.** The old project's `profiles` table conflicts
  with the spec's.
- **Migration draft.** `supabase/migrations/20260925000000_init.sql`. Changes
  and additions relative to the spec's SQL:
  - `working_sets` is created `with (security_invoker = true)`. A plain view
    runs as its owner and would bypass RLS, exposing every user's sets.
  - Append-only is enforced in the database: `sets` has no delete policy, and
    a trigger rejects any update except setting `deleted_at` once.
  - Insert and update policies also check that referenced workouts, routines
    and exercises belong to the caller, because foreign keys bypass RLS.
  - `user_id` columns default to `auth.uid()` so the client can omit them.
  - Workouts can be deleted only while they have no sets, so a mistaken
    start can be discarded without touching history.
  - `routine_exercises` has no `user_id`; ownership is checked through the
    parent routine, as the spec says.
  - Unique live exercise name per user, so the Sheet import is re-runnable.
  - Range checks on weights, reps, rest times, sleep hours; `source` limited
    to `app` or `sheet_import`.
  - `routine_id` on workouts is `on delete set null`, so deleting a routine
    never deletes history.
  - `ping()` function for the keepalive workflow.
- **Migration tested** against local Postgres 16 with a stubbed `auth`
  schema: signup trigger, view math (15 x 8 gives e1RM 19; 22.5 + 3.75 x 14
  gives 38.5), append-only trigger, soft delete, cross-user isolation on
  every table, and the cross-user foreign key checks.

## 2026-09-25: Milestone 1

- **Stack as scaffolded.** Next 16.3 (App Router, Turbopack), React 19.2,
  Tailwind v4, pnpm 10, vitest. No `src/` directory, matching the spec's
  folder layout.
- **Auth: cookie sessions via `@supabase/ssr`.** `proxy.ts` (Next 16's
  replacement for middleware) refreshes the session with `getClaims()` and
  redirects signed-out visitors to `/login`. Service worker, manifest,
  offline page and icons are excluded so the PWA installs while signed out.
- **Login: magic link plus 6-digit code from the same email.** The code is
  what makes sign-in work inside the installed iPhone app. `/auth/confirm`
  accepts both `token_hash` links (custom template, any browser) and `code`
  links (default template, same browser only). Template in `docs/SETUP.md`.
- **Service worker is hand-written and minimal.** Caches hashed build
  assets and serves `offline.html` for failed navigations. Pages always go
  to the network in Milestone 1. The full offline approach is chosen in
  Milestone 6.
- **Dark theme only.** Tokens in `app/globals.css` use shadcn names; yellow
  accent carried over from the old app. `color-scheme: dark`.
- **UI components ported** from fitnessTracker (`button`, `input`) and
  retargeted to shadcn tokens; every button size is 44px or taller.
- **`lib/units.ts`** added early so every screen converts kg for display
  the same way. Rounds lb to 0.1 and kg to 0.01.
- **CI.** GitHub Actions runs lint, typecheck, unit tests and build, plus a
  database job that applies migrations to Postgres 16 and runs 18 RLS and
  append-only assertions (`supabase/tests/rls.sql`). Vercel deploys.
- **Keepalive** reads `SUPABASE_URL` and `SUPABASE_ANON_KEY` from repo
  secrets instead of a committed env file; skips when they are not set.

## 2026-09-25: Email and password sign-in (replaces magic link)

- Aman chose email and password. Supersedes the magic-link entry above.
- Emails carry 6-digit codes typed into the app, used to confirm a new
  account and to reset a forgotten password. Links in the same emails still
  work via `/auth/confirm` as a fallback (recovery links go on to
  `/reset-password`).
- Minimum password length 8, in `lib/auth.ts` and the Supabase setting.
- Sign-ups are turned off in Supabase after Aman's account exists.
- Migrations can be applied by Claude through the Supabase Management API
  with `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` set in the
  environment, or pasted into the SQL editor.

## 2026-09-25: Deploys and migrations run from GitHub Actions

- **Deploy after CI, from Actions.** The CI workflow deploys to Vercel with
  the Vercel CLI (`pull`, `build`, `deploy --prebuilt`) once lint,
  typecheck, tests, build and the database checks pass. Production for the
  repository's default branch, preview for any other branch. `vercel.json`
  disables Vercel's own Git deploys so every deploy has passed CI.
- **Migrations via `supabase db push --db-url`.** Needs only a
  `SUPABASE_DB_URL` secret (session pooler URI); no access token or
  `config.toml`. It records applied files in
  `supabase_migrations.schema_migrations`, so reruns are no-ops. Tested
  against local Postgres, including the repair path for a migration pasted
  by hand.
- **Apply is manual.** A push that touches `supabase/migrations/` runs a dry
  run and prints the pending SQL; applying needs a manual workflow run with
  "apply" ticked (spec rule 9: review before apply). The migrations job
  reruns the local RLS suite first.
- **Every workflow skips with a notice** when its secrets are missing, so
  the repo stays green before setup is finished.
- **CI runs on all branches** (was `main` and `claude/**`).

## 2026-09-25: Milestone 2 (import and seed)

- **Parser** (`lib/sheet-import.ts`) follows the spec's row and cell rules,
  plus what the real export needed: leading blank rows are skipped (the
  spec's "empty row ends the data" applies only after data starts), cells
  are trimmed ("Leg press ", "Upper 2 "), CRLF line endings, quoted CSV.
  Unreadable rows are flagged, never thrown. Report for the real Sheet:
  In. Db press has no last-logged value; Walking Lunge has no reps.
- **Sheet source.** Read with the Google Drive connector; the CSV export is
  committed as `lib/__fixtures__/upper-lower.csv` and drives the tests.
- **Seed** (`supabase/seed.sql`) is generated from the parser and checked
  in CI for staleness. It targets one account by email (psql variable),
  runs in one transaction, does nothing if the account has routines, and
  reuses an existing exercise with the same name. Applied by the "Seed from
  Sheet" workflow; checked in the database CI job.
- **Muscle groups** use one small vocabulary (chest, front/side/rear
  delts, triceps, biceps, lats, upper back, traps, quads, hamstrings,
  glutes, abductors, adductors, calves, core); first entry is the primary
  mover. Aman approved them and asked to be able to edit them: muscle
  groups join the Milestone 6 exercise settings screen.
- **Rotation** ignores `sheet_import` workouts for both the suggestion and
  "last done", so Push is suggested first and Today shows "Imported from
  Sheet" rather than "Done today".
- **Local end-to-end check.** Screens were verified against PostgREST on
  the seeded local Postgres with a stub auth endpoint: real queries,
  embedded selects, the `working_sets` view and RLS.

## 2026-09-25: Add to Home Screen toast (Aman's request)

- Shown after 2.5 s on phones in the browser, never in the installed app
  or on desktop. iOS: Share > Add to Home Screen steps (no install API).
  Android Chrome: one-tap Install via `beforeinstallprompt`. Other Android
  browsers: menu steps.
- Dismissal is remembered for 14 days in localStorage (a per-device
  convenience; failures are ignored). Settings > App > "Add to Home Screen"
  reopens it any time.

## 2026-09-25: Screens never 500 on a database error

- Aman hit an Internal Server Error on the live app: the migration had not
  been applied (no `SUPABASE_DB_URL` secret yet), and the Milestone 2
  screens threw on the missing tables. Reproduced locally.
- Reads now go through `load()` (lib/data.ts), which returns a message
  instead of throwing; `describeDbError` (lib/db-error.ts) turns "schema
  cache / does not exist" into "run Database migrations". Screens render
  the notice inline. `app/(app)/error.tsx` catches anything unexpected with
  a Try again button.
- The proxy answers with a plain-text setup message if the Supabase env
  vars are missing, instead of crashing every request.

## 2026-09-25: Migration status report and "already applied" repair

- The live database already had the init schema (run by hand), so `db push`
  failed with `type "exercise_type" already exists`.
- `scripts/db-status.sql`: read-only report of the 17 objects the init
  migration creates, plus user/profile/routine counts and the migration
  history. Printed at the start of every migrations run.
- New input `mark_init_applied` runs `supabase migration repair --status
  applied 20260925000000`, but only when the report shows 17 of 17; a
  partial schema is refused.
- New migration `20260925000001_backfill_profiles.sql`: creates a profile
  row for accounts that signed up before the signup trigger existed.
- The whole path (sign up, paste init by hand, push fails, repair, push
  applies backfill, seed) was reproduced on local Postgres with the real
  Supabase CLI.

## 2026-09-25: Invalid Supabase URL in Vercel crashed every request

- Vercel runtime logs (new "Production logs" workflow) showed every request
  failing in the proxy with `Invalid supabaseUrl: Must be a valid HTTP or
  HTTPS URL`: the NEXT_PUBLIC_SUPABASE_URL value in Vercel is malformed.
- `lib/env.ts` cleans the values (quotes, spaces, newlines, trailing slash)
  and validates the URL. All Supabase clients use it; the proxy answers
  with a plain-text setup message naming the bad value instead of a 500.
- The deploy job now prints the Supabase URL it pulled from Vercel (a
  public value) and refuses to deploy one that is not
  https://<ref>.supabase.co, or an empty anon key.
- Root cause (from the new deploy check): both Supabase variables were
  type Secret in Vercel, and `vercel pull` returns Secret values as the
  text `[SENSITIVE]`, so the GitHub-built app used "[SENSITIVE]" as its
  Supabase URL. The deploy job now writes the build's Supabase values from
  the GitHub secrets `SUPABASE_URL` / `SUPABASE_ANON_KEY` (public values,
  already used by keepalive), so Vercel's copies are no longer needed.

## 2026-09-25: Plans, workout logger, warm-ups, PRs and aims (Aman's request)

Covers most of Milestones 3 and 4 and the plan-editing part of 6, plus
plans, which the spec did not have.

- **Plans.** A plan groups routines; one plan is active (partial unique
  index). Existing routines became "<name>'s Upper Lower plan". Templates:
  Full Body (2 or 3 days), Upper Lower (2 or 4), Push Pull Legs (3 or 6),
  Bro Split (5), recommended by days per week (2: Full Body or Upper
  Lower, 3: Full Body or PPL, 4: Upper Lower, 5: Bro Split, 6: PPL).
  Created atomically by `create_plan`; switching uses `set_active_plan`.
  Editing a template plan sets `is_custom` (shown as Custom); rename any
  plan or day inline.
- **Today.** Active plan name, Next up (rotation) with Start workout,
  other days with Start, Resume for an open workout, New plan.
- **Logger** (`/workout/[id]`, full screen). General warm-up checklist
  (upper, lower or full body, by the day's primary muscles; ticks kept in
  localStorage), then per exercise: ramp-up sets (spec rules), then
  working sets pre-filled from the same set last session. One tap logs a
  set (client-generated id, append-only insert); tapping again soft
  deletes it. Rest timer starts automatically (45 s warm-up, routine or
  profile rest otherwise, +15 s, skip, vibrates). Seat badge, per hand,
  optional pin add-on, add set, skip warm-up, screen wake lock. Finish
  records energy and notes; an empty workout can be discarded.
- **Effort per set** (Aman: "ask how the user felt after each set and
  tweak the effort"). Optional chips Easy/Good/Hard/Max = RPE 6/7.5/9/10.
  The next set adapts: Easy below target reps adds a rep, Easy at target
  adds a step; Max matches the reps just done. rpe may change only while
  the workout is open (trigger), keeping sets otherwise append-only.
- **PR and aim.** `exercise_prs` view (best live working set by e1RM).
  Aim: every target hit last time and it felt Easy/Good (or no feel) ->
  +1 step (2.5 kg barbell/machine, 1.25 kg cable/dumbbell) at target
  reps; hit but Hard/Max -> repeat; missed -> same weight, weakest set +1
  rep. Bodyweight and fixed weights progress by reps. Shown with the
  "Ready to increase" hint; pre-fill stays last session (spec).
- **Verified** end to end on local Postgres + PostgREST with the real
  migration order (seed, then plans migration) in a 390px browser.
- **Not yet:** offline logging (Milestone 6), History and Progress
  screens (Milestone 5), editing warm-up templates and muscle groups per
  exercise, reordering exercises inside a live workout.

## 2026-09-25: Personalised warm-up; ramp-up on the first exercise only

- **Aman's rule replaces the spec's warm-up ramp.** Only the first exercise
  of the day gets ramp-up sets: 50% x 10, 75% x 5 (of last session's first
  working weight, rounded to 1.25 kg), then the working sets at 100%.
  Other exercises have no warm-up rows. No previous weight or bodyweight:
  one blank set. Per-exercise templates and warmup_enabled still apply to
  the first exercise.
- **Warm-up checklist is built from the routine** (`routineWarmup`):
  cardio matched to the day (rower or incline walk for upper, bike for
  lower, any for mixed), then one drill per muscle area the day trains,
  in the order it first trains them (primary muscles before secondary),
  at most five, each labelled with the exercises it prepares for.
  Triceps and biceps get separate drills so Push is not given curls.

## 2026-09-25: Cancel a workout in progress (Aman's request)

- `cancel_workout(id)` (runs as the caller): no sets logged, the workout
  is deleted; otherwise its live sets are soft-deleted and the workout is
  marked `cancelled_at` (and ended). Sets stay append-only; nothing is
  hard-deleted. Soft-deleted sets already drop out of PRs, working_sets,
  pre-fill and aims; cancelled workouts are left out of the rotation and
  "last done". A finished workout cannot be cancelled.
- UI: "Cancel workout" at the bottom of the logger (confirmation names
  how many sets will go) and on Today's "Workout in progress" card.
- `getRecentWorkouts` selects `*` so the app works before and after the
  migration is applied.

## 2026-09-25: Plan editor redesign and exercise renaming (Aman's request)

- Each exercise is one row (number, name, seat and top muscles, sets x
  reps pill); tapping opens a bottom sheet instead of six inline buttons
  per exercise, which overflowed at 390px.
- The sheet edits the exercise itself (name, equipment, seat setting, per
  hand, muscle groups in order, first = primary) and this day's slot
  (sets, reps, rest), plus move up/down and remove. Renaming applies
  everywhere the exercise is used, history included; a duplicate name is
  refused with a plain message. Exercise-level edits do not mark a
  template plan Custom; slot and structure edits do.
- Plan and day names show a pencil to make tap-to-rename discoverable.

## 2026-09-25: Migrations apply automatically in CI (Aman's choice)

- Aman asked why migrations needed a manual run and chose automatic.
  CI now has a `migrate` job between the checks and the deploy: on the
  default branch it runs `supabase db push`, which applies only files not
  yet recorded. Deploy waits for it, so the app never runs ahead of the
  database (previously the app deployed first and briefly showed "database
  needs an update").
- Spec rule 9 (show SQL before applying) is kept by showing the SQL in
  chat before pushing; the push is now the point of no return.
- Safety: the same migrations and RLS/seed suite run against a scratch
  Postgres first; each migration file runs in a transaction; one
  migration run at a time; runs on the default branch are no longer
  cancelled by a newer push; other branches never touch the live database.
- `migrate.yml` is now manual-only: status report, dry run, apply, and
  the one-off "mark init applied" repair.
- Found in review: `{ ... } | tee` hid failures (the step's shell has no
  pipefail), so a failed seed or push showed green. Those steps now set
  pipefail.

## 2026-09-25: Public demo instead of a hard login wall (Aman's request)

- The login screen has a "Try the demo" button. `/demo` is public and
  shows a made-up lifter, John, on a Push Pull Legs plan: Next up, the
  other days, what the app does, and the full plan with PRs and last sets.
- "Try this workout" opens the real logger (`demo` prop) on sample data,
  so visitors feel the actual flow: warm-up, ramp-up sets, aims, feel
  chips adjusting the next set, rest timer, finish. In demo mode the
  logger never calls the database; the finish sheet returns to `/demo`
  with a "Nice workout" note and Sign in / Create account buttons.
- Sample data lives in `lib/demo.ts` (static, kg, one past session per
  exercise chosen to show each kind of aim) and is unit tested to stay
  valid against the app's vocabulary and rotation logic.
- No anonymous Supabase users: nothing a visitor does is stored, so RLS
  and the database are untouched.
- The plan day list is now a shared `PlanDays` component used by
  Routines and the demo.

## 2026-09-25: In-app feedback and bug reports (Aman's choice: database)

- Settings has "Give feedback" (Good / Okay / Bad plus an optional note)
  and "Report a bug" (a required description). Both open one bottom
  sheet and insert into a new `feedback` table; bug reports also carry
  the page path and browser, to help reproduce them.
- `feedback` has `user_id` and RLS: users insert and read only their own,
  and there is no update or delete policy. Aman reads everything in the
  Supabase dashboard, which bypasses RLS. A check constraint requires a
  description on a bug and a rating or note on feedback. Anonymous
  visitors (including the demo) cannot send any, which keeps out spam.
- One-time prompt: Today asks "How is the app working for you?" once the
  user has finished workouts on two different days (imported and
  unfinished ones do not count), and not while a workout is open.
  Sending or closing it sets `profiles.feedback_prompted_at`, so it
  never shows again on any device. If that column cannot be read (for
  example before the migration lands) the prompt stays hidden.
- The install toast no longer shows on `/demo`, which has its own bottom
  bar and whose visitors have not signed up yet.

## 2026-09-25: Faster tab switches

- Cause: every tab is rendered per user on the server, and with no
  `loading.tsx` Next.js neither shows anything nor prefetches anything
  before the whole page is ready, so a tap froze the old screen until
  every query returned. Revisits always went back to the server
  (dynamic `staleTimes` defaults to 0). Pages also ran their queries
  partly one after another.
- Loading skeletons for Today, Routines, Settings, Plans and the workout
  logger: the tab bar responds at once and the skeleton shows while data
  streams in. With a boundary in place Next.js also prefetches the shell.
- `experimental.staleTimes.dynamic = 30`: a tab seen in the last 30 s is
  shown from the client cache. Every save already calls
  `router.refresh()`; `startWorkout` now also calls `revalidatePath("/")`
  so Today never shows a stale "Next up" instead of "Resume".
- Queries: Today and Routines run the profile and data reads in one
  `Promise.all`; the active plan and its routines load in parallel (an
  inner join on `plans.is_active`) instead of one after the other; the
  feedback prompt flag is read in the same profile query.
- Measured locally with 250 ms added to every database call: something
  on screen in about 50 ms on every tab, content after 350 to 850 ms on
  a first visit, about 80 ms on a revisit.
- Not done yet: running Vercel functions in the same region as the
  Supabase project (needs the project's region), and moving Supabase to
  asymmetric JWT signing keys so `getClaims()` verifies locally.

## 2026-09-26: Automatic post-workout analysis (Aman's design, approved plan)

- Flow: finishing a workout sets `ended_at`, a Database Webhook on
  UPDATE of `public.workouts` calls the Edge Function `analyze-workout`,
  which fires the Claude routine with `{"text":"workout_id=<id>"}`; the
  routine writes a `workout_review` row in `public.insights`, which the
  app shows.
- The function fires only when `ended_at` goes from null to set,
  `cancelled_at` is null and `source = 'app'`, so cancels, imports and
  later edits never trigger a run. It checks an `x-webhook-secret`
  header (constant-time compare) and is deployed with JWT verification
  off, since the webhook authenticates with that secret. Secrets
  (`WEBHOOK_SECRET`, `CLAUDE_ROUTINE_URL`, `CLAUDE_ROUTINE_TOKEN`) live
  only in Supabase; logs carry the workout id and HTTP status, never the
  token or the routine's response body. Logic is in `handler.ts` (plain
  fetch/Request) so it is unit tested under Node; `index.ts` is the Deno
  entry.
- The webhook is created in the dashboard, not a migration, so the
  shared secret never lands in git.
- `public.insights` had been created directly on the live database; its
  two migrations are now copied into the repo verbatim so `supabase db
  push` keeps working.
- Clients may update only `insights.read_at` (column-level grant); the
  existing policy alone let a user rewrite their insight's text.
- App: Finish now opens the workout's History page (`/history/[id]`),
  which shows the analysis card. With no analysis yet it polls every 20 s
  for 10 minutes after the workout ended, then says it is not ready; a
  day later the card is hidden (older workouts predate the feature).
  Only title and summary are shown; markdown via `react-markdown` with
  raw HTML dropped. Shown reviews are marked read. The History tab is now
  a list of finished workouts.
- Summary length is controlled by the routine's prompt, not the app.

## 2026-09-26: − and + for reps on working sets (Aman's request)

- Each working set not yet logged shows its reps as a − 10 + pill, so a
  rep more or fewer is one tap instead of opening the keyboard; the
  number can still be typed. Reps stay between 1 and 100. Warm-up rows
  and logged sets keep the plain layout.
- The three controls sit in one bordered pill so they do not read as one
  row of pluses with the pin add-on button beside the weight.
- Fit at 390px and 360px: the set number column and gaps are narrower on
  these rows. With the pin add-on field open the − and + buttons narrow
  to 32 x 44 px, the only case under the 44 px guideline, rather than
  overflow the row.

## 2026-09-26: Warm-up weights round to 2.5 kg (Aman's request)

- Ramp-up weights (50% and 75% of the working weight) now round to the
  nearest 2.5 kg instead of 1.25 kg, since 2.5 kg is the usual plate and
  stack step: 65 kg gives 32.5 and 50 (was 48.75), 105 kg gives 52.5
  and 80.
- A warm-up is at least 2.5 kg (never 0) and never heavier than the
  working weight, so very light exercises warm up at their working
  weight.
- Working-set progression steps (`stepKg`) are unchanged.

## 2026-09-26: Rest timer beeps (Aman's request)

- Ticking a set plays one short beep (rest starts); the end of the rest
  plays two higher beeps, alongside the existing vibration. Skipping the
  rest is silent. Tones are generated with Web Audio (`lib/beep.ts`), so
  there are no sound files to load or cache.
- A speaker button on the rest bar mutes them; the choice is stored per
  device in localStorage.
- Limits: browsers only allow sound after a tap, which the set tick
  provides; nothing plays while the phone is locked or the app is in the
  background; an iPhone on silent stays silent.
- The end-of-rest side effects moved out of the state updater (a ref
  holds the current rest), so they cannot fire twice.
- The workout clock text opts out of hydration checks: the server and
  phone can disagree by a second, which made React re-render the page.

## 2026-09-26: Working sets start at the aim (Aman's request)

- Every working set not yet logged is pre-filled with this session's aim
  (weight and reps) instead of last session's numbers, so the usual case
  is one tap per set. Without an aim (no usable history) it falls back to
  last session, then to blank weight at target reps, as before.
- Last session's working sets are shown under the aim for reference, in
  one line: "Last time: 80 kg × 6, 6, 6, 6" (each set in full when the
  load varied).
- The ramp-up warm-ups now take 50% and 75% of today's aimed weight
  rather than last session's, so they lead into the weight actually
  lifted.
- In-session feel adjustments and sets already logged (resume) are
  unchanged.

## 2026-09-26: A logged set's weight carries to the next sets (Aman's request)

- When a working set is ticked, later working sets of the same exercise
  that are not logged yet take its weight (and pin add-on): 15 kg on set
  1, 17.5 kg on set 2, and set 3 shows 17.5 kg.
- A set whose weight was typed by hand keeps it (rows track
  `weightEdited`); reps are not carried. The feel chips still adjust the
  next set afterwards, starting from the carried weight.

## 2026-09-26: One exercise open at a time in the logger (Aman's request)

- The logger opens only the first unfinished exercise; the others show a
  one-line header (name, aim, sets done or a check) and open on tap,
  which collapses the current one. Order stays flexible.
- Picking how the last working set felt closes that exercise and opens
  the next unfinished one (wrapping to any skipped earlier), scrolled to
  the top under the sticky header. Waiting for the feel keeps its chips
  reachable; ticking alone does not collapse.
- The warm-up checklist collapses when every item is ticked or the first
  working set is logged, and can be reopened. On resume the logger opens
  the first unfinished exercise.

## 2026-09-26: Notes per exercise per workout (Aman's choices)

- One optional note per exercise per workout, in a new `exercise_notes`
  table (unique on workout and exercise; RLS owner-only with the same
  cross-owner checks as `sets`; only `note` is updatable, `updated_at` set
  by trigger; deletable to clear). Notes are not sets, so editing them
  does not touch the append-only rule.
- The note box opens only when "Add note" is tapped (Aman's rule), never
  automatically. It sits beside "+ Add set"; a saved note shows as a
  tappable line to edit or remove. Collapsed exercises show a note icon.
- Next time the exercise comes up, the logger shows the most recent note
  from another, non-cancelled workout under "Last time". The History page
  shows each exercise's note under its sets.
- No pinned (always shown) notes for now; `exercises.notes` stays unused
  and is where a pin would go.
- Reads return nothing on error, so the app keeps working before the
  migration lands; saving then shows an error.

## 2026-09-26: Set the seat or pin mid-workout (Aman's request)

- The exercise header in the logger shows the machine setting as a
  tappable badge ("Seat 5", "pin 7"), or "+ Seat / pin" when there is
  none. Tapping opens an inline field (Save, Enter or Cancel); an empty
  value clears it.
- It saves to `exercises.machine_setting`, so it applies to that
  exercise in every plan and every later workout, same as the plan
  editor's seat field. No schema change.
- Labels: a bare number reads "Seat 5"; text with words ("pin 7") shows
  as typed, in the logger and on Routines.

## 2026-09-26: Exercise-specific cool-down (Aman's request)

- Every workout ends with a cool-down checklist built from its exercises,
  like the warm-up: 3 easy minutes to bring the heart rate down, then up
  to five static stretches for the muscle areas the day worked, the
  most-worked first (primary muscle counts double; ties keep routine
  order), each naming the exercises it follows. `lib/general-cooldown.ts`
  shares the muscle-to-area map with the warm-up.
- Works for every plan, template or custom, since it only needs each
  exercise's muscle groups. Template exercises all have them, which is
  also why template days already had personalised warm-ups.
- The card sits above Finish, closed while training, and opens and
  scrolls into view when the last exercise is finished. Ticks are kept
  per device like the warm-up's. Warm-up and cool-down now share one
  `ChecklistCard` component.

## 2026-09-26: Progress screen (spec Milestone 5, Aman's request)

- Metrics come from two new security-invoker views over `working_sets`
  (spec rules 4 and 5: computed, never stored; warm-ups, deleted sets and
  cancelled workouts excluded): `exercise_session_best` (each workout's
  best set per exercise by Epley e1RM, with that exercise's set count and
  volume) and `workout_muscle_sets` (working sets per muscle per workout:
  1 for the primary muscle, 0.5 for each other).
- Weeks, the streak and the calendar are bucketed in the browser, in the
  viewer's local time (Monday start); the server runs in UTC. Those
  sections render after hydration (skeleton first) to avoid mismatches.
- Streak = weeks in a row with at least one workout; the current week does
  not break it until it is over. Daily streaks do not fit lifting.
- Progress tab: consistency (streak, workouts this week, 12-week calendar),
  sets per muscle this week vs last (top 8, "Show all"), and every exercise
  with its best set, e1RM and a 12-session sparkline.
- Exercise page: best and latest e1RM, an e1RM-per-session line chart
  (Recharts, per the spec; one series so no legend; straight segments so
  the line never implies values between sessions; 2px line, dots with a
  surface ring, hairline grid, tooltip on touch), top sets (best set of the
  five best sessions) and a session table that doubles as the chart's
  table view.

## 2026-09-26: Offline level 1, logging through a dropout (Aman's choice)

- Scope: a workout started online keeps working when the signal drops.
  Starting a workout with no signal at all (level 2) and offline History,
  Progress or plan editing are out of scope for now.
- Every change the logger makes (log set, undo, effort, finish, note,
  seat or pin) becomes an op in an IndexedDB outbox (Dexie, per the spec)
  before it is sent. The screen updates at once and never un-ticks on a
  network error, as it used to.
- Ops are sent oldest first and a transient failure (no connection,
  timeout, 5xx, expired session) stops the run so nothing overtakes it:
  effort must reach a set before the workout is finished and locked. A
  permanent refusal is shown on screen and dropped, never silent.
- Every op is safe to send twice: inserts use the phone-generated id and
  treat a duplicate key as done; updates only touch rows still in the
  expected state (set not deleted, workout not finished). Retries can
  never double a set.
- `OutboxSync` (root layout) sends on load, on reconnect, on returning to
  the foreground and every 15 s while anything waits, then refreshes the
  screen. iPhones have no background sync, so it only runs while the app
  is open; nothing is lost if it is closed. Storage persistence is
  requested.
- The workout header shows "Offline" / "Syncing, N waiting". Finish works
  offline: a "Workout finished, saved on this phone" screen waits, then
  opens History once synced (the analysis starts then). Opening a workout
  that still had queued changes reloads it once they land, since the
  server rendered it without them. Cancel and discard need a connection
  and flush the outbox first, so no queued set lands in a cancelled
  workout.
- Found in testing: the sync lock was cleared before it was set when the
  run ended synchronously offline, blocking every later sync. Fixed by
  clearing it after assignment.
- No schema change.

## 2026-09-26: Pin the Supabase CLI in CI

- The migrate job failed with "Failed to resolve latest Supabase CLI
  release: rate limit exceeded": `version: latest` makes setup-cli ask the
  GitHub API, which rate-limits shared runners, so the deploy never ran.
  Both workflows now pin a version (2.118.0), which downloads directly.
  Bump it deliberately when a newer CLI is needed.

## 2026-09-26: Welcome flow for new accounts, and plans for any equipment (Aman's request)

- New accounts land on `/welcome` after confirming (and Today sends
  anyone with no plan who has not finished or skipped it there). Step 1,
  all optional: name, gender (male, female, prefer not to say), weight,
  height, kg or lb, lifting experience. Step 2: where you train (gym, home
  with dumbbells, bodyweight only) and days a week (3 for newer lifters,
  4 otherwise, by default). Step 3: the suggested plan with every day and
  exercise, "Create this plan" or "Choose a different plan".
- Recommendation: the plan wizard's own ranking by days, except a newer
  lifter on 3 days always gets Full Body. Exercises follow the setup:
  every gym exercise has a dumbbell and a bodyweight version training the
  same muscles (`adaptToSetup` in lib/templates.ts); duplicates in a day
  are dropped; bodyweight moves get at least 8 to 15 reps. The plan wizard
  also has the equipment choice now.
- New optional profile columns (gender, body_weight_kg in kg, height_cm,
  experience, training_setup, onboarded_at), with check constraints.
  Existing users with a plan are marked onboarded by the migration, so
  nobody current sees the welcome. Settings links to "Your details" to
  edit them later.
- The sign-up email problem (a link to another site, no code) is Supabase
  configuration, not app code: Site URL and the Confirm signup template
  (see docs/SETUP.md step 2).

## 2026-10-05: Edit the day during a workout (Aman's choices)

- Each open exercise in the logger has an Edit button opening the same
  sheet as the plan editor: sets, reps, rest, name, seat, equipment,
  muscles, move up or down, remove, and a new Swap (another exercise in the
  same slot, keeping its position, sets, reps and rest). "Add exercise"
  sits below the list (library search or a new exercise).
- Aman chose: every edit made during a workout also updates the plan (no
  "just today" option). Structural edits mark a template plan custom, as
  in the plan editor.
- How: the edit operations moved to `lib/routine-edits.ts` and the sheet
  and add picker to `components/plan/`, shared by the plan editor and the
  logger. After an edit the page refreshes and the logger remounts (keyed
  on the day's exercises), so it rebuilds from the server with logged sets
  intact; the rest timer and open exercise are kept across the remount via
  sessionStorage. Typed but unlogged values are not kept.
- Edits need a connection, and queued offline sets are sent first, so
  nothing lands against a changed day. Removing an exercise with sets
  logged today keeps those sets in history (the confirm says so).

## 2026-10-05: Adding an exercise mid-workout: this workout only, or the plan

- Aman asked for a choice when adding an exercise during a workout. The add
  card now has "This workout only" (the default) and "Also add to <day>".
  Other edits (sets, reps, swap, move, remove) still update the plan.
- No migration. Workout-only exercises are kept in a cookie per workout
  (`wt-extra-<id>`, two days) that the workout page reads on the server, so
  they survive a reload and get last-time numbers and aims like any other
  exercise. Once a set is logged they also come back from the workout's
  own sets, so a cleared cookie or another device still shows them.
- They are listed after the day's exercises with a "This workout only"
  badge, start at 3 x 10, and can be added to the plan later from the card.
  Remove is offered only until a set is logged, since logged sets are
  history.

## 2026-10-13: Weight step per exercise (Aman's request)

- Each exercise has a weight step: the smallest plate or stack jump it
  uses. It is set in the exercise's edit sheet (plan editor, or the pencil
  during a workout) from 0.5, 1, 1.25, 2, 2.5 and 5 kg. Stored in kg in
  `exercises.weight_step_kg`, default 2.5 for every exercise, existing ones
  included (Aman: "by default keep it 2.5 for all").
- The aim for the session, the "easy" bump to the next set, and warm-up
  rounding all use it. This replaces the fixed steps by equipment (2.5 for
  barbell and machine, 1.25 for cable and dumbbell): cables and dumbbells
  now step by 2.5 kg too until changed. Bodyweight and other still
  progress by reps, so the option is hidden for them.
- Choices are shown in kg for now; pounds users would see kg steps here.

## 2026-10-14: Workout analysis moves to free models on OpenRouter

- Aman chose free OpenRouter models over the Claude routine, so every user
  gets an analysis, not only Aman. Privacy accepted: only exercise names,
  numbers, how sets felt and exercise notes are sent; no names, emails or
  ids. Free tier for now (50 requests a day for the whole app).
- `analyze-workout` now loads the workout itself (service role, server
  only), builds a few lines per exercise (today against last time, feel,
  new heaviest, note) and asks Nemotron 3 Super, then Nemotron 3.5
  Lightning, then OpenRouter's any-free-model router. It answers the
  webhook at once and does the work in the background
  (EdgeRuntime.waitUntil), so a slow model never holds up the database.
- Replies must be JSON {title, summary}: at most 6 words and about 60
  words, as Aman asked for quick and simple. Saved as a workout_review
  insight with generated_by 'openrouter' and the model in details; a re-run
  updates the same row. If no model answers, nothing is saved and the
  History card says it was skipped.
- The Claude routine is no longer called; its secrets can be removed.
- Phase 2 (an "Ask coach" chat with a per-user daily limit) comes next.

## 2026-10-14: "Ask coach" chat (Aman's request)

- An "Ask coach" button on Progress, and "Ask about this" on a workout's
  analysis card, open a chat sheet answered by free OpenRouter models
  (Nemotron 3 Super, then Nemotron 3.5 Lightning, then the free router).
  From an analysis, that workout is marked in the context so "explain
  this" and "what should I change" are about it.
- The `ask-coach` Edge Function (JWT required) reads with the caller's own
  token, so RLS applies, and sends a compact summary: profile basics, the
  active plan, the last 4 weeks' best sets (at most 16 sessions), sets per
  muscle per week, and the last 3 analyses. No names, emails or ids.
- Answers: at most about 80 words. Pain or injury questions get "see a
  doctor or physio". The coach cannot change the plan; it says what to
  change in the app.
- Chats are not stored. The app sends the conversation so far (last 8
  messages) with each question, so follow-ups and "I felt tired today"
  work within one sheet; closing it ends the chat.
- 10 answered questions per user per day (UTC), counted in `coach_usage`
  by `count_coach_question()` (security definer, caller only). Unanswered
  questions do not count. Users can read their count but not write it.

## 2026-10-14: Coach tab, "last 3 workouts", and stripping contact details

- Coach is now a bottom tab (six tabs; fits at 360px). Its chat is kept for
  the browser tab (sessionStorage), so switching tabs does not lose it; a
  New chat button clears it. Progress links to it; a workout's analysis
  card keeps "Ask about this" as a sheet focused on that workout.
- A "Last 3 workouts" / "Last 4 weeks" switch picks what the coach looks
  at. Last 3 adds every working set of the three latest workouts, with how
  each felt; the starter "How did my last 3 workouts go?" switches to it.
- Privacy guardrail (Aman asked): before anything goes to an outside model,
  email addresses, phone numbers and links are replaced with [email],
  [phone] and [link] in everything the user typed (chat messages, notes,
  plan, day and exercise names), in both analyze-workout and ask-coach.
  Weights, set lists and dates are left alone. Identity (name, email,
  user id) was never sent.

## 2026-10-14: Home page leads with your streak (Aman's request)

- The top of Today is now a greeting (by local time of day), a card with
  the week streak, this week's workouts against the plan's days per week
  (a bar and a Monday to Sunday row of days), and the total logged, then a
  link to the last workout showing its AI analysis title.
- Weeks and "today" are the viewer's own, so the card renders in the
  browser once mounted, like Progress. Imported workouts count for the
  streak and total. The plan name moved into the Next up card.

## 2026-10-14: Sign-up works with Supabase's default (link-only) email

- Supabase now requires custom SMTP before email templates can be edited,
  so the code-in-the-email templates in SETUP.md cannot be applied yet.
  The sign-up and reset screens now say "tap the link, or enter the code
  if the email has one".
- A confirm link opened in another browser (iPhone Mail opens Safari, not
  the installed app) cannot sign in, but the email is already confirmed by
  then; /auth/confirm now sends the user to sign in with "Your email is
  confirmed" instead of an error.

## 2026-10-14: Height in cm or feet and inches (Aman's request)

- The details step shows "Weight in: kg / lb" and "Height in: cm / ft & in"
  above the two fields. Feet and inches are two boxes; switching converts
  what was typed. Height is still stored in cm (one decimal), so no
  migration; the choice is not saved and starts at ft & in for lb users.

## 2026-10-14: Adjust a plan before creating it (Aman's request)

- The last step of the new-plan wizard ("Make it yours") and the welcome
  flow's suggested plan are now editable before anything is saved: move
  days up or down (the rotation order), rename, add or remove days, and per
  exercise change sets and reps, move it, remove it, or add one. A day with
  no exercises blocks creating until it gets one or is removed.
- Add exercise offers the user's library plus every exercise the built-in
  templates use for their equipment, so a new account has plenty to pick.
- The draft is plain TemplateRoutine data (lib/plan-draft.ts, unit tested)
  sent to create_plan as before; days per week is the draft's day count.
  If the draft differs from the template, the plan is created custom.
- The plan editor can now reorder days too (arrows on each day), which
  changes the rotation; it swaps the two days' sort_order.

## 2026-10-14: More room under the iPhone status bar

- In the installed iOS app the first line (the date on Today) was hidden
  under the status bar. pt-safe now adds 0.75rem below the notch inset and,
  in the installed app on iOS only, never less than 3.75rem, because iOS can
  report a zero inset on a cold start. Browsers and Android are unchanged
  apart from the small extra gap.

## 2026-10-18: Added exercises match the plan's sets and reps (Aman's request)

- An exercise added to a day (this workout only, also to the plan, or in
  the plan editor) no longer starts at 3 x 10. If it is already elsewhere
  in the plan it takes those sets, reps and rest; otherwise the day's most
  common sets x reps (ties: the earlier); 3 x 10 only for an empty day
  (lib/default-targets.ts). Adding a workout-only exercise to the plan
  keeps the targets it had.
- PRs: records, last-time numbers and progress are per exercise from every
  working set, whatever the day or workout, so sets of an added exercise
  count toward that exercise's PR when it is picked from the list (a newly
  typed name is a new exercise with its own record).

## 2026-10-19: Describe a plan in your own words, AI drafts it (Aman's request)

- New plan step 1 leads with "Describe it in your own words"; the welcome
  flow's suggested plan has "Describe my own plan instead" (it finishes
  onboarding, then opens the same screen via /plans/new?describe=1).
- The text goes to the draft-plan Edge Function (JWT required): contact
  details stripped, the user's own exercise names sent so the AI reuses
  them, free OpenRouter models with fallbacks. The reply is checked and
  cleaned before the app sees it: known equipment and muscles only, sets 1
  to 10, reps 1 to 50, at most 7 days of 12 exercises, names matched to the
  library. Uses one of the user's 10 daily AI requests (shared with Coach,
  coach_usage); failures do not count. No migration.
- The draft opens in the same plan editor ("Check and approve") under a
  disclaimer that AI can get it wrong and it is not medical advice. Nothing
  is saved until "Approve and create"; the plan is created with no template.

## 2026-10-19: Settings moves to an initials button, top right (Aman's request)

- The bottom bar drops Settings (five tabs: Today, History, Progress,
  Coach, Routines). A round 44px button with the user's initials (first and
  last name, one letter for one name, else the email's first letter) sits
  top right on every tab screen and opens Settings; it fills in while there.
- It is placed by the tab layout, level with the first line of the page;
  headers that start at the top leave room for it (pr-14). Screens that
  start with a back link line up with it naturally.

## 2026-10-19: AI plan drafts were timing out; progress screen

- Live logs: both Nemotron models spent their whole 40 s thinking before
  answering, and the three models ran one after another, so a draft took
  80 s or more. iPhone Safari gives up on a request after about a minute,
  so the app showed "Something went wrong".
- draft-plan now turns thinking off (it only restructures text) and races
  the models: the first starts at once, a backup after 12 s or as soon as
  one fails, the first usable draft wins and the rest are aborted, and it
  always answers within 50 s. ask-coach races the same way (backup after
  10 s, 50 s cap) but keeps its short thinking for better answers.
- While drafting, a progress screen shows paced steps and a filling bar
  ("Usually 10 to 30 seconds"). A timeout now says the AI took too long and
  that the text is kept, instead of a generic error.

## 2026-10-19: Themes, and a fitness disclaimer on AI plans

- Settings > Appearance lets each person pick a background (Dark, Light,
  Beige) and one of 10 accent colours. The choice is a cookie (`wt-theme`)
  so the server renders the right colours on first paint, with no flash.
  It is per device, not synced; that keeps it free of a migration.
- Each accent has two shades: a bright one on Dark and a deeper one on
  Light and Beige. A unit test checks every pair reaches 4.5:1 contrast
  against its background and against white button text.
- The installed iPhone app reads its status bar style at launch, so a
  change there shows after reopening the app. The picker says so.
- AI-built plans now show a standard fitness disclaimer (not medical
  advice, talk to your doctor first, stop if you feel pain or dizziness),
  and "Approve and create" stays disabled until the person ticks "I have
  checked this plan. I understand it is not medical advice and I exercise
  at my own risk."

## 2026-10-19: Privacy Policy and Terms of Use (Aman's request)

- Other people now use the app, it stores health-adjacent details (weight,
  height, gender) and the AI features send workout data to OpenRouter, so
  the app needs a plain-language Privacy Policy and Terms of Use.
- Pages at /privacy and /terms, readable without signing in. Linked from
  the login page footer, under "Create account" ("By creating an account
  you agree to..."), and from Settings > About.
- The privacy page only claims what the code does: the AI gets workout
  sets, exercise names, experience, where you train and typed text (with
  emails, phones and links removed), never name, email, gender, weight or
  height. It says free model providers may keep what is sent.
- There is no in-app account deletion yet. Requests go through Give
  feedback, handled by hand within 30 days. `CONTACT_EMAIL` in
  `lib/legal.ts` adds an email address to both pages once Aman picks one.
- These are templates, not legal advice; worth a lawyer's look if the app
  grows beyond friends.

## 2026-10-19: The app is called Repd (Aman's request)

- "Repd", short for "repped". It is used for the browser title, the
  installed app's name and home screen label, the login heading, and the
  Privacy and Terms pages. The icon has no text, so it stays.
- The repo, database and code names stay as they are; only what people
  see changes.
- The OpenRouter `X-Title` header in the Edge Functions says Repd too. It
  only labels requests in the OpenRouter dashboard, and goes live the next
  time the functions are deployed.
- The Supabase email templates are set in the dashboard, not the repo.
  docs/SETUP.md now shows the Repd wording to paste in.

## 2026-10-19: Restart button on the rest timer (Aman's request)

- The rest bar has a restart button (circular arrow) between the sound
  toggle and +15s. It starts the countdown again from the full rest time,
  including any +15s already added. Useful when a set is redone or the
  rest was interrupted.
- The bar's spacing was tightened so the extra button fits at 390px; every
  button stays 44px tall.

## 2026-10-19: "Update ready" banner and Check for updates (Aman's request)

- Each build carries an id (the commit, set in next.config.ts from
  GITHUB_SHA). /api/version returns the id of the build that is live now.
  When they differ, the open app is out of date.
- The app checks 3 s after opening, whenever it comes back to the
  foreground (installed iPhone apps resume rather than restart), when it
  comes back online, and every 15 minutes; at most once a minute.
- A banner above the tab bar says "A new version of Repd is ready" with
  Update (reloads) and a dismiss for that version. It is only on the tabbed
  screens, never in the workout logger, so it never interrupts a set.
- Settings > App shows the version (short commit and build date) and a
  "Check for updates" button that turns into "Update now".
- Pages always come from the network (public/sw.js), so a reload is all an
  update needs; no service worker change.

## 2026-10-19: App-styled confirm sheets; colours in onboarding (Aman's request)

- The 7 "Are you sure?" prompts (delete plan, remove day or exercise,
  discard or cancel a workout, remove a day from a draft) used the
  browser's confirm box, which on iPhone is a grey system alert that
  ignores the theme. They now use `confirmDialog()` from
  components/confirm-dialog.tsx: a bottom sheet in the same style as the
  feedback sheet, in the chosen colours, with a red button for anything
  destructive and Cancel focused first. Escape or tapping outside cancels.
- `<ConfirmHost />` is mounted once in the root layout, above other sheets
  (z-60), so it also works over the exercise editor in the logger.
- The first welcome step ends with "Your colours" (the same picker as
  Settings), so new people choose a look on day one and see it straight
  away. It is not shown when editing "Your details" later, since Settings
  has the picker. Kept inside step 1 rather than a new step, to keep
  onboarding at three steps.

## 2026-10-20: Custom weight step (Aman's request)

- The weight-step picker in Edit exercise gains a "Custom" option under
  the six presets. It opens a kg box that takes any step above 0 and up to
  20 kg (the database limit), rounded to 0.01 kg like the column; "1,5"
  works as well as "1.5". An invalid value shows a message and blocks Save.
- A saved step that is not a preset now shows as "Custom: 1.75 kg" with
  the value filled in, instead of being added to the preset buttons.
- No migration: the column already allows any value in that range.

## 2026-10-20: Aims build from the heaviest weight of last time (bug fix)

- aimForSession took the first working set's weight, assuming straight
  sets. When the weight went up mid-session (12.5 x 12, then 15 x 9 and
  15 x 10), the aim dropped back to 12.5 kg.
- It now builds from the heaviest load used last time. Below target: stay
  at that weight, one more rep than the weakest set at it ("Your top weight
  last time, one more rep"). Every set hit: add a step on top of it. How it
  felt (RPE) is read from the sets at that weight.

## 2026-10-20: Workout reviews compare with the same day last time (Aman's request)

- The review already compared each exercise with the last time it was
  done and flagged a new heaviest weight. It now also finds the last
  finished, not cancelled session of the same day (this Legs against last
  Legs) and adds: how many days ago, its length, working sets and kg moved,
  today's sets and kg moved with the % change, and exercises skipped or new.
- "kg moved" is load x reps summed, per-hand loads counted twice, so the
  number reflects both dumbbells.
- The prompt asks for 3 sentences (up to 75 words): how today compared
  with last time, one thing to watch, what to aim for next. No migration;
  it is an Edge Function change, deployed by hand like before.

## 2026-10-20: No "Aim" line in the logger (Aman's request)

- The "Aim: 20 kg x 13 · Same weight, one more rep" line under each
  exercise is gone. The set rows are already filled in with the aim, so it
  only repeated them. PR, last time and last note stay. The aim logic is
  unchanged (lib/progression.ts).

## 2026-10-20: Later sets copy the reps too when the weight changes (Aman's request)

- Logging a working set already carried its weight to the later unlogged
  sets. Now, when that changes a set's weight, it also takes the reps just
  done, because the planned reps were for the old weight: 15 kg x 10 on set
  2 makes set 3 15 kg x 10 instead of 15 kg x 12.
- Reps or weights changed by hand on a later set are kept (new
  `repsEdited` flag, like `weightEdited`). With no weight change, reps stay
  as planned, as before.
- How the set felt still adjusts the next one afterwards: Easy adds a rep
  (or a weight step at target reps), Max matches the reps done, Good and
  Hard keep the copied numbers.

## 2026-10-20: Each day's own warm-up and cool-down, editable, with AI (Aman's request)

- New nullable `routines.warmup` and `routines.cooldown` (text[]): up to 12
  lines of 1 to 200 characters, text only, no sets or reps. Null means
  automatic: the rule-based lists from the day's exercises (unchanged), so
  every day has one from the moment the plan is created, and it keeps up
  when exercises change. A list is the person's own and stays as written.
- Why not store the automatic list at creation: it would go stale the
  first time an exercise is added or swapped. Storing only edits keeps
  automatic days always right and custom days exactly as written.
- Plan editor: a "Warm-up & cool-down" row on each day opens a sheet with
  two text boxes (one step per line), "Write with AI", "Back to automatic"
  and Save. Saving the automatic text unchanged, or clearing it, keeps the
  day automatic. Saving does not mark a template plan custom.
- AI: draft-plan has a `mode: "prep"` that writes one day's warm-up (4 to 6
  lines) and cool-down (3 to 5 lines) from its exercises and muscles. It
  counts as one of the 10 daily AI requests and is only filled in for the
  person to check; nothing is saved until they tap Save.
- AI-described plans keep a warm-up or cool-down the person described
  (create_plan now stores "warmup"/"cooldown" when a day has them); the
  model is told to leave them out otherwise, so drafts stay short and fast.
- The workout logger uses the day's own lines when set, else automatic.

## 2026-10-20: Fix a logged set, and enter starting weights (Aman's request)

- Fixing: on a finished workout (History), every set is tappable. "Save
  fix" calls `correct_set`, which soft-deletes the set and inserts a
  corrected copy (same workout, exercise, set number, type, effort and
  time) in one transaction, so sets stay append-only (spec rule 1) and PRs,
  being computed (rule 4), follow at once. "Delete this set" soft-deletes.
  Both need a connection; logging itself stays offline-first.
- Finding a wrong PR: the PR on Routines links to the workout it was set
  in (looked up from exercise_prs.set_id), where it can be fixed.
- Starting weights (/starting-weights, from Routines, and a nudge on Today
  before anything is logged): one weight x reps per exercise in the active
  plan, saved as a finished workout with source 'baseline' and one working
  set per exercise. Aims, warm-up ramps and PRs use it like any logged set.
  It is not a workout: it is left out of the streak, workout counts, sets
  per muscle, the rotation and AI reviews (the review webhook only runs for
  'app'). History lists it as "Starting weights · entered by you", where
  each set can be fixed or deleted.
- Migration: workouts.source allows 'baseline'; new `correct_set` function
  (security invoker, so row-level security limits it to the caller's sets;
  not callable by anon).

## 2026-10-20: Help & FAQ page (Aman's request)

- /faq: 27 questions in six topics (getting started, during a workout,
  records and progress, plans, AI and Coach, account and data), each a
  tap-to-open answer of a few sentences, with topic chips and a search box
  that matches question and answer text. Public like the Privacy page, so it
  can be read before signing up.
- Linked from Settings ("Help and about", above Privacy and Terms) and the
  login page footer. Content lives in lib/faq.ts; a test checks every
  question has an answer, none repeat, and none use em dashes. Answers were
  checked against the code (aim logic, feel buttons, e1RM formula, streak,
  AI limit), so keep them in step when behaviour changes.

## 2026-10-21: "Try again" for a missing workout review (Aman's request)

- Live logs for the failed review: one free model's provider returned
  404 and the other two hit their 25 s timeout, one after another.
- The review now races the models like ask-coach and draft-plan: the
  first starts at once, a backup after 20 s or as soon as one fails, the
  first usable review wins, all within 110 s of background time. Each model
  gets far longer than 25 s, and a refusal moves on at once.
- The review card shows "Try again" when a review never came, and older
  workouts without one get "Get AI review". It calls analyze-workout with
  the user's own token and { workoutId }; the function checks the token
  with Supabase Auth and runs only for the caller's finished, not
  cancelled app workout that has no review yet, then analyses in the
  background while the card polls for up to 2.5 minutes. Webhook calls
  (secret header) work as before. Retries don't use the 10 daily AI
  requests, like the automatic reviews.

## 2026-10-21: Retry "JWT issued at future" (Aman's report)

- Opening the app after a while sometimes showed "Could not load your
  data: JWT issued at future". The proxy refreshes the sign-in token, and
  the new token's issue time comes from the auth server, which can be a
  second or two ahead of the database's clock; PostgREST refuses it until
  the clock catches up.
- load() now retries that one error after 1 s and again after 2 s before
  giving up, and getProfile does the same (it used to fall back to
  defaults silently, which is why the greeting showed "Today" instead of
  the name). If it still fails, the message says to reload instead of
  showing the raw error. Other errors are not retried.

## 2026-10-21: App shell for the tabbed screens (tab bar gap on iPhone)

- Aman saw a gap under the tab bar on some tab switches, gone once the
  screen loaded. The bar was position: fixed while the whole page
  scrolled; in the installed iPhone app, a fixed bar can sit too high for
  a moment when a long, scrolled page is swapped for a short loading
  screen (WebKit re-places fixed elements late when the scroll position is
  clamped).
- The tabbed screens are now an app shell: a full-height column (h-dvh)
  where only the content area scrolls (components/app-scroll.tsx) and the
  tab bar is an ordinary block under it, so it has nothing to drift from.
  Each tab starts scrolled to the top. Sticky elements inside the content
  (Coach input, Save on Starting weights) now stick to the bottom of the
  scroll area instead of allowing for the bar's height.
- Trade-off: tapping the iPhone status bar no longer scrolls to the top,
  since the page itself no longer scrolls.

## 2026-10-23: PostHog product analytics and session replay (Aman's request)

- posthog-js starts in instrumentation-client.ts (Next 15.3+ way), PostHog
  US cloud, settings defaults "2026-08-30". The project token is public
  (it can only send events), so it lives in lib/analytics.ts, not env.
- Requests go to /rpi on our own domain and are rewritten to PostHog in
  next.config.ts, so ad blockers don't drop them; proxy.ts skips /rpi so
  the Supabase session check doesn't run for them. Replays add some
  Vercel data transfer, fine at this size.
- Privacy: people are identified by their account id only
  (AnalyticsIdentity in the tabbed layout and welcome), never name or
  email, and reset on sign-out. person_profiles is identified_only.
  Replays mask every input, and any text with the "ph-mask" class
  (lib/mask.ts): the greeting with the name, the email in Settings, Coach
  messages and exercise and workout notes. Event properties are counts and
  choices, never typed text. Nothing is sent from localhost.
- Events: workout_started (once per workout), set_logged, workout_finished
  (sets, minutes, synced), plan_created (template, onboarding or ai),
  coach_question_asked (scope), ai_review_retried, warmup_written_with_ai,
  starting_weights_saved, set_fixed (fix or delete), theme_changed.
- The Privacy Policy (updated 23 October 2026) and FAQ now say what is
  recorded, how it is hidden, that PostHog handles it, and that recordings
  are kept 30 days.

## 2026-10-23: Paid AI backup and 20 requests a day (Aman added $10 credit)

- OpenRouter raises the free-model limit from 50 to 1,000 requests a day
  for accounts that have bought at least $10 of credit, and free models
  don't spend the credit.
- Each AI function now races four models: the two free Nemotron models,
  then a paid backup, deepseek/deepseek-v4-flash (about $0.09 in and $0.18
  out per million tokens, roughly $0.0003 a request), then openrouter/free.
  The paid one starts only when the free ones fail or are still slow (after
  20 s for Coach, 24 s for plans, 40 s for reviews), so most answers stay
  free and the AI should no longer give up when free models are busy.
- The paid backup runs with thinking turned off and shorter reply limits
  (800 tokens Coach, 2,500 plans, 600 reviews) to keep each answer cheap.
- The per-person daily limit (Coach, AI plans, AI warm-ups) goes from 10 to
  20. Copy now says "AI" rather than "free AI", and the Privacy Policy and
  Terms say a low-cost paid model may answer when free ones are busy.
- Spend guard: a monthly credit limit on the OpenRouter key, set by Aman.

## 2026-10-23: Paid model first for reviews and plans

Workout reviews and plans drafted from a description now go to the paid
model (deepseek-v4-flash) first, with the free models as backup. Coach
and warm-ups keep free models first. Reviews are the AI's main job and
come once per workout, and plans are built rarely and shape everything
after, so both should arrive quickly and reliably. At about $0.0003 a
review and $0.0005 a plan, a handful of users costs cents a month, and
the OpenRouter key has a monthly credit cap as a safety net. Privacy,
Terms and FAQ say which features use the paid model.

## 2026-10-24: Retry "JWT issued at future" in the Supabase fetch

The page-level retries for a just-refreshed sign-in never reached the
server: Next.js reuses the answer to an identical GET within one render,
so each retry got the same refusal back (the logs showed one request and
no retries). The Supabase clients now use a fetch (lib/supabase/
skew-retry.ts) that retries a PGRST303 refusal after 1, 2 and 3 seconds,
each time with its own AbortSignal, which opts that request out of
Next.js's reuse. It covers every read and write, not just page loads.

## 2026-10-24: Warm-up sets on any exercise

Every exercise in the workout logger gets a Warm-up button next to Add
set (Aman's request: e.g. dips on leg day). It adds a warm-up set before
the working sets: 50% of the first working set for 10 reps, then 75% for
5, then repeats the last one; blank weight for bodyweight. They are
logged as warm-up sets, so they never count towards records, volume or
the AI review. The automatic ramp on the first exercise is unchanged.
Logged warm-ups added by hand come back when a workout is resumed.

## 2026-10-24: Body weight log, and the load of bodyweight exercises

A body_weights table (one weight per person per day, kg) feeds a Body
weight card on Today: latest weight, change over about 30 days and a
graph of the last 90 days. Logging the same day again replaces it (insert,
then update on a duplicate, since only weight_kg may be updated). Before
anything is logged, the welcome flow's weight is the starting point.

Bodyweight exercises use it as their load: the AI review counts body
weight plus add-on in kg moved and is told the weight, Coach is told the
latest weight and its trend, and the logger shows it on bodyweight
exercises. PRs and the Progress views are unchanged for now: a PR that
includes body weight would drop whenever Aman loses weight, and the views
skip bodyweight sets entirely (a later migration can add them).
Privacy Policy and FAQ now say the latest body weight goes to the AI as a
number.

## 2026-10-24: Reviews and Coach check sessions against the day's plan

A review called 8 exercises "skipped" because the previous Lower 1 had
been mostly upper-body lifts, and Coach then named lifts that were done.
Reviews now say what was in the day's plan but not done, and what was
extra; last time's off-plan lifts are never called skipped, and a mostly
different previous session is flagged as not like for like. Coach, when
opened from a workout, gets that workout set by set with the same plan
check, and is told to trust it.

## 2026-10-25: Timed exercises (planks)

Exercises have tracking 'reps' or 'time'. A timed set stores seconds in
sets.duration_sec and leaves reps empty. For a timed exercise the plan's
target_reps is the target in seconds, so routine_exercises and
create_plan need no change. A trigger makes holds (plank, wall sit, dead
hang, hollow hold, L-sit, "hold") timed when created, by hand or AI, and
the migration switched existing ones that were never logged with reps,
turning a "3 x 10" plank into 3 x 30 s. correct_set gains an optional
p_duration_sec and copies the time when fixing a set.

The logger shows seconds with -/+ 5 s and a play button: the countdown
logs the set with a beep at zero; stopping early fills the time held.
Timed sets have no aim or ramp-up, carry their time to later sets, and
are left out of PRs, the Progress views and starting weights for now.
The AI review and Coach describe them as "45s hold".

## 2026-10-25: Alternate exercises that take turns (Aman's request)

A slot in a day can have up to three alternates (Lat Pulldown or
Pull-up), in a new routine_exercise_alternates table (owner-only RLS,
added and removed, never edited; removing the slot removes them). The
slot keeps its own exercise, sets, reps and rest, so nothing else in the
schema or create_plan changes.

- Which one comes up is worked out from history, never stored: the
  option after the one with the most recent working set in this day's
  workouts (else in any workout, for a new copy of a plan). With no
  history it is the slot's own exercise.
- In the workout the open card shows the options as one row of pills
  under the name (Aman picked this over tapping the name). The server
  builds every option's rows, so a switch is instant and works offline;
  a cookie per workout keeps it across a reload. The choice locks once a
  set is logged on it, so sets never land on the wrong exercise; a slot
  shows whichever option has sets today.
- An alternate that another slot of the day already uses, or that is
  today's extra, is not offered, so each exercise has one card.
- Set up in the exercise sheet (plan editor, or the pencil mid-workout).
  The plan editor shows "or Pull-up" under the exercise. Swapping a slot
  for one of its alternates drops it from the alternates.
- The AI review and Coach treat a slot as done when any option was done,
  and list it as "Lat Pulldown or Pull-up" when none was. They read the
  alternates with a fallback, so they work before the migration lands
  (Edge Functions are deployed by hand).
- The demo's Pull day has Pull-up as an alternate for Lat Pulldown.

## 2026-10-25: Intro tour, first-time tips and What's new

- One guide (lib/guide.ts, components/guide/guide-provider.tsx) shows one
  thing at a time: the intro tour, then unseen What's new entries, then
  first-time tips. What each person has seen is a list of keys on their
  profile (profiles.seen_tips), added through mark_seen(), so nothing
  repeats on another device. If the list cannot be read (before the
  migration, or an error), the guide shows nothing, since it could not
  record anything as seen either.
- Intro tour: 6 steps on Today that dim the screen and highlight Start
  workout, the tabs and the profile button. Everyone sees it once,
  existing users included (Aman's choice); Settings can replay it.
- First-time tips point at a feature the first time it is on screen: in
  the workout, the alternate pills, then the next set to log, then the
  feel chips; in Edit plan, the first exercise. Pages ask for a tip with
  useTip and mark the element with data-guide. Not in the demo.
- What's new entries live in code and are added only when Aman approves
  the wording (rule in CLAUDE.md). An entry shows once, in a bottom
  sheet, to people who joined on or before its date; Show me links to
  the feature. The first is alternates, linking to /plans/active, which
  opens the active plan's editor. Settings lists every entry.
- The feedback prompt waits while the guide is showing something.

## 2026-10-26: Workout screen survives a dropped signal

Aman hit Next's built-in "This page couldn't load" twice mid-workout.
The session recording showed Safari "TypeError: Load failed" each time
the app came back to the foreground during rest, with no server errors.
After a dead spot the outbox synced and called router.refresh(); on a
weak signal that re-fetch can fail partway and the error reached React.
- The outbox no longer refreshes the workout screen after a sync: the
  logger already shows what was logged. Other screens still refresh.
- app/workout/[id]/error.tsx replaces the generic page: "Connection
  dropped", sets are safe on the phone, and it retries by itself when
  back online or in the foreground, and every 15 s. It sends a
  workout_screen_error event, since PostHog had no exception capture.

## 2026-10-26: Heavier weight, fewer reps (Aman's request)

When the weight goes up (Easy during a workout, or next session's aim
after hitting every target), the reps are set to keep about the same
volume, load x reps, capped at the target: 12.5 kg x 10 Easy gives
15 kg x 8; 5 kg x 12 gives an aim of 7.5 kg x 8; a small jump (80 kg x
6 to 82.5) keeps 6. Double progression then builds the reps back up to
the target before the next increase. After Easy, later untouched sets
follow the next set, so set 3 no longer lags behind set 2.

## 2026-10-26: Tabs answer a tap at once (Aman's request)

Switching tabs sometimes paused before anything changed: Next shows a
tab's loading skeleton only once that tab's shell is prefetched, which a
weak signal delays. Each tab in the bottom bar now uses useLinkStatus:
while its screen is on the way, the tab lights up and a short bar slides
along the top of the tab bar (fades in after 100 ms, so fast switches
show nothing; a static bar with reduced motion). Coach got its own
loading skeleton instead of falling back to Today's.

## 2026-10-29: Agent instructions live in AGENTS.md (Aman's request)

So any coding agent can pick up work, not just Claude Code: the project
rules moved from CLAUDE.md into AGENTS.md (after Next's managed block,
which `next dev` keeps), and CLAUDE.md only imports it. New
docs/ARCHITECTURE.md maps the code as it is now, and docs/STATUS.md
lists what is live, in flight, waiting on a manual step, and known gaps.
SPEC.md is marked as the original Phase 1 spec. AGENTS.md also states
the shipping rule learnt the hard way: the default branch is production,
so work goes on a branch and a PR that Aman merges.


## 2026-10-29: Configure added exercises and enter previous records (Aman's request)

- Adding an exercise now has a confirmation step for sets and reps or
  seconds. New exercises offer a tracking choice; existing library entries
  keep their shared type so adding them cannot silently reinterpret history.
  The edit sheet still changes tracking everywhere when that is intended.
- Workout edits show syncing, saving and refresh progress and reject
  overlapping submissions. Plan slots and alternate history load together
  during a workout refresh. Queued sets still sync before structural edits.
- Workout-only targets live in a separate validated cookie alongside the
  existing exercise-id cookie. Old cookies still work. Adding the extra to
  the plan carries its chosen targets over.
- Draft plans retain selected targets and tracking. Before create_plan,
  explicitly configured new exercises are added to the library so the
  existing RPC can reuse their tracking without a schema migration.
- Creating a plan (welcome, template or AI) opens an optional previous-set
  step. Plan editors can enter records for inactive plans too. Exercise
  sheets and workout cards link directly to that exercise's record entry;
  workout links preserve the rest timer and return to the open workout.
- Records reuse baseline working sets (weight plus reps), not stored PR
  values. Existing PR calculations and exclusions still apply. Timed holds
  remain outside personal records. Baselines guide aims but do not count
  towards streaks or workout totals. No migration or deployment is required
  beyond the app change itself.

## 2026-10-29: Skip individual sets and review the current week (Aman's request)

- Any unlogged working set can be skipped and restored. Skips are saved on
  the current phone, keyed by workout and row, and work offline. They do
  not create a set or change the routine. Progress and the next unfinished
  exercise treat skipped rows as resolved while logged totals stay honest.
- Today shows a brief current-week AI summary. The week runs Monday to
  Sunday in Asia/Kolkata, Aman's choice. After a workout review is saved,
  analyze-workout loads every finished, non-cancelled app workout in that
  week and its active working sets, then asks for a separate short review.
  Imports, baselines and warm-ups are excluded. The prompt does not invent
  week-on-week progress or count future days as missed training.
- Reuse insights with kind weekly_review and the existing unique key.
  Each triggering workout gets a snapshot, avoiding a slow older job
  overwriting a newer workout's snapshot. Today chooses the greatest
  coveredThrough timestamp, polls after finishing, reloads on returning
  to the app and can retry the weekly stage without repeating the saved
  individual review. A weekly failure does not discard the session review.
- The Track by dropdown was disabled for existing library exercises. It
  now works: changing units creates or reuses a separately named version
  such as Carry (timed), preserving old history and other plan targets.
- Aman confirmed that What's new wording still needs his approval. The
  last merge did not add a WHATS_NEW entry; this is why it had no popup.
  No unapproved popup entries were added in this change.
- No database migration. analyze-workout still needs separate Edge
  Function deployment after review and merge; app CI does not deploy it.

## 2026-10-29: Analysis first on Today (Aman's request)

- The weekly review leads the page below a short greeting. Its preview
  shows the opening two sentences and, when the final sentence is advice,
  a Next focus callout. Both are visually bounded; the complete original
  text and review metadata are available through Read full analysis.
- Streak and weekly workout count share one small row, with seven activity
  dots below. Keep the existing local-calendar streak rules unchanged.
  The large flame, duplicated totals and separate last-review card are
  removed. The last-workout analysis link is inside the weekly card.
- Today shows one primary workout action: Resume for an open workout,
  otherwise Start for the next day. Other days are in a closed chooser;
  starting-weight setup follows the primary action. Plan management is
  reached through the existing View full plan and All plans screens.
- Body weight keeps its current value and Log weight action; its chart
  expands on demand and mounts only while open. The public demo and
  loading state use the same visual hierarchy.
- No schema, AI prompt or Edge Function changes. The final advice sentence
  is reused as written, never regenerated or invented by the UI. Popup
  wording was drafted in chat and still needs Aman's approval.

## 2026-10-31: How a set felt is a slider (Aman's request)

The four Easy/Good/Hard/Max chips wrapped "How did it feel?" onto two
lines and looked busy. Now the question sits on one line with the chosen
feel on the right, and below it a four-stop slider: a green-to-red
track, a thumb in the feel's colour, labels under each stop. Tap a spot
or drag; it saves when the finger lifts (one RPE write, not one per
stop passed). Arrow keys, Home and End work, with slider roles for
screen readers. No thumb until a feel is picked, since it stays optional.
What each feel does to the next set is unchanged.

## 2026-10-31: Good copies reps that beat the plan (Aman's request)

Aimed for 7, did 8 on a target of 12: Easy already made the next set 9;
Good now makes it 8 instead of dropping back to the planned 7. Only when
the set was at the planned weight and beat the planned reps; otherwise
Good leaves the next set as planned. Hard is unchanged (keeps the plan),
Max still matches the reps just done.

## 2026-10-31: The feel slider stops anywhere (Aman's request)

The slider no longer snaps to the four named stops: anywhere in between
is allowed, for example between Good and Hard. The four stops sit evenly
on the track at their RPE (Easy 6, Good 7.5, Hard 9, Max 10) and a point
between two stops is saved as the RPE in between, in half steps (8 or
8.5 between Good and Hard), since `sets.rpe` already holds any value 1
to 10. The label and what the next set does follow the nearest feel
(`feelFromRpe`), so the rules are unchanged; the thumb's colour blends
between the stops. Arrow keys move half a step. Maths in `lib/feel.ts`.

## 2026-10-31: Exercises done early move up (Aman's request)

If the cable for Lateral Raise is busy and Pec Deck is done first, Pec
Deck now moves above Lateral Raise, and Lateral Raise is next instead of
being passed by. The logger shows exercises started this workout first,
in the order they were started, then the rest as planned
(`workoutOrder` in lib/session.ts). It is automatic, with no buttons, and
only for this workout; the plan is unchanged. The order updates when
moving between exercises, never mid-set, so a card never jumps under a
finger. After a reload it is rebuilt from the order of the logged sets.

## 2026-11-01: Muscles worked and a body heatmap, via the anatomy explorer (Aman's choice: link, not merge)

Aman's Human Anatomy Explorer (a separate GitHub Pages site,
amanbaid99/HumanAnatomy) now takes link parameters (?muscles=, ?heat=,
?theme=, ?embed=1). Repd opens it in a tall sheet rather than bringing
the 18 MB model and its CC BY-SA assets into this repo.
- Exercise card: a chip with the main muscle ("Lats +1") opens "Muscles
  worked": one line per group, main first (MUSCLE_INFO in lib/anatomy.ts),
  and See in 3D opens the atlas with those muscles lit and the rest dimmed.
- Progress: On body opens this week's sets per muscle as a heatmap, 10
  working sets or more fully red, fewer paler, none dark.
- Repd's 16 broad groups map to the atlas's own muscle ids
  (ATLAS_MUSCLES; a test pins the ids). The model only loads when a sheet
  opens. The theme follows the app (light or beige bases open it light).

## 2026-11-03: Muscles trained alongside the finished workout review (Aman's request)

- Read the latest merges, including PR #12's linked anatomy explorer and
  PR #11's workout-only ordering. Keep the atlas separate and on demand.
- Once a workout_review is available, its card also shows Muscles trained:
  the top four groups and an expandable remainder, with a button that
  highlights all trained groups in the 3D atlas. It appears both for a
  review loaded initially and when polling/retry completes. Never open a
  modal or download the 18 MB model automatically on review completion.
- The existing SQL workout_muscle_sets view supplies that workout's live
  working-set contributions, with main muscle 1 and supporting muscle
  0.5. This reflects the exercises actually logged, including alternates,
  extras, bodyweight and timed sets, rather than the current plan or AI
  guesses. Warm-ups and deleted sets are excluded by the existing views.
- Query by workout_id using the signed-in server client and existing RLS.
  The read runs alongside the other History reads and is optional; a
  missing view/read error or unknown muscle group cannot hide the review.
  The atlas receives only known muscle ids and theme, no workout or user
  identifiers, notes or review text. No migration or AI change.
- The public demo's finished state shows a clearly labelled sample review
  and recap. Sample mode sends no AI requests or read receipts. Anatomy
  opens reuse anatomy_opened with from=workout_review, without personal
  properties. What's new wording is drafted in chat and awaits approval.

## 2026-11-03: Automatic body map and confirmed muscle suggestions (Aman's request)

- Supersedes the tap-only post-review map: the linked atlas now loads
  automatically on the finished workout page, before analysis arrives.
  It has a fixed-height inline viewport, an expanded view and a separate
  tab fallback. Expanding unmounts the inline iframe to avoid two active
  3D renderers. The dominant workload picks the front/back starting view.
- Shading is an illustrative workload index, not measured activation,
  fatigue, growth or strength. Each logged working set contributes reps/10
  or hold seconds/30; missing reps/time contributes one unit. Main muscle
  gets the full contribution and supporting muscles half. The fixed
  colour scale reaches full red at ten units. Warm-ups, deleted sets and
  unmapped groups contribute nothing. No weight assumptions or stored
  metrics, and the existing SQL muscle-set totals remain unchanged.
- Reuse draft-plan mode=muscles, its configured models, quota and secrets.
  Authenticate the user explicitly for this mode. Send only redacted
  exercise name and equipment; do not send the library, history or ids.
  Filter output to known muscle groups, with an empty result for ambiguity.
  The AI never writes exercise metadata. Suggestions remain a separate
  proposal until Use these muscles; Add/Save is the persistence boundary.
- The picker is available for custom/unmapped additions, exercise edit
  sheets, draft exercise controls and missing mappings on the recap.
  Manual selection remains available when AI is offline or unavailable.
  The person can change the primary muscle. RLS owns every write; saving
  applies to that exercise throughout plans/history. Drafts preserve
  explicit confirmation and carry it across days using the same exercise.
- No schema migration or new dependencies. Deploy draft-plan separately
  with JWT verification on after merge. The old function fails gracefully
  into manual selection until the new mode is deployed. Popup wording
  still requires approval and is not added automatically.

## 2026-11-03: Lightweight workout overview and approved release note

Aman requested a basic body overview with detailed anatomy on demand.
Use a local schematic front/back SVG with the existing workload scale,
neutral untrained regions and no external assets. The 3D atlas loads only
after View detailed anatomy. Keep mapping controls and explanatory totals
in the recap. This reduces loading and visual clutter while analysis runs.
Aman approved the Your workout, on the body popup; add the approved copy
to WHATS_NEW with a History link. No backend or schema changes.

## 2026-11-03: One workout recap for analysis and muscle workload

Aman asked to combine the analysis and body UI. Use one card with the
analysis first, followed by the local workload map on phones. Wider screens
place them side by side. Keep polling and retry inside the analysis region
so pending or missing reviews never block the body overview. Preserve
mapping controls and load the 3D atlas only on request. Reuse the approved
body-map release note; this is a layout refinement of the same feature.

## 2026-11-03: Short muscle line in the recap, body map on its own page (Aman's request)

Aman found the muscle part of the workout recap too large. The recap now
shows one line, the three most worked muscles with colour dots, a note
when exercises are missing muscles, and See body map and details. That
opens `history/[id]/muscles` (sample at `/demo/muscles`): the front and
back map, a list from most to least worked with bars, how it is worked
out, mapping for missing exercises and View in 3D.
- Aman asked that the darkest part show the most worked muscles, so
  shading is now relative to that workout: the top muscle is 100% and
  deepest red, the rest are shaded against it (`rankedWorkload`). This
  replaces the fixed ten-unit scale for the workout map and its 3D link,
  so a light session still shows clearly what it hit. The units
  themselves (reps / 10, hold / 30 s, supporting muscles half) are
  unchanged. Progress keeps its fixed weekly scale, where an absolute
  amount of sets matters.
- A page rather than a sheet, so it has its own back button and link.

## 2026-11-03: Full weekly analysis page; recap map back in History (Aman's correction)

PR #17 misread the request. What Aman wanted: Today keeps a small "Your
week so far", and Read full analysis opens a standalone page with the
full weekly analysis and a body heatmap; the History workout keeps its
heatmap next to the analysis as before.
- `/week` (sample `/demo/week`) shows the whole weekly review, then
  `MuscleMap`: front and back map, Less to Most worked legend, View in
  3D, a most-to-least list and how it is counted. The week's amounts are
  the SQL muscle set totals (main muscle one per set, supporting half),
  Monday to Sunday India time, the same week as the review.
- The History recap and `WorkoutMuscles` are restored to their PR #16
  form; `history/[id]/muscles` and `MusclesSummary` are removed.
- Relative shading from PR #17 stays (the most worked muscle is darkest),
  since Aman asked for the dark parts to show the most worked muscles.

## 2026-11-03: Last updated time in Settings (Aman's request)

Settings shows "Last updated" with the date and time the running build
went live (`updatedLabel` in lib/version.ts, from the build time CI bakes
in), next to the short version id. It is formatted on the phone, not the
server, so it shows the phone's own time zone.

## 2026-11-03: Compact Today UI and approved UI fixes release note

Aman approved the home UI recommendations and requested a live release with
What's new titled UI fixes. Keep weekly analysis first during normal use,
but integrate streak and calendar in its footer. Show a two-line preview
and short next focus. Preserve the dedicated full weekly analysis page
from PR #19, rather than introducing a competing bottom sheet.
Move Resume above the insight during active sessions. Put alternate days
inside the next-workout card; keep a separate one-tap latest recap link.
Use a quieter body-weight row, with entry and chart available on demand.
Strengthen the selected navigation state and add short press feedback only
when reduced motion is off. All changes reuse existing reads and writes.
No migration, AI change or new dependency. Release via PR and CI, then
verify the exact live build and mobile demo. The approved release entry
is UI fixes and describes the cleaner Today layout and quicker resume.

## 2026-11-03: History timeline with search and recap visibility

Aman approved weekly grouping, date tiles, compact metadata, filters and
recap labels after sharing the beige-theme History screenshot. Use the
viewer timezone consistently for date tiles, inclusive filters and Monday
week boundaries. Group older rows by month, including the year. Highlight
only the latest logged session, not imported or starting-weight entries.
Count active working sets in Postgres through a batched embedded query;
exclude warm-ups and soft-deleted sets. Recap ready means a saved workout
review exists. Metadata failure must not block the list or invent counts.
Search and date/source filters operate on the existing latest 100 entries;
show that limit when reached. No schema changes, stored metrics or AI calls.
Keep list rows compact and the full body map inside the workout recap.
Add a public sample at /demo/history. No new popup until wording approval.

## 2026-11-03: Correct Today layout from the owner's phone screenshot

The compact Today layout still cramped a long recommendation beside its
label and crowded day labels with dots. Stack the focus label and preview
inside a quiet inset. Keep full analysis one tap away. Shorten visible
weekly progress to count/goal while retaining a full accessible label.
Use seven aligned day markers with trained fill and a today outline.
Move the plan name into Choose another workout and tighten workout metadata
spacing. Preserve active-session priority and all training calculations.
Validate beige/orange at 320, 390 and 430 px with long sample analysis;
reuse the existing approved UI fixes release entry for this correction.

## 2026-11-03: Visible feedback while applying an app update

Aman reported that Update worked but gave no feedback. Both the bottom
banner and Settings now share an Updating state, spinner and disabled
controls. Commit the state before starting reload and allow a painted
frame first. Ignore repeated update requests, including across surfaces.
If the browser rejects reload, restore the controls with a retry message.
Keep the existing network reload mechanism and no changes to saved data.
Use button aria-busy and live status text without suppressing announcements
on the live region. Spinner animation respects reduced motion. Reuse the
approved UI fixes release entry for this correction.

## 2026-11-03: Map missing muscles from Progress (Aman's request)

Exercises with no muscle groups add nothing to Sets per muscle. Progress
now lists every active exercise in the library that has none, under
Sets per muscle, with the same Map button and muscle picker (manual or
AI suggestions, confirmed before saving) as the History recap. The list
and sheet moved into `components/anatomy/unmapped-exercises.tsx`, shared
by both. Saving updates the exercise, and the SQL view reads muscles
live, so past weeks count it too. A failed library read only hides the
list.

## 2026-11-03: Today card and approve-all AI muscle suggestions (Aman's request)

Aman asked for a dismissable card on Today for exercises without
muscles, and for AI to suggest all of them for one approval.
- Today shows the card while any active exercise has no muscles. X marks
  `muscles-hide:<exercise id>` for each current one via `mark_seen`, so
  the card returns only when a new exercise needs muscles. Hidden in the
  demo (no guide).
- Suggest with AI opens `BulkMuscleSheet`: one `draft-plan` request with
  `mode: "muscles_batch"` (up to 20 exercises) counts once against the
  daily AI allowance, instead of one request per exercise. Names and
  equipment only, redacted, filtered to known groups; an unsure answer is
  left empty for the person to fill in.
- Each suggestion is ticked when it has muscles; the person can untick or
  edit any (same MusclePicker), then Approve saves only the ticked ones.
  The AI never writes. If the AI is busy or the allowance is used, the
  sheet says so and the person picks by hand.
- The Progress and recap lists get Suggest all with AI when two or more
  need muscles. `MappingDialog` moved to its own file.
- Needs `draft-plan` deployed after merge; the old version rejects the
  new mode, which the sheet handles as "unavailable".

## 2026-11-03: Calendar week with a last-week switch; light theme by default (Aman's choices)

- Aman asked whether the weekly analysis should be the last 7 days or
  this week. It stays Monday to Sunday (India time): plans, the streak and
  Progress are weekly, a rolling window would need the AI review rewritten
  every day and would mix two plan weeks. To avoid a nearly empty card
  early in the week, Today shows last week's finished analysis, labelled
  Last week, until this week has a workout. `/week` gets a two-option
  This week / Last week switch (`?week=last`). No custom ranges.
- Light is now the default theme (`DEFAULT_THEME` in lib/theme.ts) and
  the web app manifest colours. The choice still lives in the `wt-theme`
  cookie per device, so anyone who picked a theme, dark included, keeps it.

## 2026-11-03: Simpler week rule and a more compact weekly card (Aman's request)

- The Today card now shows this week's analysis whenever it exists, and
  otherwise last week's (labelled Last week). Before, last week only
  showed until the first workout, which left the card empty while a new
  workout's analysis was still being written.
- Layout: "This week" and the dates (short form, "2 to 8 Nov") sit on the
  right of the title row; below 360 px only the dates show so the title
  is not cut. Next focus is an inline line ("Next focus: ...") instead of
  a callout, and the overview gets three lines instead of two.

## 2026-11-03: Progress organized by strength, muscles and consistency

Aman approved all recommendations after the virtual-browser review. Use a
compact summary and accessible Strength/Muscles/Consistency tabs, defaulting
to Strength. Preserve search, period and sort while switching tabs. Coach
becomes a small secondary link. Show latest performance separately from
all-time bests, with changes tied to the selected 4/12-week or all-time
period. A single session never implies improvement or decline.
Compare this week's muscle sets with last week's on one scale, noting the
unfinished week and contribution weights. Keep unmapped/bulk mapping from
the latest merge. Static anatomy is available under Muscle overview, with
3D loaded only on request. Consistency shows recent weeks and a collapsed
12-week calendar with month labels and a legend.
Streaks read full finished, non-cancelled dates with paginated owner-scoped
queries, excluding starting weights. Session bests and muscle-set reads are
also paginated so a server row cap cannot silently remove newer sessions.
All 1RM, volume and set-contribution metrics still come from existing SQL
views. Local week boundaries use calendar days across DST changes.
Exercise details share a view with the public demo, include chart periods,
units and a persistent session picker, plus full-row session touch targets.
No migration, new dependency, stored metric or Edge Function change.
New What's new wording still requires approval before insertion.


## 2026-11-04: Four-stage coach feedback implementation

Aman requested all four stages and full testing. Keep the three Progress tabs
and disclose reports progressively rather than adding dashboard cards.
KG/LB changes convert display/input only. Custom rest accepts whole seconds
from zero to one hour. Equipment substitutions explicitly choose session-only
or future-plan scope, cannot replace logged exercises and never inherit the
original exercise's weights. Band and plate are distinct equipment values.

Weekly external-load volume is SQL-derived and excludes incomparable work.
Per-hand loads stay entered-load values, unlike the broader AI review's total
kg moved. Label this difference and the primary/full, supporting/half muscle
estimates. Report weeks use Asia/Kolkata as previously requested. Snapshot
weekly goals prospectively, preserve closed weeks, cap completion at 100% and
show above-target sessions separately. Do not infer missed days or old goals.

Measurements are optional, normalized to kg/cm, and body fat needs a method.
Monthly prompts require a different month and 28 days, count recent weight
logs, and support snooze/disable. Coverage is a factual zero-set observation
against an explicit goal, withheld for insufficient or unmapped history;
exclusions and recovery pauses avoid treating every omission as a problem.

Human coaching requires a private single-use expiring invitation, named coach
preview and explicit client consent. Measurements default private. Keep core
owner RLS intact and expose only whitelisted client records through guarded
RPCs. Revoke future access immediately; previously viewed information cannot
be recalled. Clients retain assessment history. Coaches record observations,
agreed adaptations and review dates manually; stale cues request review.
Automatic diagnoses and corrective exercise prescriptions are out of scope.

Production migration approval and separate What's new wording approval remain
required by the repository rules. Local test approval is not production SQL
approval. All validation uses disposable synthetic records.


## 2026-11-04: Approve the feedback release

Aman approved the exact three migration files and the proposed What's new
wording, and authorized merging, migrating and deploying PR #29. The SQL
remains unchanged from the reviewed files. Add the approved popup with a
Show me link to Progress. Deploy draft-plan separately after migrations.


## 2026-11-04: Consolidate measurement units and remove Settings rest controls

Aman asked to remove the Settings timer option because each workout already
provides rest editing. Remove both the default-rest summary and its editor;
keep workout/plan rest editing and the existing fallback duration. Settings
has one Units and measurements section with Metric (kg/cm) or Imperial
(lb, feet/inches for height, inches for circumferences). The existing units
preference drives the system without a migration. Personal details and
measurement check-ins use it and link back to Settings instead of offering
separate selectors. First-run onboarding uses the same combined selector.
Saving personal details preserves unedited stored weight and height rather
than round-tripping rounded imperial display values, and does not overwrite
the measurement preference selected in Settings.


## 2026-11-04: Separate rest, quick swaps and today's AI adaptation

Aman replaced the combined Equipment / rest menu with a Rest timer chip.
Presets save with one tap; custom durations save directly without scope
selection. Routine rest persists through the existing offline outbox, while
extra exercises keep session-only rest. A reload only restores edits that
were pending before the screen opened, and never rest-only operations, so
saving or reconnecting cannot dismiss the picker unexpectedly.

A separate Swap exercise chip offers ranked library/template choices, search
and AI alternatives constrained by available equipment and the original
primary muscle when mapped. A selection changes only this session and uses
the replacement's own history. Logged sets prevent replacing that exercise.
AI can adapt up to 15 remaining planned exercises to a dumbbell day. The
person previews and accepts exercise/muscle/target suggestions first; logged
exercises and manually added extras stay intact. Bulk cookie adjustments
resolve replacements together, allow valid slot-to-slot moves and reject
duplicates. Targets and swaps persist on this device for the active session;
they do not rewrite the regular plan or logged sets.

The draft-plan alternatives and adapt_day modes explicitly authenticate,
share the daily quota, redact input and avoid reading the exercise library
into model prompts. They validate equipment, response counts, duplicate
exercises and known primary muscles. No body measurements, workout notes or
coaching observations are sent. A dedicated deployment with JWT verification
on is required; no migration is added.

Aman also paused human coach/client sharing entirely in the app. Remove its
entry points and reminders and make all coaching pages unavailable. Retain
stored records and consent-scoped backend APIs for possible restoration;
there is no database deletion or new sharing permission. AI Coach remains.
Remove obsolete coaching claims from release copy and Help. Draft new popup
wording for the AI workout controls separately for owner approval.

Narrow-phone checks also found the existing set-row rep stepper overflowing
at 320 px. Below 360 px, use a directly editable 48 px rep field instead of
compressing plus/minus buttons; larger screens keep the steppers.


## 2026-11-04: Approve the session controls release

Aman approved the proposed More flexible workouts popup and release of
PR #30. Add the exact approved wording and deploy draft-plan with JWT
verification enabled. No database migration is added.

## 2026-11-04: UI phase 1, focused logging and current-week goals

Use the explicit current-week snapshot before a plan default. Closed-week
snapshots stay unchanged; unavailable data shows one explanation. Today uses
the report count so its goal summary agrees with Progress. Preserve all
existing week calculations in this phase.

Focus the first unlogged, unskipped working set, with an explicit Log set
action and All sets access. Keep the most recent effort/undo row visible,
and preserve entered values when opening secondary controls. Put exercise
options, previous sessions and ramp-ups in compact disclosures. Preparation
can be explicitly skipped without checking it off. Add weight names the
add-on action, and wrapping controls keep 44 px targets on narrow screens.

Only show local save success after IndexedDB accepts a set. Keep offline
queues, the full effort scale and +15s rest increment. Finish explains
completed, skipped and unlogged working sets and optional energy endpoints.
Human coaching stays paused by Aman's explicit clarification; P3.5 to P3.7
are deferred. Deliver four review PRs without merge or deployment.

## 2026-11-04: Weekly analysis page leads with the takeaway (UI Phase 2, P2.4)

Per the UI requirements, the weekly page now opens with the review title and
a Next focus line (the review's final recommendation, moved up rather than
repeated), then the rest of the text, then the body map. Reviews with lists
or bold markup are left whole. The page separates four states (ready, on
its way, no workouts, could not load) using a separate count of that week's
app workouts, and a failed analysis read no longer hides the muscle map.
Week boundaries and the review text are unchanged. Aman asked to leave
P3.5 to P3.7 (human coaching) out of this UI work.

## 2026-11-04: One set of recap labels in History (UI Phase 2, P2.2)

History rows now say Recap ready, Recap on its way (within 10 minutes of
finishing, matching the recap page's polling window) or No recap, with
Latest added the same way to any of them (`recapStatus` in lib/history.ts).
An unknown status shows nothing on the row; the single page notice
explains it. Active filters are summarised beside Clear so they stay
visible when the panel is closed.

## 2026-11-04: Compact Today card states (UI Phase 2, P2.1)

The weekly card's empty state is one line (`weeklyCardEmpty`): on its way,
appears after your first workout, or couldn't load with an inline Try again
that re-reads in place. Refresh analysis became a small secondary button.
Secondary prompts stay below the main action, so with no plan the monthly
check-in moved under Create a workout plan. The India-time count versus
device-week day dots is left for P2.10.

## 2026-11-04: Recap leads with session results (UI Phase 2, P2.3)

The workout recap now opens with local results (duration, exercises,
working sets, energy; `sessionResults` in lib/history.ts) so there is
something useful while the AI analysis is pending. The requirement asked to
reduce the body map's footprint; Aman asked on 3 November to keep the map
visible beside the analysis, so it stays visible but smaller in the recap
(`compact` on WorkoutBodyDiagram) rather than collapsing behind a tap. A
Jump to logged sets link keeps corrections close.

## 2026-11-04: Exercise progress leads with the latest session (UI Phase 2, P2.9)

The exercise page now opens with the latest session and shows the best ever
as a secondary line, or "Your best yet" when they match
(`exerciseHeadline` in lib/progress.ts), so a lift that has dipped does not
lead with an old record. Top sets became a collapsed section after Sessions,
and session volume uses the weekly reports' "kg × reps" wording. Chart and
session details are unchanged.

## 2026-11-04: Plain wording in weekly volume reports (UI Phase 2, P2.8)

The volume report now says what its number means under the headline, uses
"sets counted / not counted (bodyweight, bands or timed)" instead of
eligible and excluded set contributions (`reportSetsLine`), and formats
every volume the same rounded way as exercise progress (`volumeLabel`). The
in-progress week is labelled and drawn lighter. Loading and errors appear
beside the breakdown menu that caused them. The SQL report, week
boundaries and the Consistency panel are unchanged.

## 2026-11-04: Show every working set in its original order (owner feedback)

Aman logs some sets after performing them and needs the full set list to
stay visible. Replace the single-set default and All sets toggle with an
always-visible list for the open exercise. Keep the next unlogged, unskipped
set highlighted without moving it ahead of earlier rows. The header shows
logged and total counts, with skipped work identified separately.

Keep editable prefilled values, one-tap logging on any row, effort feedback,
Undo, skip/restore, added sets and all existing workout behavior. No save,
outbox, metric, progression or week calculation changes. This supersedes the
Phase 1 default of hiding other working rows, while retaining its visual
current-set focus. Carry the review-only CI guard from PR #40 so validation
of this independent fix does not publish a preview; production releases and
other feature previews keep their existing behavior.
## 2026-11-04: One current goal in Consistency (P2.7)

After reviewing the owner's merges through PR #37, continue with Consistency
as suggested by the UI tracker in PR #38. Lead with one recorded current-week
goal, its dates and completion. Put the four previous weeks behind Recent
weeks and targets. Missing historical targets show counts only with one
explanation, rather than repeating unavailable labels or inventing goals.
Above-target completion keeps the existing 100% cap and extra-workout count.

Remove the duplicate current-week and recent-week lists from this tab. Keep
the existing streak and expandable 12-week calendar together. Place Progress
tabs before the supporting summary so they do not jump when switching to
Consistency. Let tabs reflow with enlarged text. Strength filters remain in
the parent state. No training calculation or week definition changes here;
weekly target reports use India time and the streak/calendar retain clearly
labelled device time. The separate P2.10 review is still open. Coaching stays
paused, and What's new wording remains subject to owner approval.

## 2026-11-04: Strength results before supporting summaries (P2.5)

Recheck the owner's new tracker merge at e3d8f24 and preserve Consistency
in the still-open PR #39. Put the Strength exercise list directly after
its filters; activity counts remain in Training overview below the results.
Emphasize the latest set and selected-period change, with the all-time best
secondary. Keep one-session trends unavailable and explain that missing
load/rep estimates are not zero progress. Keep filtering, sort, periods,
SQL metrics, kg storage and week boundaries unchanged. Align the trend arrow
with the existing 0.05 display threshold, including exact boundary values.
Mask complete performance rows for replay privacy. Tabs and summary cards
reflow at larger text sizes without shrinking touch targets. Filters stack
and sparklines stay with secondary record details so larger text retains
space for readable exercise names and performance.

A review-only handoff must not race automatic preview jobs. The existing
workflow published previews during earlier branch updates before cancellation
completed. Reserve `ui/review-*` branches for validation without deployment.
Only the deploy job is skipped for this prefix; app/database checks still
run, normal feature branches retain previews, and the existing production
branch keeps its release behavior. No credentials or migration logic change.

## 2026-11-05: Finish and release the remaining UI phases (owner approval)

Aman explicitly approved completing all remaining UI changes one by one and
releasing them without another approval step. Continue using review branches,
PRs, browser evidence and passing checks, then merge and verify production.
This authorizes the remaining weekly-boundary alignment and concise release
copy describing the delivered changes. Human coaching remains paused as
previously requested. No schema changes are planned; preserve existing data,
logging, privacy and training behavior.

## 2026-11-05: Muscle results before coverage editing (P2.6)

Keep the 28-day coverage status short and move the full explanation, goal,
exclusions and recovery pause into a sheet. Opening it starts from saved
preferences, so cancelled edits cannot leak into later saves. Failed saves
keep the editor and inputs visible. Preserve the existing profile write,
coverage prerequisites and recovery semantics. Put the device activity
summary behind Training overview below muscle results. The shared native
modal sheet traps focus, supports Escape and returns focus to its trigger.


## 2026-11-05: One India-time week for directly comparable metrics (P2.10)

Aman's Asia/Kolkata choice and approval to finish all phases authorize this
alignment. Muscle comparisons, Today day markers and fallback weekly counts
now share the SQL reports' Monday midnight India boundaries. Compare actual
timestamps, including offset inputs, with an inclusive start and exclusive
next Monday. Do not alter SQL totals, historical goal snapshots, imported
work handling or historical date rendering. Device-local streaks and the
activity calendar remain unchanged and labelled; they describe a different
activity rhythm, not goal completion. Verify Sunday/Monday and DST in
multiple host/browser timezones.


## 2026-11-05: Optional measurements and grouped Settings (UI Phase 3)

Keep Settings as grouped destinations, with units and colours opened only
when needed. Rest stays in workouts/plans. Human-coaching items remain
paused as Aman requested. Measurement entry starts with a blank weight;
additional readings are an explicit action and remain optional. Hiding
fields retains unsaved inputs. Editing fills the chosen entry, scrolls to
its form and focuses the date, with clear replacement copy and Cancel.
Cancel or success returns to a blank fresh check-in. Preserve the atomic
save RPC, ranges, conversions and method labels. Put reminder preferences
below history, with their own feedback. Calendar dates render in UTC so
stored dates do not shift on western devices.

Name the existing assistant AI Coach without adding a human-coaching link.
Keep scoped chat history and restore it before persistence, avoiding an
initial empty write. Retain failed questions for retry. Grow shared text
buttons for wrapped labels while retaining 44 px targets, visible focus,
icon sizes and reduced-motion press feedback. Shared page headings wrap
inside the profile space. These shared fixes are required for Phase 3's
long labels and will be rechecked in Phase 4.


## 2026-11-05: Restore compact set rows and circular ticks (owner correction)

Aman's screenshot feedback explicitly rejects the large Log set buttons and
focused-set frame. Restore compact ordered rows and the original circular
tick control. This supersedes the current-row highlight from Phase 1 and
PR #41; every set remains visible, independently loggable and undoable.
Secondary per-set actions open from the set number: add-on entry and Skip
set, plus rep steppers on narrow phones. Keep editable prefills, held-time
controls, per-hand information, precision, unit conversion, effort feedback,
skip/restore and the existing logging/outbox handlers. No training or storage
logic changes. Preserve the unfinished Phase 4 work separately while this
owner correction is validated and released first.


## 2026-11-05: Compact plan review and clear editing scope (UI Phase 4)

Reserve profile space in both template and AI plan headers. Show compact
expandable day summaries in the shared draft editor so template, AI and
onboarding reviews stay consistent. Keep all draft ordering, editing and
creation behavior; creating still activates the plan. Put infrequent day
and plan actions behind options, retain non-drag arrows and destructive
confirmations, and keep active status as a label rather than a disabled
button. Starting weights stay available under Plan options for established
users, with shorter target/PR guidance and explicit streak exclusion.

Group exercise editing into Sets and rest, Exercise details, Alternates,
Advanced tracking and order/replacement/removal. Explain routine versus
shared exercise scope, preserve payloads and error paths, and keep Save
outside the scrolling fields. Use native dialog focus trapping/Escape.
Day warm-up/cool-down and all existing preparation settings remain.
P4.5 already has the separate rest/swap flows from the owner's PR #30:
retain routine-saved rest, session-only extra rest and session-only swaps;
do not reintroduce the removed equipment/rest form or change those scopes.

Provide an obvious Cancel from account details. First-run colours become
an optional disclosure; fields, units and plan recommendations stay intact.
Use clearer AI Coach naming without changing its guide target. Demo
Today/History/Progress share navigation and clear sample labels. Sample
reports/coverage never write data and today's sample cannot be in the
future. Release notes support specific destinations while old Show me
links remain supported.

Contrast review covers 30 base/accent combinations and seven text/surface
pairs. Keep accents and base identities; lighten the beige accent tint
from 12% to 8% to meet text contrast, and use dark text on dark-theme
destructive buttons. Inputs retain readable placeholders and minimum
width rules; reduced motion disables CSS motion without changing timers.
P4.8 requires a real hosted recovery check. No staging inbox is configured
in repository docs or the connected project's branches, so request that
missing test context and prepare auth copy separately. Do not send test
emails or create synthetic records in production to bypass this requirement.

## 2026-11-05: Lock a set's feel after picking; calmer exercise cards (Aman's report)

Aman kept changing "How did it feel?" by accident after logging a set. The
slider set a value on the first touch and blocked scrolling
(`touch-action: none`), and every logged set kept its slider open. Because a
new feel re-adjusts the next unlogged set, a stray touch could also change
that set. Now the slider shows only for the set just logged, collapses to
"Felt Hard · Change" after a pick, and lets the page scroll: only a tap or a
sideways drag picks (`feelGesture`, `feelDisplay` in lib/feel.ts). The scale
and adjustment rules are unchanged.

Clutter: "Weight per hand" shows once beside Working sets; the two
disclosures merge into "Options and history"; the empty "+ Seat / pin" chip
is hidden for dumbbell, barbell and bodyweight exercises unless a setting
is saved (`showSettingChip`).

Also at Aman's request, ramp-up sets are always shown when an exercise has
them instead of folded behind a tap; exercises without them keep the
Warm-up button to add them.

Aman then flagged the expanded options as cluttered too (chips of different
kinds wrapping over two lines and a separate record link). Suggested and an
Options toggle now share one line; Options opens full width with history in
small text and one even row of tiles: Swap, Rest, Muscles, Add record.
Ready to increase and This workout only moved into the visible chip row.

## 2026-11-05: One meta line under the exercise name (Aman's request)

The header had a row of alternate pills that repeated today's exercise and a
row of chips. They are now one quiet line, for example "4 × 10 · Seat 3 · ⇆
or Pull-up": only the other alternates are named (one tap switches, as
before), a saved seat is tappable text, and adding a seat moved to an
Options tile. Ready to increase stays visible in that line.

Aman then found logged sets too spread out. A logged set is now one line
("1 · 28 kg × 9 · Hard ✓"); the feel is a small tag that opens the slider
when tapped, and "weight per hand" left the Working sets heading since the
meta line already says per hand.

Aman found the slider vanished too quickly after a pick. The pick is still
saved at once (offline-safe), but the slider stays open for 1.2 s
(`FEEL_SETTLE_MS`, lib/feel.ts) before closing to a tag, a new pick restarts
the pause, and a finished exercise waits the same time before moving on. No
timer is shown.

## 2026-11-05: Exercise sheet shows every section again (Aman's correction)

P4.4 put Exercise details, Alternates, Advanced tracking and Order, replace
or remove in collapsed boxes. Aman found it confusing: the boxes had no
arrow, so he did not know they opened, and options he used were hidden
(Add previous record sat at the bottom of Advanced tracking). The sheet now
shows everything in one scroll, as before P4.4, but keeps the grouping as
plain headings with a divider: Sets and rest, Exercise details, Alternates,
Tracking, then the move, swap and remove buttons. Add previous record is
back at the top. Save stays pinned below the scroll and the scope notes
(this day versus every plan) are kept, shorter.

## 2026-11-05: Muscles sheet diagram, Add record for new exercises only (Aman's requests)

The Muscles worked sheet in the logger now shows the same static front and
back diagram used in workout recaps, shaded with the exercise's main muscle
at full and the others at half (`exerciseWorkload`, lib/anatomy.ts), above
the muscle list. See in 3D stays for the full atlas.

Add record in the logger's Options now appears only when the exercise has
no record and no previous session. Aman's reasoning: it is for new users and
new exercises; once an exercise has history, records are added from the
plan's exercise sheet, which already supports it. This keeps Options short.

Add weight and Skip set were two mismatched buttons, one of which wrapped
onto two lines at 390 px. They are now two equal, one-line buttons in a row,
and the add-on field's label no longer wraps at 320 px.

## 2026-11-05: A step up takes the add-on off (Aman's rule)

Aman uses a half-step clip (3.75 kg on a 7.5 kg stack) between stack
steps. Before, when he earned an increase the main weight went up a step and
the clip stayed on, a jump of a step and a half. Now an increase takes the
add-on off and moves the main weight up a full step (`stepUp` in
lib/progression.ts): 50 kg + 3.75 becomes 57.5 kg with no add-on, and he can
put the clip back. If the add-on was a full step or more, the main weight
moves enough steps to stay heavier than before. This applies to the next
session's aim and to Easy raising the next set mid-workout; Good, Hard,
Max and repeats keep the add-on. Replaces the earlier behaviour that kept
the add-on on a step up.


## 2026-11-05: Stable home workout action and compact analysis (Aman's request)

Aman asked to improve the analysis without adding size or content, keep
Start and Resume in the same central location, and ground the floating
latest-workout link using History's surface. This specifically supersedes
the older rule that moved Resume above analysis. An active workout still
replaces Start, but both use the same HomeWorkoutCard below the weekly
summary, with the same heading, metadata, button dimensions and footer.
Keep existing start, resume, cancellation and alternate-workout operations.

Refine the existing analysis text hierarchy, remove the repeated This week
label beside its dates, and bound the Next focus preview to two lines.
Full analysis remains accessible; refresh for a stale populated review is a
secondary icon in the existing footer, rather than another row. Preserve
all polling, retries, week boundaries and analysis content. Browser checks
compare before/after heights rather than assuming the card stays compact.
The latest recap uses History's border, light primary tint and local date
tile with its existing destination, routine and date. No new metrics or
queries. This work is a focused review PR, not an automatic release or a
resumption of the paused UI backlog.

## 2026-11-05: Chart-first Progress overview (Aman's request)

Aman finds the filter-first Progress screen too complicated and approved
four overview charts: training volume, one named strength lift, dated body
weight and weekly workout consistency. This supersedes the earlier
Strength-first landing decision. Keep one 4/12-week overview period, with
search, sorting and the existing Strength/Muscles/Consistency tabs in the
detail views. Cards and explicit back navigation have URL state; native
history integration keeps already loaded overview data usable offline.
Lazy-load the existing detail controls rather than adding their charting
bundle to the overview. Personal values and chart descriptions stay masked.

Use the SQL report's existing India-time weeks for weekly bars. Mark the
current week as in progress and compare the last two completed adjacent
weeks in the overview, never treating missing volume as zero. No SQL or
training calculation changes. The overview's period includes the current
partial week; existing exercise detail period semantics are preserved.
Show a single exercise's existing estimated 1RM, never sum unrelated lifts
into a score. Prefer a repeated lift by recency, and remember an explicit
choice per account on this device. A single session has no claimed trend.

Read dated body weights through the existing owner-scoped loader, using
its availability flag to separate an empty log from a failed read. Do not
turn onboarding weight into a dated reading, carry old readings forward,
fill missing days, or label weight changes good or bad. The detail view
keeps readings and an optional check-in link. Reuse the existing measurement
save flow, with a non-writing public sample. Streaks retain their existing
device-time definition, labelled separately from India-time report weeks.

AI is not needed to draw or compare these charts. Link the existing weekly
analysis and retain AI Coach access within details. No new AI generation,
provider, schema, outbox or logger changes. Only this focused improvement
is resumed; unrelated paused work and release wording approval remain.

## 2026-11-05: Clear workout changes and owner-controlled update tours

Aman clarified that both single-exercise replacement and the remaining-day
AI dumbbell option were confusing. Use Replace in the exercise tools,
readable equipment buttons, ordinary exercise names and a review showing
what is being replaced. The named accessible acceptance action is explicit;
visible labels stay short enough for larger text. Preserve the existing
search/ranking, all equipment, AI request contracts, tracking constraints,
load/history checks, logged-set locks and session-only persistence. The
bulk preview pairs original and proposed exercises with sets/reps and
muscles. Discard a stale draft if its source exercises or targets change.
Cancelling never calls the replacement handler. Errors retain the review,
and actions remain visible in the sheet. No new model or SQL calculation.

Aman also requested guided examples instead of individual text What's new
popups, released in batches only when he asks or approves. The initial
preview covers all available user-facing changes merged 3–5 November in
India time. Group the current final behaviors into 12 stops, rather than
replaying superseded intermediate designs. Human coaching remains paused;
unreleased auth/recovery work and repository-only tracking are excluded.
The two new replacement UIs are clearly identified as still in review.

Use actual public sample pages, Previous/Next/Skip/Finish, a visible sample
label, and per-batch seen keys through the existing owner-scoped mark_seen
RPC. Starting or skipping the invitation acknowledges it, avoiding repeat
prompts; approved tours can be replayed from What's new. New accounts keep
the intro first. Never interrupt the workout logger with an update invite.
Intro tours also gain Previous and respect reduced motion when scrolling.
Keep legacy release text in an expandable archive. The published batch
list stays empty until wording and activation are approved. An individual
merge does not create an announcement.

The example replacement sheets are embedded versions of the same controls.
Sample dumbbell suggestions are local fixtures, never provider requests;
all example apply handlers only update local state. Plan/preferences
examples are read-only so there is no path to an account write or AI call.
Only validated /demo destinations can be used by a release batch. Tour
navigation uses URL state and restores focus; its measured footer reserves
space for large text and moves the sample rest bar above it. Ordinary
logging, outbox, progression and privacy controls are preserved.

## 2026-11-06: Activate the approved 3–5 November tour batch

Aman approved the wording and release of PR #54. Enable only that batch,
with a 6 November release date, retaining its 3–5 November content window
and stable seen key. Remove the review-only status notes from the two
replacement stops. Preview URLs remain available, while the invitation and
Settings replay use the published tour without the draft flag. Future
merges do not activate batches automatically; owner approval still applies.

## 2026-11-06: November update tour paused (Aman)

Aman found the 3 to 5 November update tour unlike the intro tour: a text
block and large buttons around a whole sample page, with nothing
highlighted. It is switched off (`UPDATE_TOURS` is empty) while it is
rebuilt with the intro tour's spotlight and bubble. The preview link
(`tourPreview=1`) still works for review. Accounts that already saw it keep
it marked seen.

## 2026-11-06: Update tours use the intro tour's spotlight (Aman)

Aman found the update tour unlike the intro tour. It now reuses the same
`Spotlight`: the sample page stays full screen, one element per step is
highlighted (each step has a CSS `target` on its sample page, so no page
files needed new markers) and a small bubble carries the approved title and
text with Previous, Next and Skip tour. The November batch is six steps
instead of twelve, using approved wording only. The invitation is a small
centred bubble in the same style instead of a bottom sheet. If a target is
missing, the bubble points at the page heading rather than skipping.

The bubble now measures itself and always stays on screen, and Next is
always on the right; this also fixes the intro tour on 320 px screens where
the buttons could fall below the screen.

## 2026-11-06: Rebuilt update tour turned on for everyone (Aman)

Aman approved turning the rebuilt November tour on and asked that everyone
see it again, including people who saw the first version. It has a new id,
`nov-3-5-2026-v2`, so the old seen marker does not hide it.

## 2026-11-06: Reviewed custom workouts connected to the current plan

Aman requested a Custom workout today action beside Start on Today, and a
broader Customize workout action in training instead of a dumbbell-only
command. Both use choose changes, editable review, then explicit use/save.
Keep the source plan and day visible. Offer usual equipment, dumbbells,
bodyweight or bands, a focus and approximate duration, plus optional text.
The Edge Function authenticates and reads the owner's real plan through
RLS. It never writes a plan or workout. Reject incomplete or mismatched
structured output rather than truncating it. Reuse the paid-first model,
backup race, redaction and shared daily quota; budget output for all days.

The review supports adding, replacing, removing, reordering, sets, reps or
seconds and rest. Existing exercise tracking, muscle mapping, machine
settings, per-hand conventions and history stay canonical in the library.
Do not silently edit global metadata from an AI draft. Manually adding a
new exercise still supports tracking and muscle entry. Logged or skipped
exercises and extras are kept during today-only adaptation. Input remains
untouched when opening or dismissing the sheet, and kept rows retain
unlogged input and manually added sets across an accepted refresh.

Aman clarified that future saves must also support replacing existing
plan days. Use distinct destinations: add a day, replace the selected day
(or update the existing days for a whole-plan draft), and save an inactive
new plan. Show the affected day names and confirm replacements. Detect
source edits made since generation and fail without partial changes. Keep
existing day IDs, order, weekly targets and active-plan selection. Save
accepted requests atomically with a retry ID and exact payload comparison.
Never treat retrying a failed response as creating another plan or day.

A today-only Home session has no routine_id, so it counts for training but
does not advance the regular rotation. Persist its reviewed prescription
separately so even unlogged exercises survive refresh/resume. Applying
changes in an existing workout keeps its original rotation behavior. Before
replacing future days, snapshot the current prescription, preparation and
alternates for open workouts. Preserve already recorded custom prescriptions.
For older finished sessions, retain the displayed name only and mark the
prescription unknown rather than inventing historical targets. Keep set rows append-only
and metrics SQL-derived. RLS stays owner-only, all new functions use invoker
rights, and no service key is added to the client. Rest and known exercise
replacement use the existing offline outbox. A queued rest edit for a
retired plan slot targets its preserved workout, not the new future day.

Confirmation sheets use the existing confirmation service inside a native
modal, allowing them to appear above the customization sheet with focus
and Escape behavior. The example at /demo/custom-workout uses local samples,
hides provider muscle suggestions and starts only a demo logger. It has no
AI requests or account writes. No new release tour is activated; batches
still need owner selection and wording approval. The schema needs the
repository's exact-SQL approval before merge and the two changed Edge
Functions must be deployed separately before the new UI is released.

## 2026-11-06: Faster app start and tour, no dates in tour copy (Aman)

Aman saw a black screen and a slow load when opening the home screen app,
found the update tour slow, and asked why users see "3 to 5 November".

- The tabbed screens' layout waited for profile and guide data before
  drawing anything, so the existing loading skeletons could not show. The
  layout now paints the shell (skeleton, profile circle, tab bar) at once
  and streams the data in (Suspense in `app/(app)/layout.tsx`).
- Server functions run in Tokyo (`vercel.json` regions `hnd1`), next to the
  Supabase database (ap-northeast-1). Before, no region was set, so Vercel's
  default (Washington DC) put an ocean between every page and its data.
- Sample pages have a loading skeleton, so each tour step and demo tap
  responds at once. The spotlight waits up to 8 s for a slow page before
  pointing at the heading instead.
- The tour title is "What's new in Repd" and the invitation no longer
  mentions dates. The id is unchanged, so nobody is shown it twice.

## 2026-11-06: Back goes one step back (Aman)

Aman went Progress, an exercise, then one of its workouts, and Back took
him to History instead of the exercise. Detail screens had fixed back
links. They now use `BackLink` (components/back-link.tsx): when you got
there from another screen in the app it says "Back" and goes one step back;
when the screen was opened directly (a fresh app open or a shared link) it
keeps its old label and goes to the parent page. `NavDepthTracker` in the
root layout counts in-app screens per tab in sessionStorage (rules in
lib/nav-depth.ts). Covers workout recap, exercise progress, plan, weekly
analysis, What's new, starting weights, FAQ and the legal pages. Sheets,
the plan wizard steps and Progress's own "Progress overview" are unchanged.

## 2026-11-06: Import workout history from Strong and Hevy (Aman)

Aman asked for users (new and existing) to bring their history from other
apps, starting with Strong and Hevy, and agreed imports count towards
History, records and volume but not streaks or weekly goals.

- Settings, then Import workouts. CSV from Strong or Hevy, or the Repd
  template for anything else. The file is read on the device and never
  stored; only the reviewed sets are saved.
- Review before saving: weight unit (Strong does not say), days that
  already have a workout in Repd (skipped by default), workouts left
  running (saved as 1 hour), assisted exercises (weight is help, not load),
  rows left out (cardio by distance, unreadable values), and every exercise
  matched to the user's own (exact, "check" for close names, new or left
  out). Matching handles "Bicep Curl (Dumbbell)" vs "Dumbbell Biceps Curl".
- Imported workouts reuse the `sheet_import` source, which History already
  labels and the rotation and AI reviews already skip. Weekly volume now
  includes them; the streak and week markers on Today and Progress now
  count only workouts done in Repd. This also applies to the original Sheet
  import.
- Each upload is a row in `imports`; `undo_import` cancels its workouts
  (sets are never touched). `import_workouts` takes up to 200 workouts per
  call and checks every exercise belongs to the caller.
- Plans and PRs from files, Excel and AI-assisted mapping are the next
  steps (Aman approved the order).

## 2026-11-08: Log a workout (quick log) (Aman)

Aman wanted to log something done outside a planned workout (push-ups at
home, pull-ups in the evening) with how it felt, and have the analysis take
the whole day into account.

- Today ("Did something else? Log a workout") and History open `/log`:
  exercises with sets, reps or seconds, optional weight, how it felt, when
  (just now or earlier) and how long, plus an optional name (Aman: yes).
- Saved by `log_quick_workout` as a finished `app` workout with `title` and
  `quick_log`. The id comes from the device, so a retried save never logs
  twice. It is added open and then finished, so the existing review webhook
  runs.
- Counts for the streak, records, volume and muscle map. Counts towards the
  weekly goal only with 6 or more working sets (Aman: yes), in
  `training_weekly_report`. It has no plan day, so the rotation ignores it.
- `analyze-workout` now lists the day's other sessions (India time) and asks
  the model to review the day as a whole. Needs a manual Edge deploy.
- History names show the quick log's title; reads fall back when the column
  is not there yet (`lib/history-cols.ts`).

## 2026-11-08: Rename and delete a finished workout (Aman)

Aman asked to delete a whole workout and edit its name. On a workout's page
in History, a pencil renames it (`workouts.title`, written directly under
row-level security; empty goes back to the custom or plan day name) and a
bin deletes it after a confirm. `delete_workout` soft-deletes the sets and
marks the workout cancelled, like discarding an open workout, so it leaves
History, records, volume, prefill and streaks without erasing anything.
Starting weights can be deleted but not renamed. The weekly AI review is
not rewritten after a delete; it updates with the next finished workout.

While checking, undo_import was found to leave the sets of undone imports
live, so they still counted for records and prefill. It now soft-deletes
them too. No import had been undone yet.

## 2026-11-08: Webhook secret moved to Supabase Vault (Aman)

The analyze-workout webhook was protected by a short, guessable shared
secret written into the dashboard trigger, so anyone who learned it could
make the AI reviews run and cost money. A migration now generates a random
secret inside the database and keeps it in Vault. The `analyze_workout`
trigger is recreated in code (`notify_analyze_workout`, pg_net) and sends
the secret from Vault; the function reads it back with
`analyze_webhook_secret()` (service role only, cached for 5 minutes) and no
longer accepts the old value. Nobody types or sees the secret, and it no
longer appears in the trigger definition. Local test databases have no
Vault or pg_net, so the migration skips that part there.


## 2026-11-11: Evidence-led workout, weekly and four-week analysis (Aman)

Aman reported that daily and weekly reviews were too basic, wanted a broader
view that gives useful confidence, and asked to move Next focus and analysis
controls off Today. The old prompts required at most 75 words and the weekly
request contained only that week's raw sets. It could not support a genuine
previous-week or longer-term interpretation.

Keep a brief takeaway on Today and put recommendations, supporting evidence,
refresh and retry on the dedicated analysis page. Missing Home analysis still
links there without adding another row. Keep polling, last-week fallback,
Start/Resume placement and the published six-step tour unchanged. Daily recap
evidence is expandable so it does not bury the body map or set corrections.

Use four Monday-Sunday India-time weeks including the selected week for the
bigger picture, with the preceding four as context, rather than an unlimited
all-time score. A calendar-month preference was offered; no answer was
received before implementation, so the proposed four-week default is used.
It is explicitly labelled and current periods remain incomplete. This does
not change the existing week definition, SQL metrics or goal snapshots.

Supply existing owner-filtered SQL volume, lift estimates and mapped muscle
credits, saved weekly targets, finished app-session dates and dated weights.
Imports retain their existing contribution to volume/records, not goals or
streaks; small quick logs count as training but need six working sets to
qualify for a goal. Keep the existing broader daily kg-moved estimate separate
from Progress volume. Unknown targets/failed reads are unavailable, not zero.
Treat unmapped muscles and purposeful training choices cautiously.

Generate the weekly and four-week sections together, after the session review
is saved, using the same paid-first/fallback models and existing insights
JSON details. No migration, extra scheduled call, new provider or metric
formula. Structured evidence/watch/next-focus fields are bounded and checked;
legacy stored reviews remain readable. Evidence labels describe available
repeated observations, not a probability of gains or a health assessment.
Parallel optional context reads and a shared background time budget reduce
avoidable waits; a weekly failure cannot invalidate the saved session review.

For backdated workouts, select only earlier exercise sessions and dated body
weight on/before the training day. Do not call a heavier observed base load an
all-time PR. A current routine is only a reference for historical work;
confirmed custom prescriptions can support actual target comparisons. Preserve
rename priority, same-day quick-log context and Vault webhook authentication.
The analyze-workout function requires separate deployment before the app.
No new tour batch or release copy is activated by this change.


## 2026-11-12: Home leads with the broader training overview (Aman)

Aman asked to replace the weekly interpretation on Home with an expansive
view of training direction, while keeping the card compact. Use the existing
four-week report in details.longerTerm: its title and short takeaway, not
the weekly title/summary under a new heading. Label it Your training overview
and link View training analysis directly to that report's section.

Prefer the newest valid current four-week snapshot, then the previous window
with its ending date. A legacy weekly-only insight is not a substitute:
show an honest refresh prompt and link to the existing detailed controls.
Keep the existing polling, read-only Home behavior, model requests, SQL
metrics, India-time windows, weekly goal/streak footer and Start/Resume slot.
No new generation call, schema or Edge deployment is needed. Weekly detail,
recommendations, charts and the body map remain available.

A stable data-guide target replaces the old weekly aria-label selector for
the existing published tour. Its wording, ID, date and seen/replay behavior
remain unchanged; this is not a new announcement batch. Browser evidence
checks identical or smaller card bounds at 320/390/430, matching report
navigation, sparse/legacy/error/offline states and retained Start/Resume
position. Header text wraps for larger text instead of being truncated.

## 2026-11-12: Assisted bodyweight is machine help, separate from lifted load

Aman requested assisted dips/pull-ups in planned days and exercises added during
training, including assisted and unassisted sets in the same exercise. Keep the
existing all-set rows and circular logging ticks. Each set records nonnegative
`assistance_kg`; zero explicitly means bodyweight, while null means standard
tracking. Show Assistance and a visible Use bodyweight action. Do not infer or
rewrite old weights from exercise names. The broader add-on/skip UI redesign is
still deferred.

Exercise `load_mode` and `default_assistance_kg` configure future rows. Adding a
tracking variant from the picker keeps an existing library entry intact. Editing
shared exercise defaults is explicit; temporary targets and increments stay in
the existing per-workout cookie. A mode change is rejected while that exercise
has live sets in an open workout. Finished history retains its per-set marker.

Match prior assisted sets by set number. Reaching target reps at reported effort
of 8 or below can reduce help by the machine step; hard or unknown effort repeats
help. At zero, progress by reps. In-session Easy only adjusts an untouched next
row with the same assistance; never flatten mixed assistance/bodyweight rows or
overwrite manual input. Warm-ups never use lifted-load percentages backwards.

Assisted sets have null base weight and no add-on, so existing SQL views exclude
them from lifted volume, Epley estimates and weight PRs while retaining muscle
coverage and completed-set counts. A new invoker view reports least assistance,
reps at that assistance, total reps and bodyweight sets. Interpret this alongside
all session rows, without claiming equivalent machines or effective bodyweight
loads. Existing standard-weight records remain reachable after a mode change.

Keep append-only correction and the idempotent outbox. Restore pending assisted
ops from IndexedDB without re-inserting; retain unlogged assisted input in
validated session storage. Do not convert an unchanged rounded pound display
back to slightly different kg. Quick logging and AI summaries carry the marker.
Existing library exercises can be reused in AI custom workouts; creating a new
assisted exercise remains in the day editor or workout Add exercise flow, since
the AI draft-create protocol does not configure new assistance defaults.

Reads work before the migration using owner-scoped row selections and a missing-
view fallback. Deployment needs exact final SQL approval, then separate deployment
of analyze-workout and ask-coach. No new guided tour or announcement is activated.


## 2026-11-12: Add missed sets to saved workouts

Aman approved adding a forgotten set after finishing a workout. History offers
Add missed set beneath each exercise that already has live logged sets. The
sheet prefills from its last working set, using the saved set's tracking marker
rather than the exercise's mutable future load mode. The user checks actual
values, chooses working or warm-up, and saves. Starting-weight records and
adding an entirely unlogged exercise are outside this change.

The authenticated invoker RPC locks the owner workout, fills the first missing
set number and inserts a fresh client UUID. Retrying the same payload and UUID
returns the saved row. A changed payload cannot overwrite it. Its training date
is the original finish time, never today's edit time. No plan, finish timestamp,
rotation, streak or outbox behavior changes. Historical edits need a connection,
as existing corrections do; the running workout logger still works offline.

A finished-workout set-change timestamp distinguishes edits from training time.
A saved recap records the revision loaded before model generation, so an edit
during generation remains visibly stale. Additions, soft deletions and existing
append-only corrections all invalidate the saved recap. Legacy workouts get no
invented edit time. A visible Refresh analysis action requests the existing
session-then-week pipeline; atomic owner-scoped claims share repeated requests
for the same revision for 150 seconds. No automatic AI generation on editing,
new model, volume formula or week boundary. Refresh updates the edited session's
own week; it does not promise a cascade through every later saved report.

The app reads the previous schema without revision metadata and reports a
friendly install message if the new RPC has not landed. The migration needs
exact SQL approval before merge, and analyze-workout needs separate deployment.
No new update-tour batch or unapproved release wording is activated.


## 2026-11-12: Each set picks Assisted, Bodyweight or Weighted (Aman)

Aman asked for assisted machine work to be fluid: for dips, log 2 assisted
sets with their own assistance, then sets at bodyweight or with weight added,
all in one exercise. Assisted and bodyweight could already mix, but a weighted
set (belt or vest) was blocked in the logger and by the database trigger.

Every unlogged set of a rep-based bodyweight movement (assisted tracking, or
equipment Bodyweight, not per hand) shows a three-way choice: Assisted,
Bodyweight, Weighted. Storage keeps existing meanings, so no metric changes:
assisted is assistance_kg above 0; bodyweight is 0 help on assisted-tracking
exercises and no help otherwise; weighted is no help, no base weight and an
add-on. The picked mode is remembered on the row so Weighted stays chosen
before a number is typed. Switching prefills from the set, then the last value
used in that exercise, then the exercise default. Logged weighted sets read
"Bodyweight + 10 kg x 6". Weighted sets on assisted exercises are prefilled
next time by set number, like assisted ones.

The trigger that stops older clients logging assistance as lifted load now
allows a set with no base weight and a positive add-on. Older clients send a
base weight, so they stay blocked. Lifted volume, estimated 1RM and records
are unchanged: views still need a base weight.

Add missed set offers the same choice, using the exercise's load mode. Fixing
an existing set (correct_set) still keeps its original kind; that is a
separate change if wanted.

## 2026-11-12: Add record stays in the workout (Aman)

Add record in the logger, and Add previous record in the workout's exercise
sheet, went to the starting-weights page. Aman: it should be added there and
then. Both now open a short sheet (weight, reps) that saves the same baseline
set through shared code in lib/starting-weights.ts. Untouched working sets of
that exercise take the record as their starting values, and the workout keeps
its state. The plan editor still links to the full page, which also lists
every exercise in a plan. Saving needs a connection; the logger itself still
works offline.

## 2026-11-12: Settings as grouped lists (Aman)

Aman asked for a better Settings page. Same destinations, grouped into cards
of rows with an icon, a short hint and a chevron: account card, Training,
Appearance, Help (including feedback and the tour), App and Privacy and terms,
then Sign out. Measurement system, feedback and Replay the tour gained a row
style; their other uses are unchanged. FAQ paths were updated to the new
group names.

## 2026-11-12: One line per set; add-on and Skip in a set menu (Aman)

Aman's screenshots showed two problems. A set with an add-on opened its options
panel on load, so every set grew a full-width Add-on field and Skip set button
(three sets filled the screen). Without an add-on, Add weight and Skip set were
behind an unlabeled chevron beside the set number.

Every unlogged set is now one line. An add-on shows inside the weight box
("100 +3.75 kg"). When unlogged sets carry an add-on, one line under Working
sets says "Add-on 3.75 kg on each set" with Edit. The set number has a visible
dots marker and opens a short sheet: add-on weight for this set or all unlogged
sets, and Skip set. Exercise Options gained Skip remaining sets.

The dots sit under the set number rather than as a separate button beside the
tick, as first proposed: a separate 44 px button left the weight box too narrow
to show "100 +3.75" at 390 and 320 px. Assisted, Bodyweight and Weighted stay
visible above the row, since that choice is made on most sets.

## 2026-11-14: Add exercise finds exercises already in the workout (Aman)

Aman typed "Lat pull" in a workout's Add exercise and only got "New exercise:
Lat pull". Lat Pulldown was a slot on that day with Pullups as its alternate,
and the picker hid every exercise in the workout and every alternate. That
invited a duplicate exercise with a new name and lost history.

In the workout, the picker no longer hides alternates that are not on screen,
so either side of a slot can be added as an extra. An exercise already on
screen stays listed, last, as "Already in this workout" with Go to it, which
closes the picker and opens that exercise, rather than adding a second card
for the same exercise. Switching a slot to an alternate that was already added
separately is refused with a plain message. Search now matches every typed
word in any order ("pulldown lat"). Other pickers keep their exclusions.

## 2026-11-14: Set type from the set number, not a switch on every set (Aman)

Aman found the Assisted, Bodyweight, Weighted switch above every set heavy,
and pointed to how other lifting apps do it: tap the set number to choose the
set type from a short list. The switch is gone. Each row shows its type in
place ("Help 30 kg", "+ 10 kg" or "Bodyweight"), the set number opens a sheet
with Set type (Assisted, Bodyweight, Weighted, with one-line hints) and Skip
set, and a single hint under Working sets says how to change it. Storage,
validation and progression are unchanged.

## 2026-11-14: Calmer exercise card (Aman)

Aman found the open exercise card cluttered. Changes: finished ramp-up sets
fold into one line ("Ramp-up · 2 sets done", tap to show); the "Sets are
logged on ..." note after tapping an alternate disappears after 5 seconds;
the filler "Edit the prefilled target below" and the assisted explainer line
are gone (the set type sheet explains help); the set type hint shows only
before the first working set; logged bodyweight sets read "Bodyweight × 4"
instead of "4 reps".

## 2026-11-14: A staging test site before anything goes live (Aman)

Aman wants to see changes before they reach users. The `staging` branch
deploys to a fixed address, https://my-fitness-tracker-staging.vercel.app,
through the same CI checks. Aman chose the live database for it (a separate
test database would need a third Supabase project on the free plan): he can
try changes on his own workouts. The cost is that staging cannot run code
that needs a migration not yet live, so a `staging-guard` CI job refuses
such a push; approved migrations go live first, then reach staging. Work now
goes to staging first, and a PR from staging to the default branch goes live
only when Aman says so.

## 2026-11-14: UX rotation 1, first impressions (staging)

Walked the app as a beginner, a regular lifter and a returning user.
- Sign in said only "Sign in with your email and password"; a newcomer was
  not told what Repd does, and Create account was a small link. Now one line
  says what it does and Create account is a full-width button.
- Today opened with the AI overview paragraph, pushing the workout to start
  below it. Today's workout now sits under the greeting; the overview and
  week follow. This reverses the earlier order for the "main action first"
  rule; Aman reviews it on staging.
- Removed "Week: India time · Streak: device time" from Today and the time
  zone sentence under Progress charts: true, but noise for a lifter (the
  FAQ still explains it).
- History no longer prints "No recap" on rows without one.
Kept "kg × reps" for volume: an earlier deliberate choice, revisit with Aman.

## 2026-11-14: UX rotation 2, during the workout (staging)

Walked a workout as a beginner and as someone in a hurry.
- After ticking a set, people tap the word "Hard" under the feel slider;
  only the track reacted. The four words are now buttons too (44 px wide,
  labelled "Felt Hard" for screen readers).
- Finishing early read "1 completed working sets · 0 skipped · 15
  unlogged". It now says "1 working set done" and, when sets are not
  ticked, plainly that they will not be saved and to go back if they were
  done. Skipped shows only when there are any.

## 2026-11-14: UX rotation 3, progress (staging)

Walked Progress as a numbers-focused lifter.
- The Strength view opened with "Lift featured on your overview", a
  setting, above the trends people came for. It now sits at the end, as
  "Lift shown on the Progress overview".
- Removed the remaining time zone sentence from the Strength tab.
- Demo strength samples used loads that read as bugs (a 75 kg curl, a
  67 kg lateral raise). They now use plausible loads per lift.

## 2026-11-14: UX rotation 4, plain kg, useful card line, plain errors (staging)

- Volume reads "4,200 kg", not "kg × reps" (Aman agreed to the change).
  Explanations still say it is load times reps.
- The open exercise card's Options row was often empty beside "Options".
  It now shows the suggestion, or last time's sets, or "First time: enter
  what you lift"; last time is not repeated inside Options.
- Edge case: several screens showed raw database or sign-in errors ("new
  row violates row-level security policy", "Invalid login credentials").
  `lib/friendly-error.ts` maps network, session, sign-in, rate-limit and
  permission errors to plain words, keeps Repd's own human messages, and
  hides anything technical behind a short fallback for that screen.

## 2026-11-14: UX rotation 5, first ten minutes and naming (staging)

Walked sign-up to first workout as a newcomer, plus empty screens.
- Welcome step 1 asks lifting experience right after the name, before
  gender, units, weight and height: it shapes the plan most.
- Welcome step 3 had three outlined buttons under Create this plan. The
  alternatives are now quiet ("Not quite right? Pick another plan /
  Describe the plan you want").
- Empty History now explains what will appear and offers Start a workout
  and Bring history from Strong or Hevy.
- Today without a plan shows a resumable workout first and offers
  "Already trained today? Log it".
- The tab called "Routines" opened a screen about "your plan", while Today
  said "View full plan" and "Choose another workout". The tab and screen are
  now "Plan" / "Your plan" (URL unchanged). The intro tour's step title
  changed from "Routines" to "Plan" to match; its body text is unchanged.

## 2026-11-14: UX rotation 6, workout wording (staging)

The logger used "Warm-up" for three things: the preparation checklist,
the button that adds a lighter set, and the link that skips lighter sets.
The checklist stays "Warm-up"; lighter sets are "Ramp-up sets" everywhere:
the button is "Ramp-up set" and the link "Skip ramp-up sets". A first-time
exercise now says "First time: log what you do and it becomes your
starting point", which also fits bodyweight moves like pull-ups.

## 2026-11-14: UX rotation 7, quick log (staging)

As someone logging push-ups done at home: the note under Save said "With
6 or more sets it also counts towards your weekly goal. The AI review
looks at everything you did that day." It now says how many more sets
are needed ("2 more sets and it counts towards your weekly goal too"),
and drops the AI sentence, which did not help the decision to save.
The 6-set rule itself (Aman) is unchanged.

## 2026-11-14: Designer pass, fewer choices at once (staging)

Looking for friction, clutter and overload, without removing anything.
- Today's workout card stacked four choices under Start (Custom workout
  today, Did something else? Log a workout, Choose another workout). The
  first two now sit side by side as small buttons, "Customize today" and
  "Quick log", so Start stands alone and every option stays.
- The plan listed every exercise of every day with four lines each (demo
  Today was 3,184 px tall). Days now fold: the first is open, the others
  show name, count and a one-line preview of their exercises; all details
  are one tap away. Demo Today is now about 2,060 px.

## 2026-11-15: UI pass, consistent controls (staging)

Audit of the visual system (Aman asked for a UI expert's pass).
- Back controls used a chevron, an arrow or plain text depending on the
  screen. One style now (`BACK_CLASS` in back-link.tsx): chevron, muted
  text, 44 px.
- 27 dropdowns used about ten different styles, each browser's own arrow,
  and three greys. A base style in globals.css gives every select the same
  chevron, padding and minimum height; selects use the card colour.
- iPhones zoomed into fields under 16 px when tapped (several selects were
  14 px). Fields stay at least 16 px on iOS.
- Full-width main actions in sheets and forms were a mix of 44 and 48 px.
  They now all use the large size (48 px, 16 px text).
- Disabled buttons at 40% opacity were hard to read; now 50%.
- FAQ topic chips were 36 px tall; now 44 px.
- Segmented controls mixed pill and rounded-rectangle shapes and three
  greys. All use a rounded-rectangle track in `bg-muted` with
  rounded-lg segments.
- kg and reps labels inside set rows grow from 10 px to 11 px.

## 15 Nov: AI reports in everyday words (Aman)

Aman found the four-week report hard to read ("e1RM", "set credits", long
paragraphs). The prompts now ask for plain words, shorter highlights (30
words) and a 40-word takeaway, and `plainWords` in `lib/analysis-review.ts`
swaps leftover jargon (e1RM, RPE, set credits, e.g.) in new and already
saved reports. The one thing to do next is shown without opening anything
("Next time"); the reasons sit under "Why we think this", with a one-line
explanation of "estimated max" when it appears. The prompt change lives in
the analyze-workout Edge Function, which CI does not deploy; deployed as
version 25 on 15 Nov with Aman's yes (shared by staging and production).

## 16 Nov: Warm-up sets again (Aman)

Aman asked to rename "Ramp-up set" back to "Warm-up set". The logger
button is "Warm-up set", the link "Skip warm-up sets", the folded line
"Warm-up · 2 sets done", and the FAQ and demo match. This undoes the
naming part of the 14 Nov rotation 6 entry; code names are unchanged.


## 2026-11-16: Shorter Home custom-workout label (Aman)

Aman asked to shorten Customize today to Customise because the button looked
too large. The real Home action and its public sample now use Customise, and
the FAQ points to the same label. Existing sizing, 44 px minimum targets and
custom-workout setup/review/save behavior stay unchanged. Staging first.

## 17 Nov: Training days calendar on History (Aman)

Aman asked for a week heatmap of gym days at the top of History. The
12-week grid from Progress is now a shared `ActivityCalendar`
(components/activity-calendar.tsx) and sits in a "Training days" card
above the list, with training days in 12 weeks and workouts this week.
Today has a ring, rest days are grey, coming days are outlined. It draws
after mount so the device timezone decides the day. Month labels skip the
first column when the next week starts a month, so they never overlap.

## 17 Nov: Last time and PR at a glance in the workout (Aman)

Aman found the exercise card slow to read: last time and the PR sat behind
Options, and "Suggested" repeated what the set rows already show. Now:
- Under the name, always visible: "Last time 90 kg x 8, 8, 8" and the PR
  with a trophy, plus body weight and last note when relevant.
- No "Suggested" line; the aim lives in the prefilled rows, and "Ready to
  increase" stays beside the target.
- Replace, Rest, Seat, Muscles, Add record and Skip remaining sets moved
  behind one ⋯ button in the card header (one tap, same row of tiles).
- Collapsed cards show "Last ..." instead of "Aim ...".

## 17 Nov: Rep-only aims use the top weight's reps (Aman)

Aman's Walking Lunge (equipment Other, so no weight step) aimed
12.5 kg x 21 after 10 kg x 20 and 12.5 kg x 15: the rep branch took the
best reps from any set and paired them with the heaviest weight. It now
takes reps only from the sets at the top weight (12.5 kg x 16), like the
weighted branch already did. Exercises saved as Other or Bodyweight still
progress by reps only; dumbbell, barbell, machine and cable add weight.

## 17 Nov: Reps after a weight step follow effort, not volume (Aman)

After an easy set at target, the next set went up a step with reps that
kept load x reps equal (33.75 kg x 15 to 37.5 kg x 14), which overshoots
on big stack jumps. `repsForHeavier` now uses the Epley estimate the
strength charts use: the set plus its reps in reserve (Easy 4, Good 2.5,
from RPE) gives an estimated max, and the new reps are those that leave
about 2.5 in reserve at the new weight. Capped at the target and the reps
done, floored at two-thirds of the target. Same rule for the next-session
aim, using the weakest top set and the hardest feel. Aman asked for this
to go straight to live (PR into the default branch, no staging pass).


## 2026-11-18: Optional plan days (Aman)

Aman asked for extras such as bodyweight or cardio that remain part of a plan,
can be started manually, and never move the regular day sequence. Add a day
now offers an Optional day checkbox. Existing days use the same setting under
Day options. Optional badges distinguish them in the editor and plan view;
Today offers a compact Optional workouts section below its primary content.
All-optional plans offer manual choices without inventing an automatic next day.
Start/Resume, Customise and Quick log remain accessible. Empty extras link to
exercise editing before they can start.

routines.is_optional defaults false. workouts.counts_for_rotation defaults true
for existing rows and is captured by an invoker trigger at each new start.
The snapshot is immutable, so changing a day later does not turn an old optional
session into a rotation anchor. No historical dates or workout rows are rewritten.
Normal manual out-of-order days still re-anchor the rotation as before. The
regular anchor is queried separately from the recent History window, preventing
many extra sessions from hiding the last regular workout.

Optional sessions retain ordinary logging, History, metrics and training-day
qualification. No change to weekly goal values, snapshots, muscle coverage
calculation, progression, kg storage, warm-up exclusions or offline outbox.
Plan creation and AI customization keep their existing semantics; new generated
days start regular and can be marked optional in the plan editor. No Edge
Function or update-tour activation is part of this feature.

Reads fall back on previous schemas; failed optional writes show an install
message and never silently add a regular day. Optional toggles show the pending
choice, roll back on failure and report a real save state. Failed additions keep
their entered name and optional choice. The rejected-promise path in the shared
plan save wrapper now also releases its busy state.

Staging shares the live database. The exact final migration needs owner approval
and a schema and compatibility production PR first, followed by the UI PR to staging. No
production workout, measurement or invitation is used for testing.

The compatibility rotation readers are staged before the schema release and
ship with the approved migration. This protects the older production UI when
the later staging UI writes optional days to the shared database. The optional
creation controls still wait for staging review.

## 2026-11-18: Compact Plan days and labelled day settings (Aman)

Aman reported that the optional-day controls and Plan overview looked cluttered.
Plan now opens with every day collapsed in a bordered card. Regular days and
optional workouts have separate headings. Exercise counts remain visible, and
optional Start stays reachable without expanding details. Targets, machine
settings, per-hand labels, PR links and last-session results remain expandable.
Long plan names wrap instead of truncating, with personal content masked.

The editor replaces its expanded Day options block and bare action icons with
a compact Day settings row. A native modal sheet explains rotation versus
optional days and labels Move earlier, Move later and Remove day. Reordering
uses neighbours within the same displayed group. It keeps the existing stored
sort-order swaps and does not alter the rotation algorithm. Optional choices
save immediately, show real pending/saved/error states and roll back on failure.
The sheet stays mounted while a day changes groups or order; its dialog is
portalled so DOM moves cannot remove it from the browser's modal top layer.
Escape, backdrop and Close wait for an active save. Removal still requires the
existing confirmation after the settings sheet closes.

No schema, AI, metrics, workout logging/outbox or update-tour changes. Synthetic
local browser checks cover 320, 390 and 430 px, dark theme, larger text, keyboard
focus, actual saves, retry/rollback, reorder and removal cancellation. Staging
first; production release remains a separate owner-requested step.

## 2026-11-19: Optional workouts in Today's existing chooser (Aman)

Aman asked to show optional workouts below regular alternatives in Choose
another workout, rather than a separate Home section. WorkoutChoices shares
one list for both kinds of day, ordered using planDayGroups with regular days
first. Optional badges identify the extras. No additional section heading,
accordion or explanation is added. The sample Home uses the same component.

If only optional days exist, Choose a workout is open by default. Empty days
still show an edit link and disabled Start. Resume keeps its existing priority
and does not expose starts for competing workouts. Plan-page grouping is
unchanged. No rotation, goal, metric, schema, AI, outbox or tour changes.

## 2026-11-20: Two-exercise supersets (Aman)

Aman requested pairing exercises in plans and while training. Each pair has
independent working rows and a shared Rest after pair duration. Paired cards
stay adjacent and open together, with A1/A2 (then B1/B2) labels and a Next cue.
All rows stay inspectable, editable and manually loggable out of order. Warm-up
sets keep their existing rest; working rest starts after both corresponding
rows are logged or skipped. Unequal tails rest after the remaining exercise.
Weights, reps, timed holds, assistance, progression, SQL metrics and undo remain
independent. Pairing does not mark a set done.

Plan editing saves future pairings. During a workout the default is today only;
Also save to this plan day appears only when both slots belong to that day.
One invoker RPC updates today and the requested future plan atomically. Its
parent-row locks preserve unrelated pairs, reject overlaps and require owner
access. Template plans become custom. Existing finished workouts are read-only;
an exact replay is a no-op. New planned starts capture the plan metadata. Legacy
workouts stay unknown/unpaired, with no history or set backfill. Removing a plan
slot unpairs only the plan; captured workouts keep their snapshot.

The logger queues pairing changes before subsequent sets using the existing
outbox and replays pending changes over server metadata after refresh. Save
success waits for the local write. Temporary exercises keep their existing
cookie/until-first-set behavior; pairing does not invent a new prescription.
Removing/replacing/converting an extra clears its old pairing, preventing stale
links. Missing metadata on older schemas disables pairing without blocking
ordinary logging. No AI or update-tour batch changes. The exact SQL requires
owner approval before a schema-only release, followed by UI staging review.

## 22 Nov: Last time and PR as two tiles (Aman)

The single "Last time ... PR ..." line wrapped into a cluttered block when
a session used two weights. It is now two side-by-side tiles under the
exercise name: "Last time" with only the sets at the top weight
(`topSets`, so 22.5 + 3.75 kg x 20 then 30 kg x 14, 15 reads
"30 kg x 14, 15") and "PR" with a trophy. Full detail stays in History.
Aman did not want it behind the ⋯ button, so it stays visible.

## 22 Nov: Weekly analysis page shows everything (Aman)

Aman asked for no folded sections on the weekly analysis page. "Why we
think this" for the week and for the bigger picture, and the muscle map's
"How this is worked out" note, are now shown in full. The workout recap
card keeps its fold, since it sits inside the history detail.

## 2026-11-25: Approved superset schema before UI staging (Aman)

Aman approved the exact SQL shown for draft #85. Release that unchanged
migration and its RLS tests from the current production branch first. Its
SHA256 is 421b738362b4f3106c7fb0dfddfa5bf618bbd5c57991a4de7aa4bf0d2bb13e8f.
The superset UI stays separate until the shared live database has the schema.
The newer Last time/PR tiles and expanded weekly analysis remain intact.
No feature tour or AI deployment is included. UI production release remains
separate from staging review.
## 1 Dec: Fewer hint lines on the workout screen (Aman)

Aman asked to remove four lines from the logger: "Tap a set number to
make it assisted, bodyweight or weighted", "Lifting your body weight ...
plus any add-on", the "Ready to increase" tag, and the warm-up footer
"Then warm-up sets on ...". The screen reads cleaner without them. The
prompt to log body weight (when none is logged) and the assisted warm-up
note stay. Aman asked for this to go straight to live, skipping staging.

## 2026-12-01: Dark by default, no beige, and a calmer workout screen (Aman's choices)

Aman shared dark, monochrome workout app references and asked for a
simpler logging screen. He chose dark as the default with light kept as
an option, and asked to drop beige to cut down on theme choices. This
supersedes the light default from 3 Nov.

- `DEFAULT_THEME` is dark again; the manifest colours follow. People who
  picked light or dark keep it. A saved beige choice reads as light, its
  closest match, with the same accent, so nobody is switched to dark.
- Workout screen, all approved by Aman (items 1 to 8 of the proposal):
  logged sets are quiet text with no boxes; one stats strip per exercise
  (sets done with a segment bar, last time, PR); warm-up sets fold into one
  line with a tick that logs the next one (tap the line to see and edit
  them all); the preparation checklist starts collapsed; closed exercises
  show a faded order number, "x of y sets", and a struck-through name when
  done, and the header says how many exercises are done with a segment
  bar; the rest timer is a slim floating bar that can now pause; Warm-up
  set and Note moved into the exercise's ⋯ menu, leaving Add set; the main
  buttons are neutral (white on dark, black on light) and the accent is
  kept for PRs, ticks and the timer.
- There is one Finish button, at the bottom after the cool-down. It was
  kept there rather than in the header so the page never ends on Cancel
  workout.
- Every set stays visible and loggable on its own, as the 5 Nov owner
  correction requires. Logging, prefill, the outbox, progression and
  metrics are unchanged. Pausing rest is screen state only; a paused rest
  survives the remount after an edit.

## 2026-12-01: Five accents, and a fix for the gap under the tab bar (Aman)

- Aman asked for at most five accents that suit the black and white look.
  Kept: Yellow (default), Orange, Coral, Blue and Green. A saved removed
  accent maps to the nearest kept one (pink to coral, purple and cyan to
  blue, teal and lime to green), so nobody's colour jumps far.
- Aman saw a large empty band under the tab bar in the installed iPhone
  app that went away after a swipe. This is a known iOS 26 bug: the page
  height is reported too short on launch, on return from the background
  or after the keyboard closes. Two layers: the tabbed shell uses `100lvh`
  in the installed app (no browser toolbars there, so the large viewport is
  the screen) and keeps `100dvh` in the browser; and `ViewportHeal`
  re-lays out the shell when an installed iPhone app reports a height more
  than 100 px short of the screen in portrait, which is what the swipe did.
  It cannot be reproduced off a real iPhone, so it needs Aman's check on
  the installed app.

## 2026-12-01: Warm-up sets first, working sets after (Aman)

Aman wanted warm-up sets visible rather than folded. An open exercise now
shows its warm-up sets in full first, with the working sets folded to one
line ("Working sets · 4 sets · 82.5 kg × 4"). Once every warm-up is logged
or they are skipped, the warm-ups fold to one line and the working sets
open. Once any working set is logged both stay put, so adding a warm-up
later never hides working sets. Either part can be opened or folded by
hand, and Add set only shows with the working sets. The rule is
`setsView` in lib/session.ts.

## 2026-12-01: A bottom bar for logging, with effort chips (Aman)

Aman liked a reference with the Log button at the bottom but kept his
compact rows with every set visible (5 Nov correction). A bar now sits in
the thumb zone: the rest timer on the left (time and pause; tap the time
for +15 s, restart, mute and skip), one big neutral button for what comes
next, and + to add a set or warm-up set. The button logs the next set of
the open exercise in the order shown ("Log warm-up 1", "Log set 3", timed
sets start and stop their hold), then offers the next exercise, then
Finish workout (`nextAction` in lib/session.ts). Ticking a row's circle
still works the same.

Effort moved next to the button: after a working set, Easy, Good, Hard and
Max chips show above it until one is tapped or the next set is logged.
Aman chose that no pick leaves the next set as planned (no assumed Good).
Usage backed keeping it: 92% of working sets in the last 30 days were
rated, by every active user. The row slider now only opens when a set's
feel tag is tapped to change it. When a pick changes the next set, the bar
says so for a few seconds ("Set 2 now 82.5 kg × 5, felt easy"). This
replaces the floating rest bar.

## 2026-12-01: No Log button; the screen follows the next set (Aman)

After trying it, Aman found the big bottom Log button redundant: it added
a step rather than saving one. It is removed, along with the + menu (Add
set is on the card, Warm-up set in the exercise menu). Sets are logged
with their ticks only. This supersedes the button part of the bottom bar
entry above; the bar stays as the rest timer (time, pause, ⋯ for +15 s,
restart, mute, skip) with the feel chips above it.

After each tick the screen brings the next set into view when it would
otherwise sit under the header or the bar, so the person never scrolls up
and down mid-exercise. Moving to the next exercise already scrolls to it.
Reduced motion jumps instead of animating.

## 2026-12-01: Feel chips under the set, and moving on after the last set (Aman)

Aman picked option A of four: after a working set is ticked, Easy, Good,
Hard and Max open right under that set (where the thumb just was) and fold
into a tag once picked. They go away unrated when the next set is ticked;
no pick leaves the next set as planned. Tapping a tag brings the chips back
to change it. The slider is retired and the bottom bar is only the rest
timer (plus the note when a feel changes the next set). Rejected: chips in
the bottom bar (eyes leave the set), press-and-hold on the tick (hidden,
while 92% of sets are rated) and one rating per exercise (would stop the
per-set adjustment).

Aman also chose that ticking an exercise's last set moves on without
needing a feel: the next unfinished exercise opens 4 seconds later, or
about a second after a feel is picked. Unticking or opening another
exercise cancels it. Before, the card only moved on after a feel.
## 2026-12-01: Drop sets in the database (Aman)

Drop sets get their own set type, `drop`. Aman chose that they count
towards weekly volume but never towards PRs, 1RM, session bests or "last
time". `working_sets` and every view on it stay working-only; a new
`volume_sets` view (working and drop) feeds `weekly_exercise_volume`, and
through it weekly muscle volume. A drop set shares its parent working
set's number and sorts after it by time, so no new column is needed.
Corrections keep the type. Until the logger shows drop sets, the workout
set reader skips them so one is never read as a working set. Both AI Edge
Functions already read working sets only. Aman waived seeing the exact SQL
for this migration (1 Dec); it is in the PR and covered by
supabase/tests/drop-sets.sql.

## 2026-12-01: Supersets follow the feel pick; feel card stands out (Aman)

In a superset, ticking a set keeps the screen on that set's feel chips;
picking a feel moves the screen to the next set of the pair (A1 set 1,
then A2 set 1, then back to A1 set 2), using `pairNextRow` in
lib/supersets.ts. Without a pick nothing jumps. The superset panel's
"Next" line now only shows when it points at the other exercise.

Aman was not sure what to do after ticking a set, so the feel chips are
now a tinted card that slides in under the set: "How did set 2 feel?",
"Adjusts your next set", and four colour-coded choices (green Easy to red
Max) with the pick filled in. Reduced motion skips the slide. The Push
demo now pairs its last two exercises as a sample superset.

## 2026-12-01: Drop sets on the workout screen (Aman)

The feel card under a just-ticked working set has a Drop set button
showing what it will add ("Drop set · 65 kg × 4"). It adds a drop row,
indented under that set and labelled D, about 20% lighter than the set
before it (rounded down to the exercise's weight step) with the reps just
done; tapping again adds a double drop from the last drop. An unlogged
drop row can be removed with the × under D. Ticking it saves a `drop` set
through the offline outbox and restarts the rest timer; after the
exercise's last set it also moves on. Timed holds and assisted machines
do not offer drop sets. History shows drop sets as D right after their
set. Logic: `nextDropRow`, `canDrop` and the reload of logged drops in
lib/session.ts.

## 2026-12-01: Visible Customise and Quick log buttons (Aman)

Aman said Customise and Quick log were hard to see on the dark Home card:
the `secondary` fill (#232327) sits almost on the card colour. Both now use
a new `tonal` Button variant: a light accent tint with an accent border and
an accent icon, so they read as buttons while staying clearly below the
solid Start button. Quick log gained a pencil icon to match Customise. The
public demo Home uses the same style. `tonal` follows the chosen accent and
works in the light base too.

## 2026-12-02: Warm-up opens first, then exercises one by one (Aman)

Aman asked for the warm-up to be open when a workout starts, with every
exercise closed, and for exercises to open one at a time after it. This
replaces the 1 Dec choice to start with preparation collapsed. On a fresh
workout (a general warm-up exists and nothing is logged yet) only the
warm-up is open. Ticking its last item, Skip preparation for now, or
folding it closes it and opens the first unfinished exercise; from there
each finished exercise opens the next, as before. Opening an exercise by
hand also closes the warm-up. A workout that already has logged sets, or
whose warm-up was ticked off on this device, opens on the next exercise
as before.
## 2026-12-02: Analysis shows what happened before what is next (Aman)

Aman found that the workout and four-week analysis opened with the next
step before explaining what the session or weeks showed. Every analysis
now reads in order: title and summary, What we saw, Keep in mind, the
evidence note, then Next time last. The workout recap shows What we saw
and Keep in mind directly instead of under "Why we think this". This
replaces the 15 Nov choice to put Next time first.

## 2026-12-03: Reorder sheet with drag handles (Aman)

Aman found moving an exercise several places meant tapping Up or Down
many times, in Plan and during a workout. He chose a middle route: a
Reorder button below the day's exercises opens a bottom sheet listing the
day, and each row has a drag handle. The new order is only written on
Save order, in one go, and only rows whose position changed are updated
(`reorderExercises`, `lib/reorder.ts`). Drag is limited to the handle so
the sheet still scrolls normally, and the sheet scrolls itself near its
edges for long days. The handles also move with the arrow keys and
announce the new position, and Up and Down stay in the exercise sheet, so
reordering never depends on dragging (5 Nov). During a workout it edits
the plan day like Up and Down already did; started exercises still float
to the top for today. No migration and no drag library.

## 2026-12-04: Quick log sets one by one (Aman)

Aman could not quick log sets that differed, like three sets of pull-ups
with different reps or a machine at rising weights: Quick log had one
"Sets, Reps each, Weight" line per exercise. Each exercise now lists its
sets as rows in the logger's style: a weight box, a reps stepper (seconds
for holds) and a remove button. Add set copies the last set's weight and
reps so only what differs needs changing. Aman chose:
- Logger-style rows rather than keeping the shortcut line with an
  "Edit each set" link.
- Prefill from the last session's working sets of a library exercise
  (`getPreviousSessions`, as the logger does), with a note saying so. It
  never overwrites sets already typed. New exercises start with one set.
- How it felt per set (Easy, Good, Hard, Max, optional), not per exercise.
No migration: `log_quick_workout` already took one row per set.

## 2026-12-04: Quick log exercise picker (Aman)

On staging Aman found the Quick log exercise field was an open text box
whose suggestions list was small. Choosing an exercise now opens a bottom
sheet: a search box, equipment filter chips, the exercises logged most
recently (from the last 300 sets, newest first), then the whole library
A to Z with equipment under each name. Search needs every typed word in
the name, with names starting with it first (`pickerList` in
`lib/quick-log.ts`). A name not in the library can be added as a new
exercise from the sheet, with equipment and tracking set on the card as
before. Add another exercise opens the sheet straight away. Exercises
already in the log are marked but can still be picked.

## 2026-12-04: Agents merge their own staging PRs (Aman)

Aman asked why the agent could not merge its Quick log PR into staging
and said it can. An agent may now merge its own PR into `staging` once CI
is green on the latest commit, there is no conflict and no open review
thread, then confirm the staging deploy. Production stays Aman's: PRs
into the default branch are his to merge, and migrations still need his
yes on the exact SQL. Staging uses the live database, but CI already
refuses migrations that are not live, so a staging merge can only change
app code.

## 2026-12-05: Analytics loads after the page paints (Aman: speed fix)

PostHog measured production mobile pages as slow: p75 largest contentful
paint 6.0 s from 22 Nov to 4 Dec, every day over Google's 4 s line, and
first paint is slow too (about 3 to 4.7 s), even on `/demo`, which reads
no data. posthog-js was the largest script on every page (about 100 KB
compressed) and loaded in `instrumentation-client.ts` before the app
became interactive, then fetched its replay and survey add-ons (about
105 KB more) while the page was still loading.

posthog-js now loads with a dynamic import once the page has loaded and
the browser is idle (at most 4 s later). Calls made before then wait in a
short queue (`lib/deferred.ts`, 100 calls at most) and run in order.
Sign-out cannot wait, so if analytics has not loaded yet it clears what
PostHog stored instead. Initial JavaScript on `/demo` drops from about
460 KB to about 353 KB compressed. Web vitals still reach PostHog because
they are read from buffered browser entries, so the before and after are
comparable. Trade-off: a visit shorter than a second or two may not be
recorded.

Today also runs its measurement reminder and workout customisation reads
together instead of one after the other. The other cause found is server
cold starts (about 2 s on a first request to `hnd1`); that is a Vercel
setting (Fluid compute), not code.

## 2026-12-06: Launch screen in the theme (Aman)

Aman saw a blank black or white screen while the installed app opened,
especially on a cold start. iPhones show a blank screen unless the page
links a startup image for the exact screen size. The layout now links one
for each iPhone size since the SE (13 sizes, `lib/splash.ts`), drawn on
demand by `app/splash` in the person's theme: the base colour with the
dumbbell mark centred in the accent. iOS keeps it on screen until the page
first paints, so a slow server start shows the logo instead of a blank
screen. The images are public (no account data) and cached for a year.

iOS takes the image from the page, so it follows the theme from the time
it was read; after changing theme the new launch screen may only show
once iOS refreshes it (re-adding the app to the Home Screen forces it).
Android already draws its launch screen from the manifest colour and
icon. The `<html>` element also carries the theme colour inline, so a slow
stylesheet never flashes the wrong colour, and `applyTheme` keeps it in
step when the theme changes.

## 2026-12-06: New logo, a flexed arm (Aman)

Aman shared logo ideas (a line-art flexed arm, a solid flexed arm, several
dumbbell marks) and asked for the best one to go live. Chosen: an original
flexed arm drawn as one bold open line, fist up, in the accent colour on
the theme background. It says strength rather than equipment, it is not
yet another dumbbell, and a single thick stroke stays readable at app icon
sizes. It is drawn fresh (not traced from the reference). The source path
is `LOGO_PATH` in `lib/splash.ts` and `public/icons/icon.svg`; the PNG
icons (192, 512, maskable 512, Apple 180) are rendered from that SVG and
the mark sits inside the maskable safe circle. The launch screen uses the
same mark. Phones keep the old Home Screen icon until the app is removed
and added again (iOS) or Android refreshes the installed app.

## 6 Dec 2026: Plan card "Last" lines up with the PR

On the Plan tab the PR link is a 44 px tap target, so the plain "Last:" text
sat at the top of the row and looked like it floated above and beside the
PR. The row now centres its items and "Last:" gets the same height, so both
read as one line. Aman asked for this to go straight to live, skipping staging.

## 6 Dec 2026: Reorder works in a customized workout

In a customized workout the exercises live in `workout_customizations.items`,
not in the plan. Reorder (and the move buttons in the exercise sheet) still
wrote sort orders to `routine_exercises` using the custom slot ids, which
matched no rows, so Save "worked" but nothing moved. They now rewrite the
items array in the new order, guarded by the row's revision so a stale
screen cannot overwrite a newer edit, and report an error if no row
changed. No migration: owners can already update their own customization
row under RLS.
## 6 Dec 2026: Working sets always open (Aman)

Aman asked for working sets to stay open even while an exercise has warm-ups
left. This replaces the 1 Dec rule that folded them to one line until the
warm-ups were done. Warm-ups still show first and fold once logged, and the
bottom button still logs warm-ups first while they are open and no working
set is logged.

## 6 Dec 2026: Adding an exercise mid-workout opens it, with a visible loader

Aman added an exercise during a workout, saw no loader, and then a finished
exercise reopened. The "Updating your workout" toast sat 16 px from the top,
under the iPhone status bar (the app draws under it with viewport-fit cover),
so it now sits below the safe area. After the remount the logger restored
the exercise that was open before, even if it was done; now an added
exercise opens, and a finished one is never restored as open.

## 6 Dec 2026: Drop sets suggest more reps (Aman)

Aman pointed out that a lighter drop should mean more reps. A drop set now
prefills reps from Epley: how many reps the lighter weight allows fresh,
times a share for the lack of rest (half after Easy or Good, a quarter
after Hard or an earlier drop, none after Max, about a third with no feel),
never fewer than the set before and never more than half again. 63 kg x 12
at Good drops to 50 kg x 17. The person can still change the numbers.

## 2026-12-07: Workout notifications and reminders (Aman)

Aman asked for a notification bar while a workout runs, and a push
notification when a workout is left open. Repd is a web app, so a native
"ongoing" notification (Android) or a Live Activity (iPhone) is not
possible. Aman chose all three parts:

- **In-app bar.** Every tabbed screen except Today (which already has
  Resume) shows the open workout above the tab bar with elapsed time and
  Resume. The layout reads the open workout (`getOpenWorkout`, never
  throws, so a failed read only hides the bar).
- **"Workout in progress" notification.** When the logger goes to the
  background it shows one notification (tag `workout-active`) with the
  start time and sets logged; it clears when the logger is visible again,
  when the workout ends or the logger closes. Android lets people swipe it
  away; that is the platform limit. Only on devices where notifications
  are allowed.
- **Reminders by Web Push.** "Paused" means no new set (Aman chose
  inactivity over a new Pause button). Each device picks 10 to 60 minutes
  (default 20); a reminder goes out after that and a second at 3x, then
  nothing until another set is logged. Workouts started over 12 hours ago
  are ignored so an old forgotten one never nags. pg_cron calls the
  `workout-reminders` Edge Function every 5 minutes with a Vault secret
  (same pattern as analyze-workout); the due list is computed in SQL
  (`due_workout_reminders`) and each send is recorded in
  `workout_reminders` so it goes out once. Push services' 404 or 410
  remove the device.

Subscriptions are per device, written only through
`save_push_subscription`, which moves a device to whoever signs in on it
(the endpoint is unique). Sign out removes this device's subscription.
The setting lives in Settings, Training; no popup asks for permission,
so nobody gets a prompt they did not tap for. VAPID keys: the public one
is `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (Vercel) and `VAPID_PUBLIC_KEY`, the
private one only an Edge Function secret. Without the public key the
Settings row says reminders are not switched on.

## 2026-12-07: Agents merge into production after Aman says to release (Aman)

Aman does not want to merge release PRs by hand. Agents now merge their
own PRs into the default branch once he has said to release the change,
CI is green on the latest commit, there is no merge conflict and no open
review thread. He still decides what goes live and when; migrations still
need his yes on the exact SQL first. Only the approved work is released:
when `staging` holds other unreleased changes, the approved commits are
cherry-picked onto a branch from production (as with #124, which left
#120 out). The agent checks the production deploy and reports back.

## 2026-12-07: Workout reminders on by default, in-progress notification kept (Aman)

Aman wants reminders on for everyone at 20 minutes, and the "in progress"
notification to stay for the whole workout. A web app cannot turn on
notifications by itself: each device has to say Allow once, and iPhones
only allow it from the Home Screen app. So "on by default" means:

- Where notifications are already allowed, the app signs the device up at
  20 minutes on its own (`ensureDefaultReminders`), with no question.
- Otherwise the phone's question appears on the tap that starts a workout
  (forms and buttons marked `data-start-workout`), the moment it makes
  sense. The browser remembers the answer, so it is asked once.
- Turn off in Settings is remembered on the device (`wt-reminders-off`)
  and stops both. Signing out removes the subscription but does not opt
  the device out. This replaces the earlier "no prompt" choice.

The in-progress notification is now shown when the logger opens and kept
until the workout ends, instead of only while the app is hidden. Each time
the app goes to the background it is refreshed, so one swiped away comes
back. It still cannot be made unswipeable: Android's "ongoing"
notifications and iPhone Live Activities are only open to native apps.

## 2026-12-10: One workout notification, no repeat banners (Aman)

On iPhone Aman saw two identical "in progress" notifications. iOS does not
replace a notification that has the same tag, so posting it on open and
again when the app went to the background stacked two copies, each with
its own banner. Now any copy is closed before posting, and after the first
post it is only posted again if it was swiped away. The set count is gone
from the text so it never needs refreshing; it reads "Started 07:45".

Aman also asked for a timer in it. Web notifications are fixed text: a web
app cannot tick a clock in one, and the running timer on his lock screen
(Apple Fitness) is a Live Activity, which only native apps can show. The
notification carries the start time as its timestamp, which Android shows
as time since start; the live timer stays in the logger header and the
"In progress" bar.

## 2026-12-10: Warm-ups sit on the same ladder as the working weight (Aman)

A 27 kg pulldown in 3.5 kg steps warmed up at 14 and 21 kg. Those are
multiples of 3.5 counted from zero, which that stack cannot select: it
runs 6, 9.5, 13, 16.5, 20, 23.5, 27. Warm-ups are now the working weight
minus whole steps (`warmupWeight`), nearest to 50% and 75%, so 13 and 20.
Halfway ties go to the heavier rung, as before, and plate weights on
2.5 kg steps come out the same as before (60 kg gives 30 and 45). Never
above the working weight and never below one step; a working weight
lighter than that ladder allows (4 kg in 2.5 kg steps) warms up at the
working weight. Applies to the default ramp, templates and an added
warm-up set.

## 6 Dec 2026: Edit sheet works in a customized workout

Same cause as the reorder bug: in a customized workout the exercise sheet's
sets, reps and rest, Swap, Remove and Alternates all wrote to plan rows
(routine_exercises, routine_exercise_alternates) using custom slot ids, so
they changed nothing or failed. They now edit workout_customizations: Swap
and Remove use the existing replace and remove functions (which refuse an
exercise with logged sets), and the rest rewrite the items array with the
same revision guard as reorder. Remove now says it leaves this workout, not
the plan.

## 2026-12-10: Rest timer alerts by Web Push (Aman)

With the phone locked or another app open, the workout page is paused and
cannot beep when rest ends; the in-progress notification does not keep it
running. Aman chose a server push instead: the logger saves when the
running rest ends in `rest_alerts` (one row per person, replaced on every
change, deleted on skip, pause or end). pg_cron checks every 10 seconds and
calls the workout-reminders Edge Function only when a row is due;
`take_due_rest_alerts()` deletes the rows as it returns them, so each alert
is sent once, and drops ones over 2 minutes late or for a finished workout.

The push uses the phone's notification sound, not Repd's beep, and can be
up to about 10 seconds late. While the logger is on screen it beeps itself
and withdraws the alert 3 seconds before the end, so there is no double
alert; going to the background saves it again. It rides on the same device
subscription as workout reminders, so turning reminders off in Settings
also stops rest alerts. Rest alerts have their own tag so they never
replace the workout notification, and are cleared when the app is back on
screen.

## 2026-12-10: The AI reads drop sets as part of their working set

Aman noticed that after a working set with drop sets, the workout review
said he had done just one set. The review, the weekly review and the
coach only loaded working sets, so drop sets never reached the model.
They now load working and drop sets. Each drop set is marked as such
next to the working set it follows, and is never counted as a working
set: set counts stay working-only, while reps and kg moved include drop
sets. For each lift with drop sets the review is given working and drop
reps and kg moved for today and last time, and the plan line adds the
drop sets and total reps against the planned reps, so the model can say
whether the drops made up for fewer working sets. The prompts tell it to
treat drop sets as a deliberate technique, never as a weak set or a
strength drop, and that more work from drops is not proof of more
strength. The heaviest earlier weight stays working-only, as with PRs.

## 2026-12-10: Crash reports and plan edit events in PostHog

From the 5 Dec backlog (items 2 to 4), shipped straight to production at
Aman's request. Crashes outside the workout screen left no trace, and the
root layout had no error screen, so a crash there showed a blank page.
PostHog error tracking now catches unhandled errors and rejections, and
the tab, workout and new app-wide error screens report what they catch
with the screen's name. Error reports carry the error's own message and
stack, which come from code, not personal data. The app-wide screen
carries its own page in the default dark theme, since the root layout
that sets the theme is what broke, and its Back to Today link does a full
reload in case the app's code is at fault. Plan edits now send
`plan_edited` with the kind of change (day added, exercise swapped and
so on), counted once per edit. posthog-js moved to 1.455.2, the newest
release at least two weeks old.

## 2026-12-10: One rep short still adds weight; plate calculator; stall hints

Progression (Aman's choice, 10 Dec): the weight now goes up when the
working sets are at most one rep short of the target in total, not only
when every set hits it. 11, 12, 12 on a 3 x 12 target adds a step; 10, 12,
12 and 11, 11, 12 do not. Only the best target-many sets count, each up
to the target, so extra sets or reps above the target never make up for a
short set. A Hard or Max feel still keeps the weight (aim for the target
again). It applies to every exercise; a per-exercise setting was offered
and not chosen, to keep the plan editor simple (lib/progression.ts
hitTarget).

Plate calculator: barbell exercises show the plates per side for the next
set's weight, in the display unit (kg or lb plates), and a tap opens a
sheet to try another weight or bar. Standard plates only, greedy from the
heaviest, with any leftover shown. The bar choice is a device convenience
kept in localStorage, so no migration (lib/plates.ts).

Stall hints: when an exercise's estimated max (exercise_session_best view)
has not beaten its best by more than 0.5% for 3 or more sessions, the
exercise shows a hint before its first set with Go lighter (about 10% off,
rounded down to its weight step), Swap exercise and Not now. It changes
today's sets only and never the plan. The aim itself is unchanged, so a
person who ignores the hint gets the same suggestions as before. Reading
the estimates fails soft: no hint if the view cannot be read
(lib/stall.ts).

## 2026-12-10: Month calendar on History, demo preview first

Aman asked whether a calendar with dots would read better than the
12-week grid on History. The grid shows how often you train but not which
date a square is, and History is where people look for a session. A
month view (Monday first, a dot per workout, today ringed, tap a trained
day to see its workouts, arrows or a swipe to change month, the month's
count and the week streak on top) is built for /demo/history only, for
Aman to review before it replaces the grid on the real History page. The
12-week grid stays on Progress, Consistency. One dot colour: the theme
has one accent per user, so the workout names in the day panel carry the
type instead of extra colours. Imported or starting-weight entries get a
grey dot. The demo history now spans ten weeks so earlier months can be
paged through.

Later on 10 Dec, after trying it on staging, Aman asked for it to be
clearer and more appealing. Training days are now filled circles in the
accent colour (the selected day solid, today ringed), with a small count
when a day has more than one workout. A stats row shows the month's
workouts, time trained and the week streak (workouts per week for past
months). Weekdays read Mo to Su so the two Ts and Ss differ, days outside
the month are left blank, and the selected day shows as a card with its
date, sets and recap status.

## 15 Dec: Up and Down during a workout follow the screen order

Aman tapped Edit on an exercise mid-workout, pressed Up, and nothing moved.
Started exercises sit at the top of the logger in the order they were
started, but Up and Down swapped plan neighbours, so when either exercise
was already started the plan changed and the screen did not. Now Up and
Down in the logger skip started exercises (`workoutMove` in
`lib/session.ts`), so the exercise visibly swaps with the next one still to
do, and the plan order changes the same way. A started exercise has Up and
Down off, with a note pointing to Reorder for the plan order. Single moves
also go through `reorderExercises` now, because swapping two equal sort
orders did nothing on days where they repeat.

## 17 Dec: Logger tap targets and smallest text

An Apple design review measured the logger at 390 px. The set options
button was 36 px wide and the typed reps box between minus and plus was
21 px tall, both under the 44 px rule. The set options button (and the
plain set number in the same column) is now 44 px wide, and the reps box
fills the full 44 px height. The SETS, LAST and PR labels went from 11 px
to 12 px. The History calendar's 10 px text (the extra-workouts badge and
the day under the selected date) is now 11 px, the iOS minimum. Units
("kg", "reps") stay 11 px because they sit beside 16 px numbers. Aman
asked for these five fixes first; the rest of the review is in the list
he has. Evidence in `docs/ui-evidence/logger-tap-targets`.

## 17 Dec: Match phone appearance, shorter weekly analysis, one accent on Today

Five more items from the Apple design review, all asked for by Aman.

- **Match phone.** Settings has a third background, Match phone, which
  follows the phone's light or dark setting live. New accounts get it at
  sign up; devices with no saved choice keep dark (the 1 Dec default), so
  nobody's app changes under them. Saved as `system.<accent>` in the theme
  cookie. A short script in `<head>` (`SYSTEM_THEME_SCRIPT`) sets the base
  before the first paint, and a second cookie (`wt-base`) remembers what
  it resolved to so the server's first render, status bar and launch image
  match next time.
- **Your week opens on the headline and Next time.** The summary, What we
  saw, Keep in mind and the evidence note sit under one "Why" toggle, in
  both the weekly card and the four-week card. This replaces the 2 Dec
  order that ended on Next time. The four-week card was kept rather than
  cut to a link, because Home's training overview links straight to it.
- **Today card.** Customise and Quick log are plain secondary buttons, so
  Start is the only accent-coloured action. The `tonal` button variant is
  now unused.
- **Tab bar.** "AI Coach" became "Coach", the only two-word tab. The
  screen and the feature keep the AI Coach name.

## 17 Dec: Quieter History labels, one numbering per card, accent for actions

The last items from the Apple design review, asked for by Aman.

- **History recap labels.** "Recap ready" showed on nearly every row, so
  it said nothing. Now it shows only for a recap that is new on this
  device: one saved after this device first opened History, not yet
  opened. Rows with no recap say "No recap"; "Recap on its way" is
  unchanged. Opened recaps are remembered in localStorage
  (`lib/recap-seen.ts`), because this is a per-device hint and losing it
  only makes recaps look read. On first load every existing recap counts
  as seen, so the list goes quiet at once instead of lighting up.
- **Logger ghost numbers.** Superset cards no longer show the faded
  01 to 05 behind them; their A1/A2 badge gives the order. Other cards
  keep it.
- **Accent for actions and progress.** The rule is now in AGENTS.md. The
  "Today's workout" eyebrow and the "Analysis" heading on Your week move
  from accent to normal text colours; their icons stay accented.
- **iPhone text size.** Tested, not adopted: at the largest standard size
  the logger's weight boxes clip and the stat values truncate. The fixes
  it needs are in docs/BACKLOG.md.

## 24 Dec: Whole-app design review fixes (Aman asked for all of them on staging)

A full design review of every screen (dark and light, 390 and 320 px)
listed fixes; Aman asked for all of them on staging. What changed and why:

- **One sample log for the demo.** Today said a 2-week streak, History 11
  weeks and Progress 33, and Today's "this week" count did not match
  History. All demo screens now read one log (`demoSessions` in
  lib/demo.ts): Push, Pull, Legs every 2 days, three a week for 13 weeks,
  dated in India-time days, with this week never empty. The weekly review
  copy takes its counts from the same log. Tests check that the three
  screens agree on every weekday.
- **History streak counts app workouts only.** The History calendar
  counted starting weights and imports in the streak; Today and Progress
  did not (the 2026-10 starting-weights rule). It now matches them.
- **Accent for actions only (17 Dec rule).** "Next time:", the custom
  workout step label, FAQ section headings and the New plan, Welcome and
  AI plan step labels are neutral now; the Your week analysis card and the
  Today training card lost their accent borders and tint. The units line
  in Measurements and Welcome is a muted label with only "Change in
  Settings" as the link.
- **Finish workout.** Outlined until a set is logged, so it does not
  outshine the first tick; still the only Finish, at the bottom (2 Dec
  rule). When only warm-ups are ticked the Finish sheet leads with Back to
  workout and offers Save anyway.
- **Field outlines.** `--input` is now 3:1 against card, background and
  muted in both bases (WCAG 1.4.11), and typed fields (input, select,
  textarea) use it, so an empty box is visible. Card borders are unchanged.
  The logger's number boxes keep their look: they are never empty.
- **Disabled primary buttons** use a neutral fill with muted text instead
  of a faded accent, which read as a muddy olive.
- **Green accent.** Success (ticks, "easy") turns teal with the green
  accent, since it matched the accent itself.
- **Sheets.** Seven hand-built bottom sheets (feedback, AI Coach, muscles,
  3D view, warm-up and cool-down, fix a set, Finish workout) now share
  `components/ui/sheet-frame.tsx`: one scrim and panel shape, focus moves
  in and stays inside, Escape closes, focus returns. Each keeps its layout.
- **Charts.** Line charts share one y range rule (`trendDomain`,
  lib/chart.ts), so body weight looks the same in Progress and
  Measurements; the Measurements chart has the same dashed grid and no
  axis lines. Bars still start at zero. "Lighter bar" now sits under each
  bar chart instead of once below all the cards.
- **Logger.** The set number and its ⋯ sit on a light fill so they read as
  a button.
- **Smaller items.** A weight-only check-in is one line in Past
  check-ins; the demo Measurements back link says Back to Progress; the
  FAQ's catch-all first section is split into Workout, Plans, Records and
  Account; "Help and FAQ" everywhere; the demo History and Progress pages
  drop the repeated "nothing is saved" line (the sample bar says it).

Not changed, because Aman decided otherwise earlier: the faded order
numbers on exercise cards (kept on 17 Dec), 11 px units and calendar text
(17 Dec minimum), and plain reps boxes on warm-up rows (26 Sep). History
calendar day cells stay 44 px tall but are about 38 px wide at 320 px;
seven columns cannot be wider without scrolling sideways.

## 24 Dec: Daily morning nudge (Aman)

Aman asked for a small daily notification nudging people to start a
workout, which can be switched off in the app. His choices: on by default,
8 am in the phone's time zone, skipped on days already trained, while a
workout is open and once the week's goal is met, and plain text that names
the next workout, made personal with the first name.

- **Built on Workout reminders.** It uses the same per-device Web Push
  subscription, Edge Function (`workout-reminders`, new kind `nudge`) and
  Vault secret. So it reaches only devices that already allow Repd
  notifications, and turning Workout reminders off stops it too. Settings,
  Training, Workout reminders has a Morning nudge switch, per device.
- **Time zone.** The app saves the phone's time zone on the subscription
  (`update_push_preferences`) when reminders are turned on and each time
  the app opens. Devices without one get no nudge until they next open
  Repd.
- **When.** pg_cron runs `call_daily_nudges` every 15 minutes; it only
  calls the function when some device is between 8:00 and 10:59 locally,
  so a missed run still sends but never late in the day. `daily_nudges`
  logs one per device per local day.
- **Skips.** A workout started today (local) or still open; this week's
  finished workouts reaching the weekly target (or the active plan's days
  per week), in India-time weeks like the target itself.
- **Text** (`nudgeNotice`, lib/workout-reminders.ts): "Morning, <first
  name>" and one of three plain lines naming the next regular day (the same
  rotation as Today), picked by date. Without a plan, a short general line.
  Tapping opens Today.
- **Release order.** Migration `20261224090000_daily_nudges.sql` first
  (Aman approves the SQL), then the app, then deploy the Edge Function by
  hand; nothing is sent before the function is deployed. The app hides the
  switch until the migration is live.


## 25 Dec: Five quick wins from the backlog (Aman)

Aman asked for the backlog's quick wins (items 12, 13, 17, 25 and 29),
built to staging first. No migration, no Edge Function change.

- **Export my data** (29). Settings, Training, Export my data downloads
  Workouts or Body weight as CSV. A route handler (`app/api/export`) reads
  the person's own rows under RLS, a page of 1000 at a time, and builds the
  file with `lib/export.ts`. Only finished, not cancelled workouts and live
  sets are included; dates are local to the device's time zone, which the
  app passes in. Weight is the full load (base plus add-on) in the
  person's unit; bodyweight sets leave it empty and fill Added weight.
  The columns follow the Repd import template, so the file reads back in.
  Text that a spreadsheet would run as a formula gets a leading
  apostrophe. In the iPhone Home Screen app, which cannot download, the
  file goes to the share sheet. Online only. Event `data_exported` with
  the kind.
- **Import fix found on the way.** The template reader took any Type
  starting with "w" as a warm-up, so "working" read as a warm-up. It now
  skips "work".
- **Body weight 7-day average** (25). A dashed muted line under the
  weigh-ins on Today and in Progress, Body weight, with a small key. Each
  point averages the entries in the 7 days ending that day, worked out over
  the whole log so the first days in view count the week before. Shown
  only when some week has two or more weigh-ins; otherwise it would just
  copy the dots. Muted, not accent, since the accent marks the person's own
  readings. The Progress overview card stays raw.
- **Time per set** (17). Duration was already in the recap and History.
  The recap's Duration tile now adds "4 min a set": the session length over
  working sets, rest included, to the half minute. Left out with no
  working sets or a workout open over 4 hours. Kept inside the Duration
  tile so the four-tile row does not wrap. History rows show "1 h 12 min"
  rather than "72 min".
- **Superset warm-ups** (12). Warm-ups have no feel to pick, so logging one
  in a pair now moves the screen to the other exercise's next warm-up, A1
  then A2 by set number like working sets, then to the pair's first working
  set (`pairNextWarmup`). Only warm-ups shown as rows before any working set
  count. Warm-up rest is unchanged.
- **Warm-up checklist names** (13). The checklist is built on the server
  from the exercises at load. The logger now renames a slot's old name to
  the exercise done now after a switch to an alternate or a swap
  (`renameWarmupItems`). A name another slot is doing stays as it is.
  Custom warm-up lines have no names and are untouched.

## 25 Dec: Workout screen polish from the design review (Aman)

Aman asked for the whole list from the 25 Dec design critique of workout
mode, on staging. No migration, no change to progression or metrics.

- **Timed holds fit one line.** A hold with no weight (a plank) drops the
  empty weight box, so seconds, the timer and the tick fit at 390 px. An
  add-on from the set menu shows as a small "+10 kg" label. Last time for
  holds reads "Best 45 s" (`lastStat`) instead of a cut-off list.
- **Why these numbers.** A line under the stats explains the prefill
  (`aimNote`, using the aim's existing reason): "Hit every target and it
  felt manageable, so up 2.5 kg. Aim for 4 reps at the heavier weight, then
  build back to 6." It shows until the first working set is logged or a
  weight is changed by hand. The two-thirds rep floor itself is unchanged;
  whether it is too steep (6 to 4, 12 to 8) is Aman's call.
- **A named first step.** The warm-up card's Skip preparation became a
  neutral "Start Barbell Bench Press" button on a fresh workout (same
  action: closes the checklist and opens that exercise).
- **Rest bar says what is next.** "Rest 1:45" with a line under it,
  "Next: Bench Press, set 2 · 82.5 kg × 4" (`upNextText`); in a superset
  the pair decides. Not a persistent Log button: Aman removed that on
  1 Dec as an extra step.
- **Set menu.** Skip set comes first, add-on weight below. The set number
  shows a small down arrow instead of faint dots.
- **Drop sets leave the feel card** (reverses part of 1 Dec). The feel card
  asks one thing; once it closes, the latest logged set shows "+ Drop".
  After a drop is ticked, + Drop again adds a double drop.
- **Warm-up rows readable.** Values are full contrast; only the W1 label
  stays muted. The plain reps boxes stay (Aman, 26 Sep).
- **Supersets.** The pair panel is neutral (accent is for actions, 17 Dec),
  and paired cards share a neutral bar down the left with a tight gap, so
  they read as one block.
- **Plates per side** are drawn as neutral bars, taller for heavier
  plates (scaled to 25 kg or 45 lb), with the weights under them.
- **Finish sheet.** With nothing logged, "Back to workout" comes before
  Discard workout. Energy shows "Very low" and "Very high" under 1 and 5.

Kept, because Aman decided them before: the faded order numbers on cards
(17 Dec), plain reps boxes on warm-ups (26 Sep) and neutral main buttons on
the workout screen, including Save workout (1 Dec).

## 25 Dec: Edit the warm-up during a workout (Aman)

Aman asked to edit the warm-up while working out. The Warm-up and
Cool-down cards in the logger now have Edit, which opens the same sheet
as Edit plan (`PrepSheet`: own lines, Write with AI, back to automatic).

- **Where it saves.** A plan workout saves to its plan day (`routines`
  warmup and cooldown, as Edit plan does), so the change is there next
  time too; the sheet says so. A custom workout saves to its own
  `workout_customizations` row. There is no "today only" for plan
  workouts, because plan workouts have no per-workout warm-up storage and
  adding one would need a migration. The demo changes the screen only.
- **On screen at once.** The logger rebuilds the lists from the saved
  lines (automatic ones from today's exercises) and refreshes the page.
  Checklist ticks are cleared, since the old positions no longer match.
- **Online only**, like Edit plan; offline it says so. Event
  `plan_edited` with kind `day_prep`. No migration.

## 25 Dec: Quieter red buttons, no ring on open (Aman)

Aman found the cancel workout sheet tacky: a solid salmon block with a
yellow outline under it. Sent straight to production at his request.

- **Destructive buttons** are red words on a faint red tint (6%) instead
  of a solid red fill. This is the shared `destructive` variant, so every
  delete, remove and discard prompt changes together, including Discard
  workout on the finish sheet. Contrast is 5.08:1 in dark and 4.71:1 in
  light; a 10% tint or the neutral fill fell under 4.5:1 in light.
- **The yellow outline** was the keyboard focus ring. The sheet still
  starts on the safe choice (19 Oct), but the ring now waits for a key
  press, unless the sheet was opened from the keyboard.

## 25 Dec: How to demos and a better 3D view (Aman)

Aman asked whether the 3D body could show how to perform exercises, and
why it looked different from his Human Anatomy site. He said yes to fixing
the viewer first, then adding demos.

- **3D faces the main muscle.** The atlas picked the side with the most
  muscles, so bench press opened from behind with the chest hidden. Links
  now send the view for the main muscle; triceps and calves count as back.
- **Softer dimming.** Links ask for `dim=soft`: unworked muscles in muted
  grey instead of near black. It is a new option in the HumanAnatomy repo
  (PR #3) and ignored until that is merged.
- **Explore 3D anatomy** on Progress opens the whole atlas in the app.
- **Demos are drawings, not the 3D body.** The atlas mesh has no joints, so
  it cannot move. Photos from free-exercise-db were ruled out: its README
  says not to assume the images are public domain. RepDB's free tier allows
  use in apps with a visible credit, so a subset of its drawings and steps
  is bundled, with the credit on the sheet, in the FAQ and in the README.
- **A wrong demo is worse than none.** A demo needs the name and the
  equipment to agree, and every drawing was checked by eye. Five were left
  out because the picture does not match the lift (listed in
  `lib/exercise-demos.ts`). "Rope Triceps Extension" has none, because it
  could mean overhead or a pushdown.
- **Two positions that fade**, with a pause button; side by side with
  reduced motion. Real looping animations are a paid RepDB tier.
- **Always visible in the workout** (Aman, later the same day): a "How to do
  it" line under the exercise's Last and PR, next to the plate hint, instead
  of a tile behind ⋯. The plan's exercise sheet keeps its link.

## 25 Dec: Quieter aim note, a real How to button (Aman)

Sent straight to production at Aman's request.
- The line under an exercise's stats now shows only when the weight goes
  up, which is when the fewer reps need explaining. "Same weight, one
  more rep" and similar notes are gone; the numbers say it already.
- How to do it is a tonal button with a play icon and a chevron, so it
  reads as tappable. It says just "How to do it" (Aman dropped the
  "Pictures and steps" hint the same day).

## 25 Dec: Fewer lines in the exercise card (Aman)

Aman found the aim note ("Hit every target...") and the plates line not
needed in the card. Both are gone, sent straight to production. The plate
calculator moved to the exercise's ⋯ menu as Plates (barbell exercises),
so it is still there. The card keeps the stats, How to do it and the stall
hint.

## 25 Dec: A solid strip behind the iPhone status bar (Aman)

In the installed iOS app the status bar is see-through (dark bases), so
content scrolled up showed behind the clock and looked blurred. A fixed
strip in the page colour (`StatusBarCover`, root layout) now sits behind
the status bar on every screen. It has the same cold-start floor as
`pt-safe` but lower, so it never covers the first line; it is zero high in
a normal browser tab and on the light base, where iOS draws its own bar.
## 25 Dec: No scope switch on AI Coach (Aman)

Aman asked to remove the Last 3 workouts / Last 4 weeks tabs at the top of
Coach. A typed question now reads the last 4 weeks. A starter still brings
its own scope ("How did my last 3 workouts go?" reads the last 3), and the
rest of that chat keeps it so follow-ups stay on the same data. New chat
goes back to 4 weeks. The workout recap's Ask Coach sheet is unchanged.
## 25 Dec: Your week is one card and the muscle map (Aman)

Aman found Your week too cluttered and the four-week view not needed.
- The This week / Last week tabs and The bigger picture card are gone.
  The page is the week's analysis card (headline and Next time first, the
  reasoning under Why), then the muscle map, then a See last week link
  (Back to this week from there). `?week=last` still works.
- The muscle map lists the top 3 muscles with Show all, and the counting
  note sits behind How this is worked out.
- Today's card (Aman's choice): it showed the four-week takeaway (12 Nov)
  and linked to that card. It is now Your week, with this week's headline
  and Next time, or last week's when this week has none yet. The four-week
  report is still generated, so it can come back without new AI work.

## 25 Dec: A quieter Plan header and two-line exercise rows (Aman)

Aman picked two of the proposed Plan page changes.
- Header: the plan name with one Edit plan button; All plans and Starting
  weights are quiet links beside it. The "Tap a PR to check or fix it"
  hint is gone; the PR is still a link.
- Each exercise is two lines: name and target, then superset, setting
  badges, Last and PR. The muscle list left the row (the exercise sheet in
  Edit plan still shows it).
Not taken: a Next up card and muscle summaries on the day cards.

## 25 Dec: Strength on Progress lists the top 3 lifts (Aman)

Of the proposed Progress changes Aman picked this one. The Strength card
showed one lift's chart (the most recent, or one chosen on the device).
It now lists the three lifts with the most sessions in the period (then
most recent, then by name; `topLifts` in `lib/progress-dashboard.ts`),
each with its latest estimated max, its change over the period (accent
when up) and a sparkline; a lift opens its own chart, the title opens the
Strength view. The old choice became "Lift always shown first", so a
lift someone picked before still leads. The other cards are unchanged.

## 25 Dec: History scrolls through all your workouts (Aman)

History read the latest 100 workouts, so older ones, their calendar days
and search results were missing. It now reads a light row for every
finished workout (id, dates, source and name, in chunks of 1000;
`getAllFinishedWorkouts`), so search, filters and the calendar cover all
years without a server round trip. The list renders 30 rows at a time and
the next 30 load as the end comes near (Aman chose auto-load), with Show
older workouts as a fallback. Set counts and recap status, the costlier
part, load per batch through `loadHistoryDetails`. Filtering on the
server was considered; with a few rows a week the full light list stays
small (a few hundred KB after ten years), and it keeps name search exact
across quick-log titles, custom names and plan days.

## 25 Dec: Ascent look, first pass (Aman)

Aman asked for the app to follow the style of his app Ascent, on staging
first, and to keep going until alignment issues are gone. His choices:
keep the current themes and accents (no tangerine-only palette) and the
current tab bar; take Ascent's large title with the avatar.
- Type: Plus Jakarta Sans replaces Geist. Tab screens have a muted
  eyebrow in the avatar's row and a 34px bold title (`text-title`,
  `text-eyebrow`, `ScreenHeader eyebrow`) full width below it; subtitles
  moved into the eyebrow.
- Shapes: cards 28px with no outline (set in the base layer, so a
  selected or error border still shows), inner tiles and inputs 16px,
  sheets 32px with a light blur behind. Card padding 20px, page padding
  20px. Card headings 18px bold, big numbers bold.
- The avatar is an ink circle. The superset bar in the workout is drawn
  inside the card so the round corners no longer push the name sideways.

## 25 Dec: BW days in the History calendar (Aman)

Aman asked for bodyweight workouts to stand out in the History calendar,
sent straight to production. A workout whose working sets are all
bodyweight exercises (`equipment = bodyweight`, logged or quick-logged)
shows as a green day (the success colour, so it is distinct from the
accent's training days and the grey imported days), named BW in the day's
list, with a "BW: bodyweight only" key under the month. Everything else
is unchanged, including the list below the calendar. The check reads the
working sets of the month on screen only (`loadBodyweightOnly`), so years
of history never load every set; a failed read just shows normal days.
No migration.

## 25 Dec: A loading skeleton instead of a black screen on a cold open (Aman)

Aman still saw a black screen when opening the app after a long break.
Sent straight to production at his request.
The launch image only covers iOS starting the web view; after that the
screen stays blank until the server's first byte, and a cold server start
takes about 2 s. Server code cannot draw anything before it runs, so the
fix is in the service worker: a page that has not answered within 350 ms
gets a small static skeleton (`public/shell.html`, precached, no account
data) drawn in the person's base colour from the theme cookies. The shell
asks for the same URL again at once, and the worker hands that request
the response already on its way, so the page is fetched once and replaces
the skeleton as soon as it arrives. Fast answers never show the shell.
API, auth, splash and file requests never get it. Pages still always come
from the network (auth depends on it); the cache bump to v2 makes every
phone pick up the shell on its next open.

## 25 Dec: More room under the iPhone status bar, and slow-open reports (Aman)

Sent straight to production as a follow-up to the cold-open skeleton.
- Aman's screenshot showed the date and avatar blurred: iOS blurs a band
  just under the status bar in the installed app. On dark bases the
  installed app's content now starts 1rem lower (`pt-safe`: inset plus
  1.75rem, floor 4.75rem); the shell matches. The light base, with the
  normal status bar, is unchanged.
- Aman still saw a black screen for about 10 s. Two causes are possible
  from here: the first open after an update still runs the old service
  worker (the skeleton only arrives with the new one), and `shell.html`
  went through the sign-in check, so a phone with an expired session could
  have saved the sign-in page as its skeleton. `proxy.ts` now skips
  `shell.html`. To find the real cause, a `slow_app_open` event reports
  opens slower than 2 s: when the server answered, when the page could
  run, whether the shell showed, whether the service worker was in charge
  and the screen (first path segment only). Timings and flags only.

## 26 Dec: Your week shows everything, and the workout's fixed bars heal (Aman)

- Your week opened on the headline and Next time, with the reasoning
  behind a Why tap (17 Dec). Aman asked for all of it shown and Next time
  last: headline, summary, What we saw, Keep in mind, then Next time and
  the evidence line. `WhyDetails` is gone. The workout recap already
  showed everything with Next time last.
- Aman's workout screenshot showed the rest bar floating mid-screen with
  exercises below it, and content behind the clock: after the keyboard
  closes iOS can leave fixed bars shifted until a scroll. `ViewportHeal`
  only ran on the tab screens; the workout now has it too, and it also
  treats a shifted visual viewport (offset with no field focused) as
  stuck, nudging the window scroll to put the bars back.
- The superset bar sits inside the card, clear of its round corners, so it
  no longer shows as a sliver on the edge.

## 26 Dec: A standard exercise list, and typing your own in Replace (Aman)

Aman could not find Goblet Squat in Replace and could not add it. The
pickers only offered the person's library plus the exercises the built-in
templates use for the setup, and Goblet Squat is only in the dumbbell
templates. `lib/common-exercises.ts` adds about 110 common lifts (name,
equipment, muscles in MUSCLE_GROUPS, per hand), offered after the library
and template exercises in `exerciseCatalog`, filtered by setup (no
machines for a dumbbell or bodyweight plan). Add exercise (plan editor
and workout) also suggests matching ones, with muscles filled in. Replace
now matches every word typed and, when nothing has that name, offers
"Use [name] as a new exercise"; its muscles start unmapped rather than
borrowed from the replaced lift, and Today's muscle card asks for them.
A picked standard exercise joins the library like any new one. No
migration: the list lives in code.

## 26 Dec: Skipping the last set moves on too, after 3 s (Aman)

Aman skipped an exercise's last set and the card stayed open. Ticking the
last set already closed the exercise and opened the next unfinished one
after 4 s (1 Dec); skipping did nothing. Now skipping a set, or Skip
remaining sets, that finishes the exercise does the same, and in a
superset only once both halves are done. Undo skip cancels it. The wait is
3 s for both (Aman asked for 2 to 3), still enough to pick a feel; picking
one moves on a moment later as before.

## 26 Dec: A big exercise catalogue with How to for each (Aman)

Aman asked for a huge catalogue of exercises, each with a How to. His
choices: free-exercise-db (github.com/yuhonas/free-exercise-db, public
domain) and gym strength only (strength, powerlifting, Olympic lifts,
strongman; no stretches, cardio or jumps in the catalogue).
- `scripts/import-exercise-library.mjs` builds it: 673 exercises with
  equipment and muscles mapped to Repd's (shoulders split by name into
  front, side and rear delts; lower back and forearms fall back to the
  other muscles), steps tidied (no dashes, no "repeat for the recommended
  reps" line, at most 7) and two photos each shrunk to 480 px webp
  (`public/exercises/fedb`, 19 MB). Re-run to refresh.
- Searches (Replace, Add exercise, the plan editors) include it; the
  "similar exercises" lists do not, so familiar lifts stay first there.
- How to: RepDB's drawings come first; the catalogue fills the rest, by
  matching movement words and any equipment word in the name, the saved
  equipment deciding between variants, and nothing when unsure. A short
  alias list covers common names it words differently (Triceps Rope
  Pushdown, Farmer's Carry). It also replaces two RepDB drawings that were
  left out as wrong (Incline Barbell Bench Press, Hanging Leg Raise). 99
  of the 110 standard exercises now have a guide. Photos are 3:2, drawings
  square; the credit names the source.
- The dataset's steps are longer and more American than RepDB's; they are
  kept as written for now.

## 26 Dec: Pick warm-up and cool-down steps instead of typing (Aman)

Aman asked for warm-ups and cool-downs to be chosen like exercises, without
adding clutter. The two text boxes became two lists: each step is a row
you can edit or remove, and one "Add a step" field shows a few common
steps when tapped and filters them as you type, with "Add [what you
typed]" for anything else. The picks are a short hand-written list
(`lib/prep-moves.ts`, about 58 plain steps with amounts, such as "Leg
swings, 10 each leg"), not the dataset's drills, which had names like
"Linear 3-Part Start Technique". Steps still save as lines of text, so
automatic, AI-written and your own warm-ups work as before.

## 26 Dec: Sheets cover the whole screen in the installed app (Aman)

Aman's screenshot of Finish workout showed the sheet ending above the
bottom of the screen with the workout showing below it, after typing a
note. iOS can report the page shorter than the screen after the keyboard
closes, and `fixed inset-0` overlays shrink with it. `SheetFrame`, the
confirm dialog and the dialog-based sheets (exercise, muscle mapping, add
missed set) now use `h-app` from the top, the same rule as the app shell:
the full screen (100lvh) in the installed app, the dynamic height in a
browser. Together with `ViewportHeal` on the workout (26 Dec), the sheet
reaches the bottom.

## 29 Dec: Choose warm-up sets in Edit plan (Aman)

Aman's Incline Dumbbell Press, first on Upper 1, showed one warm-up set,
not two. It carried a saved one-set ramp (60% x 8) from old data, which
overrides the standard 50% x 10 then 75% x 5, and nothing in the app could
change it. The exercise sheet in Edit plan now has Warm-up sets: Off, 1,
2 or 3 (`WARMUP_PRESETS`, `warmupChoice`, `warmupFromChoice` in
`lib/warmup.ts`). 2 saves no template, so it is the standard ramp. 1 is
60%, 3 is 40%, 65% then 85%. Leaving the choice alone keeps a custom ramp
exactly as saved. It applies to the exercise in every plan, and warm-up
sets still only come before the day's first exercise. Hidden for timed
and assisted exercises.
