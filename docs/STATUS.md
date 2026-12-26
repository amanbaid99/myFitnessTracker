# Status

What is live, what is in flight and what is known to be missing. Update
this when you finish, start or find something the next agent should
know. Newest first within each section; date every line.

Last updated: 2026-12-25.

## In progress

- 2026-12-26: Released at Aman's go (#193 to #197, release/26-dec): Your
  week shows everything, the workout heals shifted fixed bars, a standard
  list of 110 exercises plus typed new ones in Replace, skip moves on
  after 3 s, a 673-exercise catalogue with How to photos and steps
  (free-exercise-db), and a warm-up and cool-down step picker. Sheets now
  cover the whole screen in the installed app (#200). A "Rest until"
  lock-screen notification was dropped at Aman's request. See DECISIONS
  26 Dec.

- 2026-12-25: Cold-open skeleton is live, straight to production (Aman,
  perf/instant-shell): the
  service worker shows `public/shell.html` when a page takes over 350 ms,
  then swaps in the real page from the same request. Needs a check on a
  real iPhone after a long idle. See DECISIONS 25 Dec.

- 2026-12-25: Ascent look, first pass, is live (Aman, #184,
  release/ascent-look): Plus Jakarta Sans, eyebrow and 34px titles,
  borderless 28px cards, 20px padding, ink avatar. Themes, accents and the
  tab bar are unchanged. More alignment rounds go through staging. See
  DECISIONS 25 Dec.

- 2026-12-25: Aman's 25 Dec feedback batch is live (#177 to #182,
  release/feedback-25-dec): a solid strip behind the iPhone status bar, no scope
  tabs on Coach, Your week as one card plus the muscle map (Today's card
  now previews this week's analysis, not the four-week one), a quieter
  Plan header with two-line exercise rows, the top 3 lifts on Progress
  Strength, and History that pages through every workout. See DECISIONS
  25 Dec.

- 2026-12-25: How to demos and 3D viewer fixes are live (Aman, #168 and
  #169, release/how-to): How to do it is a line in each exercise card; drawings, steps and tips for 160+ lifts from the
  workout and the plan, 3D links that face the main muscle, and Explore 3D
  anatomy on Progress. Softer dimming is live since HumanAnatomy PR #3.
  See DECISIONS 25 Dec.

- 2026-12-25: Quieter red buttons on delete, discard and cancel prompts,
  and no focus ring when a confirm sheet opens from a tap, sent straight
  to production (Aman, fix/cancel-button-colour). See DECISIONS 25 Dec.

- 2026-12-25: Edit warm-up and cool-down during a workout is live (Aman,
  #164, release/workout-polish): Edit on
  the logger's Warm-up and Cool-down cards. Plan workouts save to the plan
  day, custom workouts to the workout. See DECISIONS 25 Dec.

- 2026-12-25: Workout screen polish from the design review is live
  (Aman, #163, release/workout-polish): one-line timed holds,
  a "why these numbers" line, a named Start button after the warm-up,
  Next in the rest bar, Skip first in the set menu, + Drop on the logged
  set, neutral superset block, drawn plates, Back to workout on an empty
  finish. See DECISIONS 25 Dec.

- 2026-12-25: Backlog quick wins are live (Aman, #162,
  release/workout-polish). The CSV export has not been tried signed in yet: Export my data as CSV (Settings, Training), a
  7-day average on the body weight charts, time per set in the recap,
  superset warm-ups that alternate, and the warm-up checklist naming the
  alternate switched to. Also fixes the import reading "working" as a
  warm-up. No migration. See DECISIONS 25 Dec.

- 2026-12-24: Whole-app design review fixes are live (Aman,
  release/design-critique; built in #153): one demo log so streak and
  weekly counts agree, History streak counts app workouts only, accent
  back to actions, 3:1 field outlines, neutral disabled buttons, teal
  success on the green accent, a shared `SheetFrame` with focus trap and
  Escape for seven sheets, one line-chart range rule, a quieter Finish
  before any set, and FAQ sections regrouped. See DECISIONS 24 Dec.

- 2026-12-24: Daily morning nudge is live (Aman, #154 and #159).
  Migration `20261224090000_daily_nudges.sql` and cron job
  `daily-nudges` every 15 minutes; app code and the `workout-reminders`
  Edge Function (v5, `nudge` kind) deployed the same day. Devices send
  their time zone the next time the app opens; until then they get no
  nudge. #157 recorded production's history in staging so
  `staging-guard` passes. See DECISIONS 24 Dec.

- 2026-12-10: Month calendar on History is live at Aman's go (#140 to
  #142 plus the release PR): filled circles for training days, a stats
  row, tap a day to see it, arrows or swipe for months. The 12-week grid
  stays on Progress.

- 2026-12-10: Backlog items 8 to 10 are live (#137, released in #138): a
  plate calculator on barbell exercises, weight goes up when one rep short
  in total (Aman's choice), and a stall hint (Go lighter, Swap, Not now)
  after 3 sessions with no new best estimated max. No migration.

- 2026-12-10: Backlog items 2 to 4 are live (#136), sent straight
  to production. PostHog error tracking is on (`capture_exceptions`), a new
  `app/global-error.tsx` replaces the blank screen when the root layout
  breaks, and the tab and workout error screens send what they catch with
  `captureError` and the screen name. Plan edits send `plan_edited` with
  the kind of change. posthog-js 1.455.2. Error tracking may also need
  turning on in the PostHog project settings to show the reports.

- 2026-12-10: Rest timer alerts and drop sets in AI reviews going live at
  Aman's go (schema #132, app #133, AI #134). With the phone locked or the
  app in the background, rest end sends a "Rest over" push: the logger
  keeps one `rest_alerts` row per person in step with its timer
  (`components/workout/use-rest-alert.ts`), pg_cron job `rest-alerts`
  checks every 10 seconds and calls `workout-reminders` with
  `{"kind":"rest"}` only when one is due (function v4 deployed by hand).
  `analyze-workout` and `ask-coach` now load drop sets, marked and kept
  out of set counts, with working and drop reps and kg moved per lift.
  Neither has been tried on a real phone yet.

- 2026-12-10: Released as 847e7a9 (#129): workout reminders on by default
  at 20 min (asked on the Start workout tap, Settings Turn off remembered
  per device), one lasting in-progress notification that no longer stacks
  on iPhone, and warm-ups on the working weight's ladder (27 kg in 3.5 kg
  steps gives 13 and 20). The customized workout exercise sheet fix (#120,
  staging #121) followed on 10 Dec at Aman's go.

- 2026-12-07: Workout notifications are live as f7d0829 (#124; schema
  #122). In-app "In progress" bar, background notification from the
  logger, and Settings, Workout reminders (Web Push after 10 to 60 min
  without a set, again at 3x). The `workout-reminders` Edge Function is
  deployed with JWT verification off; VAPID secrets are set in Supabase
  and `NEXT_PUBLIC_VAPID_PUBLIC_KEY` in Vercel. pg_cron job
  `workout-reminders` runs every 5 min; check `net._http_response` for its
  answers. Not yet tried on a real phone. Agents now merge production PRs
  themselves once Aman says to release (AGENTS.md, 7 Dec).

- 2026-12-06: New flexed-arm logo and the themed iPhone launch screen
  going live straight to production at Aman's request (`lib/splash.ts`,
  `app/splash`, `public/icons`). Check on a real iPhone: re-add the app
  to the Home Screen to get the new icon and launch screen.

- 2026-12-05: Speed fix is live as 98216b3 (#113, straight to production
  at Aman's request): posthog-js loads after the page paints, and Today
  makes one fewer round of database reads. Watch the PostHog mobile LCP
  report over the next week to confirm. Cold starts (about 2 s) remain;
  check Fluid compute is on in Vercel.

- 2026-12-04: Quick log sets one by one (#109) and the Quick log exercise
  picker (#110) are live as 3103f41 through owner-approved release #111.
  Each set has its own weight, reps or seconds and feel, prefilled from
  last time; exercises are chosen from a sheet with recent first, A to Z,
  search and equipment filters. No migration. Agents may now merge their
  own PRs into `staging` (AGENTS.md, Aman 4 Dec).

- 2026-12-03: The Reorder sheet is live as a4235bf through owner-approved
  release #107 (staging #106). A Reorder button below a day's exercises,
  in Plan and the workout logger, opens a bottom sheet with drag handles;
  one save per reorder, no migration. Production CI and deploy passed.

- 2026-12-01: Owner-approved release #98 is live as 656e41e: the workout
  screen redesign, dark default with five accents, supersets (#85, schema
  #88) and drop sets (schema #93, verified in the live database first). The
  staging PRs #89 to #97 and the review branches `ui/review-logger-redesign`,
  `ui/review-drop-set-schema` and `drop-sets-ui` are all merged. Older notes
  below describe earlier snapshots. See "Live in production" for details.

- 2026-11-25: Owner approved the exact superset migration shown in chat
  (SHA256 421b738362b4f3106c7fb0dfddfa5bf618bbd5c57991a4de7aa4bf0d2bb13e8f).
  Schema-only #88 is merged as 88a63ab. Confirm its application before enabling
  #85 on staging. The superset UI passes lint/types, 598 tests, build and real
  synthetic browser/API flows, including offline refresh/sync and removal.
  Latest Last time/PR tiles and expanded weekly analysis are retained. UI
  production release stays separate. Evidence: `docs/ui-evidence/supersets`.
- 2026-11-20: Initial superset implementation is in #85: plan/workout pairing,
  all rows visible, shared round rest and explicit future scope. The approval
  and release notes above supersede its original pending-SQL status.
- 2026-11-19: #84 released the combined Today chooser as 55ec37f, with
  optional days last and no separate Home accordion. Older review notes below
  describe earlier snapshots.

- 2026-11-19: `ui/review-home-workout-options` puts optional days last in
  Today's existing Choose another workout list and removes its separate section.
  Optional labels/manual starts, all-optional and empty-day states remain;
  Plan layout, rotation and logging are unchanged. Staging-first review.
  Evidence: `docs/ui-evidence/home-workout-options`.
- 2026-11-18: #82 released optional plan days and Plan layout fixes to
  production as a869509. Older review notes below describe earlier snapshots.

- 2026-11-18: `ui/review-plan-day-layout` cleans up the Plan overview and
  editor after owner screenshots: closed day cards, separate optional workouts,
  labelled Day settings sheet, safe modal focus during saves/reordering and
  narrow exercise rows. Evidence: `docs/ui-evidence/plan-day-layout`. No schema,
  logger/outbox, metric, AI or tour change. Staging review only.
- 2026-11-18: Optional-day UI is on staging through #79 and #80 (a66df1b).
  Production #78 (8e15ab1) includes the approved schema and compatible readers.
  The earlier optional-day in-progress note below describes its initial state.

- 2026-11-18: `ui/review-optional-days` starts from live/staging #76 (2607b9a).
  Adds optional plan days, manual starts on Plan/Today, immutable start-time
  rotation snapshots and a regular anchor independent of the History window.
  Existing workouts, goals, metrics, logging/outbox and tour stay intact.
  Mobile and real signed-in local browser/API evidence is in
  `docs/ui-evidence/optional-days`. Lint, strict types, 587 tests, production
  build and full local database/RLS/race/seed checks pass. Real signed-in
  browser/API tests cover offline finish, retry/rollback, all-optional plans
  and 320/390/430 layouts. Exact SQL approval is required for a
  schema and compatibility production PR before the UI can merge to staging. Not live.
- 2026-11-18: Production and staging include owner releases #75 and #76.
  These add training-day History wording, last-time/PR display and rep-target
  refinements. Earlier staging/review notes below describe old snapshots.

- 2026-11-16: `ui/review-home-customise` shortens the Home action to Customise
  at Aman's request; demo and FAQ match. Copy-only change, with existing
  workout behavior and touch targets preserved. Staging-first review.
- 2026-11-16: Production is 8a24e26 (#72), matching the canonical live version.
  #69, #70 and the staging UX/UI release #71 are merged. Older pending notes
  below describe earlier snapshots, not the current release state.

- 2026-11-14: `staging` (test site my-fitness-tracker-staging.vercel.app)
  carries UX rotations 1 to 7, a designer pass and UI passes 1 and 2 (see DECISIONS, 14 and 15 Nov): sign-in copy, workout first on Today, trimmed
  time zone notes, tappable feel words, clearer finish summary, featured
  lift setting moved, realistic demo loads. Not live; Aman reviews there.

- 2026-11-14: `ui/review-add-exercise-search` from live #69 (adf246d).
  Add exercise in a workout lists exercises already on screen with Go to
  it, allows adding alternates, and matches words in any order. No
  migration or Edge change. Not merged.

- 2026-11-12: `ui/review-flexible-sets` from live #68 (0820ca8). Per-set
  Assisted, Bodyweight or Weighted in the logger and Add missed set; Add
  record opens a sheet inside the workout; Settings redesigned as grouped
  lists. One migration (`weighted_sets_on_assisted`) relaxes the assisted
  trigger for weighted sets; needs exact SQL approval. No Edge Function
  changes. Evidence in `docs/ui-evidence/flexible-sets`. Not merged.
- 2026-11-12: #68 is live as 0820ca8 (history_missed_sets migration
  applied, analyze-workout v24). Its review note below is history.

- 2026-11-12: `ui/review-history-missed-sets` starts from live #67
  (dc6a08b). Adds a focused Add missed set sheet beneath existing exercises
  in finished History workouts. Prefills remain editable for standard loads,
  add-ons, per-hand loads, assistance/bodyweight and holds. Idempotent append
  uses the original workout date; existing SQL metrics update immediately.
  Finished set additions, corrections and deletions mark saved AI recaps stale;
  generation remains explicit, revision-aware and deduplicated. Existing logger,
  offline outbox, plans and approved tour stay unchanged. New SQL requires exact
  owner approval before merge; analyze-workout needs separate deployment.
  Evidence and limitations: `docs/ui-evidence/history-missed-sets`.
  Review only, not merged or deployed.

- 2026-11-12: #67 is live as dc6a08b. Assisted-bodyweight migration applied
  through production CI; analyze-workout v23 and ask-coach v8 deployed and source
  verified. Live version, production deployment and mobile sample checks pass.
  Earlier unmerged review notes below describe prior snapshots.

- 2026-11-12: `ui/review-assisted-bodyweight` builds on live #66 (911deb4).
  Planned and temporary exercises support positive machine assistance and zero
  for full bodyweight in independent visible rows. Includes defaults, reverse
  progression, offline restoration, quick logs, correction, SQL-derived assisted
  progress and explicit AI labels. No historical rewrite, normal progression,
  coaching, Home or tour change. A new migration needs exact-SQL approval before
  merge; analyze-workout and ask-coach need separate deployment. Validation and
  synthetic browser/API evidence are under `docs/ui-evidence/assisted-bodyweight`.
  Lint, strict types, 546 unit tests, production build, full database/RLS/race/seed
  checks, real PostgREST/offline flows, previous-schema reads and production
  sample/mobile checks pass. Temporary fixture routes do not ship.
  Not merged or deployed.

- 2026-11-12: `ui/review-home-training-overview` starts from live #65
  (f33a451, analyze-workout v22). Home shows the existing four-week takeaway
  as Your training overview, with matching direct detail navigation. It
  never substitutes a weekly-only paragraph. Current/previous snapshot
  selection, pending/legacy/error states and mobile/large-text layouts have
  regression coverage. No schema, Edge, model-call or training behavior
  changes. The published tour's selector follows the new accessible label;
  approved copy and batch/seen behavior stay intact. Evidence is under
  `docs/ui-evidence/home-training-overview`. Not deployed.

- 2026-11-12: #65 is live as f33a451 with analyze-workout v22. Production
  CI, source parity, auth/preflight, live version and public mobile analysis
  plus existing-tour checks passed. Earlier review notes below are history.

- 2026-11-11: `ui/review-analysis-depth` starts from owner merges through #64
  (4d3a338). Replaces the restrictive 75-word analysis contract with a short
  takeaway and bounded evidence/watch/next-focus sections. Weekly context
  uses existing owner-scoped SQL metrics and saved goals; a four-week bigger
  picture shares the weekly model request. Today keeps only the takeaway and
  report link; generation controls move to the full page. Backdated history
  and body-weight reads exclude later observations. No migration, metric,
  logger/outbox or tour activation change; imports, quick logs, rename/delete,
  Back navigation and Vault authentication are preserved. Separate deployment
  of analyze-workout is required. Local synthetic browser and real PostgREST
  checks are documented in `docs/ui-evidence/analysis-depth`; not live.
  Lint, strict types, 525 tests, seed check, production build, database/RLS
  and mobile/clock-skew browser checks pass. No temporary routes ship.

- 2026-11-08: Branch `feat/workout-rename-delete`: rename and delete a
  finished workout from History; `delete_workout` and an `undo_import` fix
  (migration needs SQL approval).

- 2026-11-08: Branch `fix/webhook-secret-vault`: analyze-workout webhook
  secret moves to Vault (migration needs SQL approval; function deploy
  right after the migration runs).

- 2026-11-08: Branch `feat/quick-log`: Log a workout (Today and History),
  migration `quick_log` (needs SQL approval), analyze-workout reviews the
  whole day (needs manual Edge deploy after merge).

- 2026-11-06: Branch `feat/import-history`: import workout history from
  Strong, Hevy or the Repd template (Settings). Needs the `imports`
  migration approved. Next: plan and PR import, then Excel and AI mapping.

- 2026-11-06: Branch `fix/back-goes-one-step`: Back on detail screens goes
  one step back when you came from inside the app (`BackLink`).

- 2026-11-06: Branch `ui/review-tour-speed-launch`: app shell paints a
  skeleton at once, server region set to Tokyo next to the database, demo
  loading skeleton, tour copy without dates.

- 2026-11-06: `ui/review-custom-workouts` implements owner-requested
  plan-connected AI customization before and during training. Home adds
  Custom workout today; the logger uses Customize workout. Setup, editable
  review and explicit today/future actions cover equipment, focus, time,
  adding days, replacing existing days and saving an inactive plan copy.
  Owner explicitly requested replacing existing days in the clarification.
  New owner-only prescription snapshots preserve open workouts before
  future edits; older finished sessions keep their names without inferred
  historical targets; the existing sets and SQL metrics stay
  intact. A migration needs exact-SQL approval before merge. Both
  `draft-plan` and `analyze-workout` need separate Edge deployment.
  Public non-writing example: `/demo/custom-workout`. Validation and
  screenshots: `docs/ui-evidence/custom-workout`. Rebased on owner merges
  through #57 (46ffee3); six-step published v2 tour preserved unchanged.
  Lint, strict types, 482 tests, build, database/RLS/race checks and mobile
  browser suites pass. No merge, production
  migration, provider request, deployment or new tour activation.


- 2026-11-06: The rebuilt 3 to 5 November update tour (#56, spotlight style,
  six steps) is live as `nov-3-5-2026-v2`, so everyone sees it again (Aman).

- 2026-11-06: Owner approved the wording, activation and release of #54.
  The 3–5 Nov tour batch is enabled with a 6 Nov release date; review-only
  status notes are removed from its copy. Validating the activation commit
  before merging and verifying production. Future batches still need approval.

- 2026-11-05: `ui/review-workout-changes-tour` addresses both workout
  replacement flows and owner-requested guided release batches. Exercise
  replacement now uses readable equipment choices and an explicit review;
  dumbbell adaptation shows original/new exercises and targets before use.
  Both preserve session-only scope, logged-set protection and existing
  handlers. A 12-stop draft tour groups all available user-facing merges
  from 3 to 5 Nov in India time, with safe examples and Previous/Next/Skip.
  `UPDATE_TOURS` was held empty for review; owner approved activation on 6 Nov. No
  automatic per-feature text popups, new schema or AI-provider deployment.
  Lint, strict types, 457 tests and production build pass. Both replacement
  browser suites and all 12 tour stops pass at 320/390/430, including safe
  sample interactions, URL navigation, themes and larger text. No data/AI
  requests occur during the sample tour. Evidence is under
  `docs/ui-evidence/exercise-swap` and `docs/ui-evidence/update-tour`;
  copy/scope is in `docs/UPDATE-TOUR-DRAFT.md`. Ready for owner review.

- 2026-11-05: Progress follow-up is live in #53 (ad9980a).
  Owner approved a four-chart overview with one period control and detail
  navigation. Existing filters, reports, goals, muscle mapping and exercise
  history remain in the detail views. Dated body weights use the existing
  owner-scoped loader, with an explicit availability flag. No schema,
  training-calculation, logger, outbox or AI-provider changes. Other paused
  work remains paused. Lint, strict types, 451 tests and production build
  pass. Browser assertions cover all views at 320/390/430, larger text,
  themes, stored lift selection, retained filters and offline/error states.
  Evidence: `docs/ui-evidence/progress-dashboard`. Production CI, exact live
  version and public sample mobile checks passed. No unapproved release
  wording was published.

- 2026-11-05: Home refinement is live in #52 (c3eb397), based on #51. Analysis
  keeps the same content with tighter hierarchy; Start and Resume share
  the card below it; latest recap uses History's contained surface/date
  tile. No query, workout, analysis-generation or outbox changes. Before/
  after screenshots and browser assertions in `docs/ui-evidence/home-refinement`.
  Production CI and exact live version passed, with public mobile checks.
  The other UI backlog and unpublished auth draft remain paused.

- 2026-11-05: Branch `ui/review-exercise-sheet`: the plan exercise sheet no
  longer hides sections in collapsed boxes (Aman could not tell they opened).
  Everything shows in one scroll under plain headings; Add previous record is
  back at the top. PR #51.

- 2026-11-05: Branch `ui/review-muscles-sheet`: the Muscles worked sheet shows
  the static front and back diagram above the list (See in 3D kept), Add
  record shows only for exercises with no history, and Add weight / Skip set
  are two equal one-line buttons. PR #50 (live).

- 2026-11-05: PR #48 (one-line header and logged sets, feel pause) is live.
  PR #49 (live): a step up takes the add-on off and moves
  the main weight a full step (Aman's rule).

- 2026-11-05: PR #47 (feel lock, logger declutter) is live. Branch
  `ui/review-logger-header`: one quiet meta line under the exercise name
  (target, per hand, seat, "or <alternate>"), seat adding moved to Options.

- 2026-11-05: Branch `ui/review-logger-declutter`: feel is locked to a one-line
  summary after picking (Change to edit), the slider no longer reacts to
  scrolling, per-hand label shown once, one Options and history section,
  empty seat chip hidden on free weights. Aman reported both problems.

- 2026-11-05: Compact workout rows and circular ticks are live in #45
  (ff1c3c5). Production CI, exact version and 320/390/430 px browser checks
  passed. This supersedes the focused-set frame and large Log set buttons.
- 2026-11-05: `ui/review-phase-4-completion` finishes P4.1 to P4.7, P4.9
  and P4.10: profile-safe headers, compact day review, options for day/plan
  management, grouped exercise editing with unchanged save semantics,
  optional onboarding colours, account Cancel, clearer starting records,
  readable theme contrast and better public demo/release-note destinations.
  All 434 tests, lint, strict types and production build pass. Synthetic
  browser evidence includes 320/390/430 and 200% text. No schema changes.
  P4.8 remains separate until a staging account/test inbox is supplied for
  the specifically required hosted password-recovery check. Human coaching
  remains paused; production auth delivery is not claimed verified.

- 2026-11-05: Owner rejects the focused working-set frame and large Log set
  buttons. `ui/review-compact-set-rows` restores compact ordered rows with
  circular ticks, preserving independent logging/Undo and per-set options.
  Phase 4 work is saved on the local Phase 4 branch's named stash while this
  correction is validated first. No schema/outbox changes.
- 2026-11-05: P2.10 (#43, 3871463) and Phase 3 (#44, 6776eec) are live.
  Production CI, exact build versions and public mobile sample checks pass.
  Human coaching stays paused. Hosted recovery testing needs a staging
  account and test inbox; no production test records or emails created.

- 2026-11-05: Phase 3 on `ui/review-phase-3-navigation` groups Settings,
  opens units and colours separately, offers a quick fresh weight entry,
  makes historical editing visible with focus/Cancel, and formats check-in
  history with labels and method-labelled estimates. AI Coach retains chat
  and scope across navigation; its composer wraps safely. Shared buttons
  grow for long text and headers wrap. Human coaching remains paused.
  Phase 2 PR #42 is live and #43 merged with production validation running.

- 2026-11-05: Owner approved completion and release of all remaining UI phases
  without another approval step. Human coaching stays paused. Phase 1 and
  P2.1 to P2.5, P2.7 to P2.9 are live. PRs #39, #40 and #41 passed CI,
  production version checks and public sample browser checks. All working
  sets stay visible in stable order, with the next pending row highlighted.
- 2026-11-05: P2.6 on `ui/review-phase-2-muscles` puts compact coverage status
  above muscle results and moves preferences into a modal sheet. Cancel,
  recovery pause, exclusions, online saves and failed/offline saves retain
  their behavior. Evidence in `docs/ui-evidence/phase-2-muscles`. PR #42 merged after all checks. P2.10 on `ui/review-phase-2-weeks`
  aligns directly comparable weekly metrics to approved India-time weeks,
  preserving and labelling device-local streak/calendar behavior.

- 2026-11-04: `fix/settings-measurement-system` consolidates units into one
  Metric/Imperial section and removes Settings rest controls. Workouts gain
  separate Rest timer and Swap exercise chips, offline rest syncing, AI
  alternatives and previewed dumbbell adaptation for remaining exercises.
  Human coaching/client sharing UI is paused, including deep links and
  reminders; backend records/consent guards are retained. No migration.
  draft-plan needs a JWT-enabled deployment for alternatives/adapt_day modes.
  The owner approved the new popup wording and release.


- 2026-11-04: `feat/coach-feedback-stages` implements all four approved feedback
  stages: units/custom rest/session substitutions, SQL weekly reports and
  goal snapshots, optional measurements/reminders/coverage, and consent-based
  human coaching with reviewed observations. Three new migrations are tested
  locally and approved by the owner on 4 November for release. `draft-plan`
  adds band/plate equipment vocabulary and needs a separate Edge Function
  deployment after the schema lands. The owner approved the What's new wording and it is included.
  Local signed-in browser testing uses synthetic accounts, PostgREST and real
  RLS; no production data was changed. See `docs/FEEDBACK-VALIDATION.md`.


- 2026-11-03: Progress refresh adds Strength/Muscles/Consistency tabs,
  searchable period-based trends, week comparisons and touch chart details.
  Full paginated workout dates fix long streaks; session/muscle queries
  also paginate. Mapping controls preserved. Public preview /demo/progress.
  No schema or Edge Function changes. New release-note wording pending.


- 2026-11-03: Branch `claude/weekly-card-compact`: Today's weekly card shows
  this week's analysis when it exists, otherwise last week's; dates sit in
  the title row and Next focus is one inline line.

- 2026-11-03: Branch `claude/week-switch-light-default`: This week / Last
  week switch on `/week`, Today shows last week's analysis until the first
  workout of a week, and light is the default theme for devices with no
  saved choice.

- 2026-11-03: Branch `claude/bulk-muscle-mapping`: Today card for exercises
  without muscles, AI suggests all in one request, approve all at once.
  Needs `draft-plan` deployed (JWT on) after merge for the batch mode;
  until then the sheet falls back to choosing by hand.

- 2026-11-03: Update banner and Settings share visible Updating feedback,
  disable repeat taps and allow a painted frame before network reload.
  No change to version detection, data storage or the reload mechanism.


- 2026-11-03: Today mobile correction from owner screenshot: stack the
  focus label, align day markers, shorten progress text and remove the
  extra plan-name line above Start. No backend or training-math changes.


- 2026-11-03: History timeline adds weekly/monthly groups, date tiles,
  search, date/type filters, working-set counts and saved-recap labels.
  Public preview at /demo/history. Metadata failures leave history usable.
  No migration or AI function changes; popup wording awaits approval.


- 2026-11-03: Home UI polish combines insight/progress, raises the workout
  action, prioritizes Resume and adds an approved UI fixes release note.
  Preserve the latest dedicated weekly analysis and Settings update info.


- 2026-11-03: Branch `claude/weekly-analysis-page`: Read full analysis on
  Today opens `/week` (full weekly analysis plus this week's heatmap).
  Undoes PR #17's split: the History recap shows the map with the
  analysis again. Shading stays relative to the top muscle.

- 2026-11-03: Unified workout recap combines analysis and muscle workload
  in one responsive card. Local overview stays visible during AI polling.

- 2026-11-03: PR #15 is live at 5b2eb5b with the lightweight front/back
  overview, detailed atlas on demand and approved body-map release note.

## Live in production

Logging (warm-ups, working sets, timed holds, notes, seat settings,
offline outbox), plans (templates, AI drafted, editable, alternates that
take turns), progression aims, History with AI workout reviews, Progress
(records, weekly sets per muscle, e1RM charts), Coach chat, body weight
log, starting weights, welcome flow, public demo, Help and FAQ, themes,
intro tour, first-time tips and What's new, PostHog analytics.

Apple design review fixes (17 Dec, #147 to #149): 44 px logger controls,
Match phone appearance for new accounts, Your week opens on the headline
and Next time, one accent button on Today, Coach tab, quieter History
recap labels, no ghost number on superset cards. Following the iPhone
text size was tested and left in BACKLOG.

Edge Functions: `analyze-workout` (v18) and `ask-coach` (v7) were
deployed on 2026-10-29 from the default branch, so reviews and Coach
count any alternate of a slot as done. `draft-plan` is unchanged.

Recent (2026-12-04, release #111, 3103f41): Quick log (`/log`) takes each
set on its own row with weight, reps or seconds and an optional feel
(`components/quick-log`, `lib/quick-log.ts`). Add set copies the last
set; a library exercise starts from its last session's working sets
(`getPreviousSessions`). Exercises are picked from a bottom sheet:
recent first (last 300 sets), then A to Z, with search and equipment
filters, or a new name. `log_quick_workout` unchanged.

Recent (2026-12-03, release #107, a4235bf): a Reorder button below a
day's exercises, in Plan and during a workout, opens a bottom sheet where
exercises are dragged into place by a handle (`components/plan/reorder-sheet.tsx`,
`lib/reorder.ts`, `reorderExercises`). Saves once and writes only rows that
moved. Handles also move with the arrow keys; Up and Down stay in the
exercise sheet. During a workout it changes the plan day, as Up and Down do.

Recent (2026-12-01, release #98, 656e41e): dark is the default theme
(light kept, beige removed and read as light, five accents with removed ones
mapped to the nearest kept one). Workout screen: quiet logged sets, one
stats strip, warm-ups first with working sets folded (`setsView`), numbered
exercises, collapsed preparation, one Finish at the bottom, a rest bar that
can pause, and the screen scrolls the next set into view after each tick.
Effort is four one-tap chips under the set just ticked; no pick leaves the
next set as planned; the slider is gone. Ticking an exercise's last set
moves on after 4 s, or about 1 s after a feel. Supersets are live; a feel
jumps to the next set of the pair (`pairNextRow`). Drop sets are a `drop`
set type counted in volume only (`volume_sets` view); working_sets and the
PR, 1RM and session-best views stay working-only. iOS 26 installed-app gap
under the tab bar fixed with `h-app` (100lvh in standalone) and
`components/viewport-heal.tsx`. No Edge Function changes. Evidence:
`docs/ui-evidence/logger-redesign`.

Recent (2026-10-29, PR #1): the workout screen survives a weak signal
(no re-fetch after an outbox sync, its own self-retrying error page);
when the weight goes up, reps drop to keep about the same volume; the
tab bar shows a pending state while a tab loads.

Exercise targets and previous-record entry shipped in PR #4 on 2026-10-29.
PR #5 shipped set skips, tracking variants and the weekly analysis card.
PR #13 shipped the post-analysis muscle recap (production 82e5a87).
PR #6 shipped the analysis-first Today layout. PR #12 added exercise
muscle details and the weekly anatomy heatmap; PR #11 reorders exercises
within a workout when they are done early.
Production app commit 3df8b9d and analyze-workout v18 were verified live;
Aman confirmed analysis works. The function retains webhook authentication.

## In flight

- 2026-11-03: Branch `feat/automatic-workout-map` shows the anatomy map
  immediately after a workout, before analysis, with shading from logged
  sets/reps/hold time. Missing mappings can be confirmed manually or with
  AI suggestions, on new exercises, edit sheets, draft plans and History.
  Reuses draft-plan mode=muscles with auth, vocabulary validation, contact
  redaction and the existing daily quota. Needs draft-plan deployment with
  JWT verification on after merge; no schema migration or new secrets.
  Browser checks covered confirmation-only saves, manual fallback, theme,
  workload colours and mobile layouts. The real embedded atlas downloaded
  its model and rendered a nonzero canvas without browser errors.

## Needs doing by hand

- 2026-12-01: Check the iOS 26 tab bar gap fix on a real iPhone with the
  app installed (open fresh, return after a while, close the keyboard). It
  cannot be reproduced off a device.
- 2026-12-01: Notion Build Log row and project page updated for release #98.

## Known gaps and ideas

- 2026-12-05: The full idea and fix list from Aman's 5 Dec review is in
  `docs/BACKLOG.md`. Check it before suggesting new work.

- 2026-12-01: Drop sets are offered only from the feel card under a
  just-ticked set (or by tapping its feel tag), not on timed or assisted
  exercises, and are not part of the header set count. The import still
  reads drop sets from other apps as working sets.
- PRs and the Progress views leave out bodyweight sets and timed sets
  (DECISIONS 2026-10-24 and 2026-10-25).
- PostHog exception capture is off, so client crashes are only visible
  as console errors in session recordings. Turning it on would make
  crashes like the 2026-10-26 one show up in Error tracking.
- Aman asked whether weight should go up sooner (for example 11, 12, 12
  on a 3 x 12 target). Not decided; current rule needs every set at the
  target.
- Only the workout screen and the tabbed screens have their own error
  pages; there is no `app/global-error.tsx`.

- 2026-11-04: UI phase 1 on `ui/phase-1-workout`, awaiting review. Current
  goal snapshots on Today, focused logging, narrow controls, compact
  preparation/options, real local-save feedback and finish summary. Evidence
  in `docs/ui-evidence/phase-1`. No schema change or deployment. Subsequent
  UI phases stack on this PR. Human-coaching UI remains deferred/paused.
