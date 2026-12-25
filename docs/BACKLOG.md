# Backlog

Ideas and fixes Aman wants to remember for later. Made on 5 Dec 2026 from
a full pass over the app, the docs and the PostHog inbox. Nothing here is
approved to build yet: pick an item with Aman, then move it to
`docs/STATUS.md` "In progress" when work starts and tick it here when it
is live. Recheck each item against the current code first; the app moves
fast.

Effort: S is a day or less, M a few days, L a week or more.

## Up next

- [ ] **Slow mobile paint** (item 1). Analytics now loads after the page
  paints and Today makes one fewer round of reads (5 Dec, PR #113). Next:
  confirm in PostHog over a week, check Fluid compute is on in Vercel
  (cold starts about 2 s), then look at server render time.

## 1. Fix first (real users hit these)

- [ ] 1. Slow mobile paint (M). PostHog: production mobile LCP p75 was
  6.0 s from 22 Nov to 4 Dec, every day over the 4 s "poor" line. Look at
  bundle size, the 3D anatomy model, session replay loading and server
  fetches on Today.
- [x] 2. Crash visibility (S). Live 10 Dec: PostHog error tracking on,
  `app/global-error.tsx`, and both error screens report what they catch.
  Was: PostHog exception capture is off and there
  is no `app/global-error.tsx`, so crashes outside the workout and tab
  pages show a blank screen and never reach us.
- [x] 3. Plan edits send no analytics event (S). Live 10 Dec as
  `plan_edited` with the kind of change. Was: `plan-editor.tsx` tracks
  nothing; add a `plan_edited` event (PostHog inbox report).
- [x] 4. Upgrade posthog-js (S). Live 10 Dec on 1.455.2 (newer releases
  were under two weeks old).
- [ ] 5. Check the iOS 26 tab bar gap fix on a real iPhone (by hand).

## 2. In the gym

- [x] 6. Keep the screen awake during a workout: already live since
  Phase 1 (the logger holds a screen wake lock). Listed by mistake.
- [x] 7. Live 10 Dec (#135). Rest timer alert when the phone is locked by hand or the app is in
  the background (M). The logger already beeps and vibrates (Android)
  when rest ends while it is open; a scheduled Web Push notification
  would cover the rest (installed apps, iOS 16.4 and later).
- [x] 8. Plate calculator: tap a barbell weight to see plates per side,
  using bar weight and units (S).
- [x] 9. Decide the progression rule Aman raised (11, 12, 12 on a 3 x 12
  target). Option: a per-exercise rule, "all sets at target" or "total
  reps within 1 or 2 of target" (M, owner decision first). Aman chose
  within 1 rep in total for every exercise (10 Dec).
- [x] 10. Stall and deload hints: when e1RM is flat for 3 or more
  sessions, suggest a lighter week or a swap (M).
- [ ] 11. Drop set gaps: count them in the header, offer them on timed and
  assisted exercises, read them as drop sets on import (M). The AI reviews
  and coach read drop sets since 10 Dec (#134).
- [x] 12. Superset warm-ups: the jump after a feel covers working sets
  only (S). Built 25 Dec: warm-ups in a pair alternate on the tick.
- [x] 13. Built 25 Dec. The checklist warm-up text names the alternate chosen at load,
  not one switched to mid-workout (S).
- [ ] 14. Voice or text quick entry: "bench 80 x 8, 8, 7" fills the sets,
  building on Quick log (M).
- [ ] 15. Rest time by exercise type (longer for heavy compounds), with
  per-exercise changes remembered (S to M).
- [x] 16. Built 25 Dec as How to (drawings, steps and tips, no video). Form cues per exercise: a short note and an optional video link
  in the logger's options (M).
- [x] 17. Built 25 Dec (time per set in the recap). Session duration and density (time per set, total time) in the
  finish summary and History (S).

## 3. Planning

- [ ] 18. Missed-day handling: ask whether to shift the rotation or skip
  the day (M).
- [ ] 19. Share a plan by link so another user can copy it (M, needs a
  migration).
- [ ] 20. Training blocks: run a plan for N weeks with a deload week, and
  show where you are in the block (L).

## 4. Progress and motivation

- [ ] 21. PRs for bodyweight and timed exercises: best reps and longest
  hold, computed in SQL views (M).
- [ ] 22. Monthly and yearly recap with a share image (sessions, volume,
  PRs, top muscle) (M).
- [ ] 23. Share a finished workout as an image card (S to M).
- [ ] 24. Muscle balance warnings from weekly sets per muscle, for example
  "Back is 40% below Chest this month" (S to M).
- [x] 25. Built 25 Dec. Body weight trend line (7-day moving average) next to the raw
  points (S).

## 5. AI

- [ ] 26. Weekly Coach check-in: one question on sleep, soreness or energy
  that feeds the next analysis (M).
- [x] 27. Built 25 Dec as a line under the stats. "Why this weight?" on a prefilled set, explaining the
  progression rule behind it (S to M).

## 6. Keeping users coming back

- [ ] 28. Training-day reminders by Web Push ("Pull day is up next") (M).
- [x] 29. Built 25 Dec (Settings, Training). Export my data as CSV (import exists, export does not) (S to M).
- [ ] 30. First-week checklist for new users (plan, first workout,
  starting weights), measured as a PostHog funnel (M).
- [ ] 31. A short PostHog survey at 2 weeks: what nearly made you stop (S).

## 7. Aman's PM portfolio

- [ ] 32. A PostHog dashboard: activation, weekly retention, sets logged
  per active user, AI review usage (S).
- [ ] 33. A public case study from `DECISIONS.md`: problem, owner
  decisions, trade-offs turned down, metrics (M).
- [ ] 34. One small A/B test with feature flags, for example Today layout
  or reminder wording (M).

## 8. Quality and housekeeping

- [ ] **Text that follows the iPhone text size** (M). Tested 17 Dec by
  setting the root font to 17, 23 and 28 px (what `font: -apple-system-body`
  gives at default, the largest standard size and an accessibility size).
  Not adopted, because at 23 px and up: logger weight boxes clip the value
  ("42.5" shows as "42.!"), the LAST and PR stats truncate to "8...", the
  exercise title wraps to three lines at 28 px, and the demo tabs wrap.
  Needs those rows to stack or wrap first, and the 11 px fixed sizes moved
  to rem. Adopting it also grows all text about 6% for iPhone users at the
  default size (17 px against today's 16 px). Evidence in
  `docs/ui-evidence/design-finish/dynamic-type-*`.

- [ ] 35. Browser smoke test in CI for the logger: start, log a set
  offline, sync, finish (M).
- [ ] 36. Run the Supabase advisors (security and performance) after each
  migration (S).
- [ ] 37. Accessibility pass on the logger and sheets: screen reader
  labels, contrast in all five accents, larger text (M).
- [ ] 38. Trim `docs/STATUS.md` "In progress" to what is really open (S).
- [ ] 39. Bring the `docs/UI-PLAN.md` tracker up to date and add a topic
  index to `DECISIONS.md` (S).
