-- RLS and append-only checks. Run after auth-stub.sql and the migrations,
-- with ON_ERROR_STOP=1: any failed assertion aborts with a message.
-- Usage: pnpm test:db (see scripts/test-db.sh)

\set ON_ERROR_STOP 1
\o /dev/null

-- Helper: run a statement as the current role and assert it fails.
create function pg_temp.expect_error(stmt text, label text) returns void
language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAIL: % (statement succeeded)', label;
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'ok: % (%)', label, sqlerrm;
end $$;

create function pg_temp.expect(cond boolean, label text) returns void
language plpgsql as $$
begin
  if not cond then raise exception 'FAIL: %', label; end if;
  raise notice 'ok: %', label;
end $$;

grant execute on function pg_temp.expect_error(text, text) to authenticated, anon;
grant execute on function pg_temp.expect(boolean, text) to authenticated, anon;

-- Signup trigger ------------------------------------------------------------
insert into auth.users (id, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', '{"name":"Aman"}'),
  ('22222222-2222-2222-2222-222222222222', '{}');

select pg_temp.expect(
  (select count(*) from public.profiles) = 2
  and (select name from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 'Aman'
  and (select units from public.profiles limit 1) = 'kg',
  'signup trigger creates profiles with kg default');

-- User 1 builds a workout ---------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

insert into public.exercises (id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Incline Bench Press');
insert into public.plans (id, name, is_active) values ('eeeeeeee-0000-0000-0000-000000000001', 'My plan', true);
insert into public.routines (id, plan_id, name) values ('bbbbbbbb-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'Push');
insert into public.routine_exercises (routine_id, exercise_id, sort_order, target_sets, target_reps)
  values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 3, 10);
insert into public.workouts (id, routine_id)
  values ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001');
insert into public.sets (id, workout_id, exercise_id, set_no, set_type, weight_kg, added_kg, reps) values
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 'warmup', 7.5, 0, 10),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 'working', 15, 0, 8),
  ('dddddddd-0000-0000-0000-000000000003', 'cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 2, 'working', 22.5, 3.75, 14);

select pg_temp.expect(
  (select user_id from public.exercises limit 1) = '11111111-1111-1111-1111-111111111111',
  'user_id defaults to auth.uid()');

-- Metrics view --------------------------------------------------------------
select pg_temp.expect((select count(*) from public.working_sets) = 2, 'view excludes warm-ups');
select pg_temp.expect(
  (select round(e1rm_kg, 2) from public.working_sets where set_no = 1) = 19.00,
  'e1RM of 15 x 8 is 19');
select pg_temp.expect(
  (select load_kg from public.working_sets where set_no = 2) = 26.25
  and (select round(e1rm_kg, 2) from public.working_sets where set_no = 2) = 38.50,
  'added_kg counts toward load and e1RM');

-- Append-only ---------------------------------------------------------------
select pg_temp.expect_error(
  $$update public.sets set reps = 9 where id = 'dddddddd-0000-0000-0000-000000000002'$$,
  'editing a logged set is rejected');
update public.sets set deleted_at = now() where id = 'dddddddd-0000-0000-0000-000000000003';
select pg_temp.expect((select count(*) from public.working_sets) = 1, 'soft-deleted set leaves the view');
select pg_temp.expect_error(
  $$update public.sets set deleted_at = null where id = 'dddddddd-0000-0000-0000-000000000003'$$,
  'undeleting or re-editing a deleted set is rejected');

with d as (delete from public.sets returning 1)
select pg_temp.expect((select count(*) from d) = 0, 'hard delete of sets removes nothing');

-- Effort (rpe): editable while the workout runs, locked once it ends --------
update public.sets set rpe = 7.5 where id = 'dddddddd-0000-0000-0000-000000000002';
update public.sets set rpe = 9 where id = 'dddddddd-0000-0000-0000-000000000002';
select pg_temp.expect(
  (select rpe from public.sets where id = 'dddddddd-0000-0000-0000-000000000002') = 9,
  'effort can be recorded and corrected during the workout');
select pg_temp.expect_error(
  $$update public.sets set rpe = 8, reps = 9 where id = 'dddddddd-0000-0000-0000-000000000002'$$,
  'effort update cannot sneak in other changes');
update public.workouts set ended_at = now() where id = 'cccccccc-0000-0000-0000-000000000001';
select pg_temp.expect_error(
  $$update public.sets set rpe = 6 where id = 'dddddddd-0000-0000-0000-000000000002'$$,
  'effort is locked once the workout is finished');

-- Personal records view -----------------------------------------------------
select pg_temp.expect(
  (select load_kg from public.exercise_prs) = 15 and (select count(*) from public.exercise_prs) = 1,
  'exercise_prs picks the best live working set (warm-ups and deleted excluded)');

-- Plans ---------------------------------------------------------------------
select pg_temp.expect(
  public.create_plan('Full Body', 'full_body', 3::smallint,
    '[{"name":"Full Body A","exercises":[
       {"name":"Incline Bench Press","sets":3,"reps":8},
       {"name":"Goblet Squat","equipment":"dumbbell","muscle_groups":["quads","glutes"],"per_hand":false,"sets":3,"reps":10}]}]'::jsonb)
  is not null,
  'create_plan builds a plan with routines and exercises');
select pg_temp.expect(
  (select name from public.plans where is_active) = 'Full Body'
  and (select count(*) from public.plans where is_active) = 1,
  'a new plan becomes the only active plan');
select pg_temp.expect(
  (select count(*) from public.exercises where lower(name) = 'incline bench press') = 1
  and (select count(*) from public.exercises) = 2,
  'create_plan reuses exercises by name');
select public.set_active_plan('eeeeeeee-0000-0000-0000-000000000001');
select pg_temp.expect(
  (select name from public.plans where is_active) = 'My plan'
  and (select count(*) from public.plans where is_active) = 1,
  'set_active_plan switches the active plan');
select pg_temp.expect_error(
  $$insert into public.plans (name, is_active) values ('Second active', true)$$,
  'only one plan can be active');

-- Cancel a workout in progress ----------------------------------------------
insert into public.workouts (id, routine_id) values ('cccccccc-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000001');
select public.cancel_workout('cccccccc-0000-0000-0000-000000000003');
select pg_temp.expect(
  not exists (select 1 from public.workouts where id = 'cccccccc-0000-0000-0000-000000000003'),
  'cancelling an empty workout deletes it');

insert into public.workouts (id, routine_id) values ('cccccccc-0000-0000-0000-000000000004', 'bbbbbbbb-0000-0000-0000-000000000001');
insert into public.sets (id, workout_id, exercise_id, set_no, weight_kg, reps) values
  ('dddddddd-0000-0000-0000-000000000041', 'cccccccc-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 50, 8);
select public.cancel_workout('cccccccc-0000-0000-0000-000000000004');
select pg_temp.expect(
  (select cancelled_at is not null and ended_at is not null from public.workouts where id = 'cccccccc-0000-0000-0000-000000000004')
  and (select deleted_at is not null from public.sets where id = 'dddddddd-0000-0000-0000-000000000041'),
  'cancelling a workout with sets soft-deletes them and marks it cancelled');
select pg_temp.expect(
  (select load_kg from public.exercise_prs) = 15,
  'sets from a cancelled workout never count as a PR');
select pg_temp.expect_error(
  $$select public.cancel_workout('cccccccc-0000-0000-0000-000000000001')$$,
  'a finished workout cannot be cancelled');

with d as (delete from public.workouts where id = 'cccccccc-0000-0000-0000-000000000001' returning 1)
select pg_temp.expect((select count(*) from d) = 0, 'workout with sets cannot be deleted');

insert into public.workouts (id) values ('cccccccc-0000-0000-0000-000000000002');
with d as (delete from public.workouts where id = 'cccccccc-0000-0000-0000-000000000002' returning 1)
select pg_temp.expect((select count(*) from d) = 1, 'empty workout can be deleted');

-- User 2 sees nothing of user 1 ---------------------------------------------
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

select pg_temp.expect(
  (select count(*) from public.sets) = 0
  and (select count(*) from public.working_sets) = 0
  and (select count(*) from public.workouts) = 0
  and (select count(*) from public.exercises) = 0
  and (select count(*) from public.routines) = 0
  and (select count(*) from public.routine_exercises) = 0
  and (select count(*) from public.plans) = 0
  and (select count(*) from public.exercise_prs) = 0
  and (select count(*) from public.profiles) = 1,
  'second user sees only their own profile');

select pg_temp.expect_error(
  $$select public.set_active_plan('eeeeeeee-0000-0000-0000-000000000001')$$,
  'cannot activate another user''s plan');
select pg_temp.expect_error(
  $$insert into public.routines (plan_id, name) values ('eeeeeeee-0000-0000-0000-000000000001', 'Sneaky')$$,
  'cannot add a routine to another user''s plan');
select pg_temp.expect_error(
  $$select public.cancel_workout('cccccccc-0000-0000-0000-000000000004')$$,
  'cannot cancel another user''s workout');

insert into public.workouts (id) values ('cccccccc-0000-0000-0000-000000000009');

select pg_temp.expect_error(
  $$insert into public.sets (id, workout_id, exercise_id, set_no, weight_kg, reps)
    values (gen_random_uuid(), 'cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 3, 15, 8)$$,
  'cannot add a set to another user''s workout');
select pg_temp.expect_error(
  $$insert into public.sets (id, workout_id, exercise_id, set_no, weight_kg, reps)
    values (gen_random_uuid(), 'cccccccc-0000-0000-0000-000000000009', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 15, 8)$$,
  'cannot log against another user''s exercise');
select pg_temp.expect_error(
  $$insert into public.exercises (user_id, name) values ('11111111-1111-1111-1111-111111111111', 'x')$$,
  'cannot insert rows owned by another user');
select pg_temp.expect_error(
  $$insert into public.workouts (routine_id) values ('bbbbbbbb-0000-0000-0000-000000000001')$$,
  'cannot start a workout from another user''s routine');

with u as (update public.profiles set units = 'lb'
           where id = '11111111-1111-1111-1111-111111111111' returning 1)
select pg_temp.expect((select count(*) from u) = 0, 'cannot update another user''s profile');

-- Feedback ------------------------------------------------------------------
-- Still user 2.
insert into public.feedback (kind, rating, message, page) values ('feedback', 'good', 'Love it', '/');
insert into public.feedback (kind, message, page, user_agent) values ('bug', 'Timer froze', '/workout/x', 'test');
select pg_temp.expect(
  (select count(*) from public.feedback) = 2
  and (select bool_and(user_id = '22222222-2222-2222-2222-222222222222') from public.feedback),
  'a user can send feedback and bug reports, owned by them');
select pg_temp.expect_error(
  $$insert into public.feedback (user_id, kind, rating) values ('11111111-1111-1111-1111-111111111111', 'feedback', 'bad')$$,
  'cannot send feedback as another user');
select pg_temp.expect_error(
  $$insert into public.feedback (kind, message) values ('bug', '   ')$$,
  'a bug report needs a description');
select pg_temp.expect_error(
  $$insert into public.feedback (kind) values ('feedback')$$,
  'feedback needs a rating or a message');
select pg_temp.expect_error(
  $$insert into public.feedback (kind, rating) values ('feedback', 'meh')$$,
  'rating must be good, okay or bad');
with u as (update public.feedback set message = 'edited' returning 1)
select pg_temp.expect((select count(*) from u) = 0, 'feedback cannot be edited');
with d as (delete from public.feedback returning 1)
select pg_temp.expect((select count(*) from d) = 0, 'feedback cannot be deleted');

with u as (update public.profiles set feedback_prompted_at = now()
           where id = '22222222-2222-2222-2222-222222222222' returning 1)
select pg_temp.expect((select count(*) from u) = 1, 'a user can mark the feedback prompt as seen');

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect((select count(*) from public.feedback) = 0, 'users cannot read each other''s feedback');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

-- Insights ------------------------------------------------------------------
-- Written by the analysis task with the service role (here: postgres).
reset role;
insert into public.insights (id, user_id, kind, period_start, period_end, title, summary, workout_id) values
  ('ffffffff-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'workout_review',
   current_date, current_date, 'Solid push day', '- Bench up 2.5 kg', 'cccccccc-0000-0000-0000-000000000001');
set role authenticated;

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect(
  (select count(*) from public.insights where kind = 'workout_review'
     and workout_id = 'cccccccc-0000-0000-0000-000000000001') = 1,
  'a user reads their own workout review');
with u as (update public.insights set read_at = now() returning 1)
select pg_temp.expect((select count(*) from u) = 1, 'a user can mark their insight read');
select pg_temp.expect_error(
  $$update public.insights set title = 'Edited'$$,
  'a user cannot edit an insight''s text');
select pg_temp.expect_error(
  $$update public.insights set user_id = '22222222-2222-2222-2222-222222222222'$$,
  'a user cannot reassign an insight');
select pg_temp.expect_error(
  $$insert into public.insights (user_id, kind, period_start, period_end, title, summary, workout_id)
    values ('11111111-1111-1111-1111-111111111111', 'workout_review', current_date, current_date, 'x', 'y',
            'cccccccc-0000-0000-0000-000000000001')$$,
  'a user cannot write insights');
with d as (delete from public.insights returning 1)
select pg_temp.expect((select count(*) from d) = 0, 'a user cannot delete insights');

set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect((select count(*) from public.insights) = 0, 'users cannot read each other''s insights');
with u as (update public.insights set read_at = now() returning 1)
select pg_temp.expect((select count(*) from u) = 0, 'users cannot mark each other''s insights read');

-- Exercise notes ------------------------------------------------------------
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into public.exercise_notes (workout_id, exercise_id, note) values
  ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Seat felt low');
select pg_temp.expect(
  (select user_id from public.exercise_notes) = '11111111-1111-1111-1111-111111111111',
  'a user adds a note to their own workout, owned by them');
update public.exercise_notes set note = 'Seat 6 next time';
select pg_temp.expect((select note from public.exercise_notes) = 'Seat 6 next time', 'a user edits their note');
select pg_temp.expect_error(
  $$update public.exercise_notes set workout_id = 'cccccccc-0000-0000-0000-000000000009'$$,
  'a note cannot be moved to another workout');
select pg_temp.expect_error(
  $$insert into public.exercise_notes (workout_id, exercise_id, note)
    values ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'twice')$$,
  'one note per exercise per workout');
select pg_temp.expect_error(
  $$insert into public.exercise_notes (workout_id, exercise_id, note)
    values ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '   ')$$,
  'a note cannot be blank');

set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect((select count(*) from public.exercise_notes) = 0, 'users cannot read each other''s notes');
select pg_temp.expect_error(
  $$insert into public.exercise_notes (workout_id, exercise_id, note)
    values ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'x')$$,
  'cannot add a note to another user''s workout');
with u as (update public.exercise_notes set note = 'hijack' returning 1)
select pg_temp.expect((select count(*) from u) = 0, 'cannot edit another user''s note');
with d as (delete from public.exercise_notes returning 1)
select pg_temp.expect((select count(*) from d) = 0, 'cannot delete another user''s note');

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
with d as (delete from public.exercise_notes returning 1)
select pg_temp.expect((select count(*) from d) = 1, 'a user can clear their own note');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

-- Progress views ------------------------------------------------------------
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect(
  (select count(*) from public.exercise_session_best) > 0
  and not exists (select 1 from public.exercise_session_best eb
                  join public.sets s on s.workout_id = eb.workout_id and s.exercise_id = eb.exercise_id
                  where s.set_type = 'working' and s.deleted_at is null and s.reps > 0
                    and (s.weight_kg + s.added_kg) * (1 + s.reps / 30.0) > eb.e1rm_kg + 0.0001),
  'exercise_session_best holds each workout''s best working set');
select pg_temp.expect(
  (select weight_kg = 15 and reps = 8 and working_sets = 1
   from public.exercise_session_best
   where workout_id = 'cccccccc-0000-0000-0000-000000000001'
     and exercise_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  'best set skips the warm-up and the deleted 22.5 + 3.75 x 14 set');
update public.exercises set muscle_groups = '{chest,triceps}'
  where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.expect(
  (select sets from public.workout_muscle_sets
   where workout_id = 'cccccccc-0000-0000-0000-000000000001' and muscle = 'chest') = 1
  and (select sets from public.workout_muscle_sets
       where workout_id = 'cccccccc-0000-0000-0000-000000000001' and muscle = 'triceps') = 0.5,
  'workout_muscle_sets: 1 per working set for the primary muscle, 0.5 for others');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect(
  not exists (select 1 from public.exercise_session_best where user_id <> '22222222-2222-2222-2222-222222222222')
  and not exists (select 1 from public.workout_muscle_sets where user_id <> '22222222-2222-2222-2222-222222222222'),
  'progress views show only the caller''s own data');

-- Onboarding details --------------------------------------------------------
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
with u as (
  update public.profiles
  set gender = 'prefer_not_to_say', body_weight_kg = 72.5, height_cm = 178, experience = 'beginner',
      training_setup = 'bodyweight', onboarded_at = now()
  where id = '22222222-2222-2222-2222-222222222222' returning 1)
select pg_temp.expect((select count(*) from u) = 1, 'a user saves their own onboarding details');
select pg_temp.expect_error(
  $$update public.profiles set gender = 'other' where id = '22222222-2222-2222-2222-222222222222'$$,
  'gender must be one of the offered choices');
select pg_temp.expect_error(
  $$update public.profiles set body_weight_kg = 5 where id = '22222222-2222-2222-2222-222222222222'$$,
  'body weight must be plausible');
select pg_temp.expect_error(
  $$update public.profiles set training_setup = 'pool' where id = '22222222-2222-2222-2222-222222222222'$$,
  'training setup must be gym, dumbbells or bodyweight');
with u as (update public.profiles set experience = 'advanced'
           where id = '11111111-1111-1111-1111-111111111111' returning 1)
select pg_temp.expect((select count(*) from u) = 0, 'cannot change another user''s details');

-- Weight step ---------------------------------------------------------------
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect(
  (select weight_step_kg from public.exercises where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 2.5,
  'an exercise''s weight step starts at 2.5 kg');
with u as (update public.exercises set weight_step_kg = 1.25
           where id = 'aaaaaaaa-0000-0000-0000-000000000001' returning 1)
select pg_temp.expect((select count(*) from u) = 1, 'a user sets the weight step on their own exercise');
select pg_temp.expect_error(
  $$update public.exercises set weight_step_kg = 0 where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
  'weight step must be above zero');
select pg_temp.expect_error(
  $$update public.exercises set weight_step_kg = 25 where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
  'weight step must be plausible');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
with u as (update public.exercises set weight_step_kg = 5
           where id = 'aaaaaaaa-0000-0000-0000-000000000001' returning 1)
select pg_temp.expect((select count(*) from u) = 0, 'cannot change another user''s weight step');

-- Warm-up and cool-down per day ---------------------------------------------
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect(
  (select warmup is null and cooldown is null from public.routines where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
  'a day starts with an automatic warm-up and cool-down');
update public.routines set warmup = array['5 min bike', 'Arm circles'], cooldown = array['Chest stretch']
  where id = 'bbbbbbbb-0000-0000-0000-000000000001';
select pg_temp.expect(
  (select warmup = array['5 min bike', 'Arm circles'] from public.routines where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
  'the owner saves their own warm-up');
select pg_temp.expect_error(
  $$update public.routines set warmup = array['ok', '  '] where id = 'bbbbbbbb-0000-0000-0000-000000000001'$$,
  'warm-up lines cannot be blank');
select pg_temp.expect_error(
  $$update public.routines set cooldown = array_fill('x'::text, array[13]) where id = 'bbbbbbbb-0000-0000-0000-000000000001'$$,
  'at most 12 cool-down lines');
select pg_temp.expect_error(
  $$update public.routines set warmup = array[repeat('x', 201)] where id = 'bbbbbbbb-0000-0000-0000-000000000001'$$,
  'warm-up lines are short');
select pg_temp.expect_error(
  $$update public.routines set warmup = '{}' where id = 'bbbbbbbb-0000-0000-0000-000000000001'$$,
  'an empty list is stored as automatic (null), not as no lines');
select pg_temp.expect(
  (select r.warmup = array['10 min treadmill', 'Hip circles'] and r.cooldown is null
   from public.routines r
   where r.plan_id = public.create_plan('Prep plan', null, 1::smallint,
     '[{"name":"Day 1","warmup":["  10 min treadmill ","", "Hip circles"],"cooldown":[],
        "exercises":[{"name":"Incline Bench Press","sets":3,"reps":8}]}]'::jsonb, false)),
  'create_plan keeps a described warm-up and leaves an empty cool-down automatic');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
with u as (update public.routines set warmup = array['hacked']
           where id = 'bbbbbbbb-0000-0000-0000-000000000001' returning 1)
select pg_temp.expect((select count(*) from u) = 0, 'cannot change another user''s warm-up');

-- Starting weights and fixing a set ----------------------------------------
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into public.workouts (id, started_at, ended_at, source)
  values ('cccccccc-0000-0000-0000-0000000000b1', now(), now(), 'baseline');
insert into public.sets (id, workout_id, exercise_id, set_no, weight_kg, reps)
  values ('dddddddd-0000-0000-0000-0000000000b1', 'cccccccc-0000-0000-0000-0000000000b1',
          'aaaaaaaa-0000-0000-0000-000000000001', 1, 200, 5);
select pg_temp.expect(
  (select count(*) from public.sets where workout_id = 'cccccccc-0000-0000-0000-0000000000b1') = 1,
  'starting weights save as a baseline workout');
select pg_temp.expect_error(
  $$insert into public.workouts (started_at, ended_at, source) values (now(), now(), 'made_up')$$,
  'only known workout sources');
select pg_temp.expect(
  public.correct_set('dddddddd-0000-0000-0000-0000000000b1', 20, 0, 5) is not null,
  'the owner fixes a wrongly logged set');
select pg_temp.expect(
  (select weight_kg = 20 and reps = 5 and set_no = 1 from public.sets
   where workout_id = 'cccccccc-0000-0000-0000-0000000000b1' and deleted_at is null)
  and (select count(*) from public.sets
       where workout_id = 'cccccccc-0000-0000-0000-0000000000b1' and deleted_at is not null) = 1,
  'the fix replaces the set: the wrong one is kept, soft-deleted');
select pg_temp.expect_error(
  $$select public.correct_set('dddddddd-0000-0000-0000-0000000000b1', 25, 0, 5)$$,
  'a set already replaced cannot be fixed again');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect_error(
  $$select public.correct_set((select id from public.sets where workout_id = 'cccccccc-0000-0000-0000-0000000000b1' and deleted_at is null), 1, 0, 1)$$,
  'cannot fix another user''s set');
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect(
  (select weight_kg = 20 from public.sets where workout_id = 'cccccccc-0000-0000-0000-0000000000b1' and deleted_at is null),
  'another user''s attempt changed nothing');

-- Ask coach usage -----------------------------------------------------------
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect(public.count_coach_question() = 1, 'the first coach question of the day counts 1');
select pg_temp.expect(public.count_coach_question() = 2, 'the next one counts 2');
select pg_temp.expect(
  (select questions from public.coach_usage where user_id = '11111111-1111-1111-1111-111111111111') = 2,
  'a user reads their own coach count');
select pg_temp.expect_error(
  $$update public.coach_usage set questions = 0 where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'users cannot reset their coach count');
select pg_temp.expect_error(
  $$insert into public.coach_usage (user_id, day) values ('11111111-1111-1111-1111-111111111111', '2000-01-01')$$,
  'users cannot write coach counts directly');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect((select count(*) from public.coach_usage) = 0, 'coach counts are private');

-- Timed exercises ------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into public.exercises (id, name) values ('aaaaaaaa-0000-0000-0000-0000000000c1', 'Side Plank');
insert into public.exercises (id, name) values ('aaaaaaaa-0000-0000-0000-0000000000c2', 'Threshold Row');
select pg_temp.expect(
  (select tracking from public.exercises where id = 'aaaaaaaa-0000-0000-0000-0000000000c1') = 'time',
  'a plank starts out timed');
select pg_temp.expect(
  (select tracking from public.exercises where id = 'aaaaaaaa-0000-0000-0000-0000000000c2') = 'reps',
  'other exercises still count reps');
update public.exercises set tracking = 'reps' where id = 'aaaaaaaa-0000-0000-0000-0000000000c1';
select pg_temp.expect(
  (select tracking from public.exercises where id = 'aaaaaaaa-0000-0000-0000-0000000000c1') = 'reps',
  'a user switches an exercise back to reps');
update public.exercises set tracking = 'time' where id = 'aaaaaaaa-0000-0000-0000-0000000000c1';
select pg_temp.expect_error(
  $$update public.exercises set tracking = 'distance' where id = 'aaaaaaaa-0000-0000-0000-0000000000c1'$$,
  'only reps or time');
insert into public.sets (id, workout_id, exercise_id, set_no, duration_sec)
  values ('dddddddd-0000-0000-0000-0000000000c1', 'cccccccc-0000-0000-0000-0000000000b1',
          'aaaaaaaa-0000-0000-0000-0000000000c1', 1, 45);
select pg_temp.expect_error(
  $$insert into public.sets (id, workout_id, exercise_id, set_no, duration_sec)
    values (gen_random_uuid(), 'cccccccc-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000c1', 2, 0)$$,
  'a timed set lasts at least a second');
select public.correct_set('dddddddd-0000-0000-0000-0000000000c1', null, 0, null);
select pg_temp.expect(
  (select duration_sec from public.sets where exercise_id = 'aaaaaaaa-0000-0000-0000-0000000000c1' and deleted_at is null) = 45,
  'fixing a timed set without a new time keeps its time');
select public.correct_set(
  (select id from public.sets where exercise_id = 'aaaaaaaa-0000-0000-0000-0000000000c1' and deleted_at is null), 5, 0, null, 60);
select pg_temp.expect(
  (select duration_sec = 60 and weight_kg = 5 from public.sets where exercise_id = 'aaaaaaaa-0000-0000-0000-0000000000c1' and deleted_at is null),
  'fixing a timed set can change its time');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
with u as (update public.exercises set tracking = 'reps' where id = 'aaaaaaaa-0000-0000-0000-0000000000c1' returning 1)
select pg_temp.expect((select count(*) from u) = 0, 'users cannot change someone else''s exercise tracking');
reset role;

-- Alternate exercises ------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into public.exercises (id, name) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Lat Pulldown'),
  ('aaaaaaaa-0000-0000-0000-0000000000a2', 'Pull-up');
insert into public.routine_exercises (id, routine_id, exercise_id, sort_order, target_sets, target_reps)
  values ('ffffffff-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000a1', 9, 3, 10);
insert into public.routine_exercise_alternates (routine_exercise_id, exercise_id)
  values ('ffffffff-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a2');
select pg_temp.expect(
  (select user_id from public.routine_exercise_alternates) = '11111111-1111-1111-1111-111111111111',
  'a user adds an alternate to their own slot');
select pg_temp.expect_error(
  $$insert into public.routine_exercise_alternates (routine_exercise_id, exercise_id)
    values ('ffffffff-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a2')$$,
  'the same alternate cannot be added twice');
select pg_temp.expect_error(
  $$update public.routine_exercise_alternates set sort_order = 3$$,
  'alternates are not edited in place');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect((select count(*) from public.routine_exercise_alternates) = 0, 'alternates are private');
insert into public.exercises (id, name) values ('aaaaaaaa-0000-0000-0000-0000000000a3', 'Chin-up');
select pg_temp.expect_error(
  $$insert into public.routine_exercise_alternates (routine_exercise_id, exercise_id)
    values ('ffffffff-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a3')$$,
  'users cannot add an alternate to someone else''s day');
select pg_temp.expect_error(
  $$insert into public.routine_exercise_alternates (user_id, routine_exercise_id, exercise_id)
    values ('11111111-1111-1111-1111-111111111111', 'ffffffff-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a3')$$,
  'users cannot add an alternate as someone else');
with d as (delete from public.routine_exercise_alternates returning 1)
select pg_temp.expect((select count(*) from d) = 0, 'users cannot remove someone else''s alternate');
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect_error(
  $$insert into public.routine_exercise_alternates (routine_exercise_id, exercise_id)
    values ('ffffffff-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a3')$$,
  'an alternate must be the user''s own exercise');
delete from public.routine_exercises where id = 'ffffffff-0000-0000-0000-0000000000a1';
select pg_temp.expect((select count(*) from public.routine_exercise_alternates) = 0, 'removing a slot removes its alternates');
reset role;

-- Body weight ---------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into public.body_weights (measured_on, weight_kg) values ('2026-10-20', 74.5);
select pg_temp.expect(
  (select user_id from public.body_weights) = '11111111-1111-1111-1111-111111111111',
  'a body weight belongs to whoever logs it');
update public.body_weights set weight_kg = 74.2;
select pg_temp.expect((select weight_kg from public.body_weights) = 74.2, 'a user corrects their weight');
select pg_temp.expect_error(
  $$update public.body_weights set measured_on = '2026-10-21'$$,
  'only the weight can change after logging');
select pg_temp.expect_error(
  $$insert into public.body_weights (measured_on, weight_kg) values ('2026-10-20', 75)$$,
  'one weight per day');
select pg_temp.expect_error(
  $$insert into public.body_weights (measured_on, weight_kg) values ('2026-10-22', 5)$$,
  'an impossible weight is refused');
select pg_temp.expect_error(
  $$insert into public.body_weights (user_id, measured_on, weight_kg)
    values ('22222222-2222-2222-2222-222222222222', '2026-10-22', 80)$$,
  'users cannot log a weight for someone else');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect((select count(*) from public.body_weights) = 0, 'body weights are private');
with u as (update public.body_weights set weight_kg = 99 returning 1)
select pg_temp.expect((select count(*) from u) = 0, 'users cannot change someone else''s weight');
with d as (delete from public.body_weights returning 1)
select pg_temp.expect((select count(*) from d) = 0, 'users cannot delete someone else''s weight');
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
with d as (delete from public.body_weights returning 1)
select pg_temp.expect((select count(*) from d) = 1, 'a user deletes their own weight');
reset role;

-- Guide: what a user has seen -----------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select public.mark_seen(array['tour:intro', 'new:alternates']);
select public.mark_seen(array['tour:intro', 'tip:log-set', '']);
select pg_temp.expect(
  (select seen_tips from public.profiles where id = '11111111-1111-1111-1111-111111111111')
    = array['new:alternates', 'tip:log-set', 'tour:intro'],
  'mark_seen adds each key once and skips blanks');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select public.mark_seen(array['tour:intro']);
select pg_temp.expect(
  (select seen_tips from public.profiles where id = '22222222-2222-2222-2222-222222222222') = array['tour:intro'],
  'mark_seen only changes the caller''s own list');
reset role;

-- Anonymous -----------------------------------------------------------------
reset role;
set role anon;
select public.ping();
select pg_temp.expect((select count(*) from public.sets) = 0, 'anon sees no sets');
select pg_temp.expect((select count(*) from public.feedback) = 0, 'anon sees no feedback');
select pg_temp.expect((select count(*) from public.body_weights) = 0, 'anon sees no body weights');
select pg_temp.expect((select count(*) from public.routine_exercise_alternates) = 0, 'anon sees no alternates');
select pg_temp.expect_error(
  $$insert into public.feedback (kind, rating) values ('feedback', 'good')$$,
  'anon cannot send feedback');
select pg_temp.expect_error($$select public.count_coach_question()$$, 'anon cannot count coach questions');
select pg_temp.expect_error($$select public.correct_set(gen_random_uuid(), 1, 0, 1)$$, 'anon cannot fix sets');
select pg_temp.expect_error($$select public.mark_seen(array['x'])$$, 'anon cannot mark tips seen');
reset role;

\i supabase/tests/feedback.sql
\i supabase/tests/custom-workouts.sql
\i supabase/tests/imports.sql
\i supabase/tests/quick-log.sql
\i supabase/tests/delete-workout.sql
\i supabase/tests/webhook-secret.sql
\i supabase/tests/assisted-bodyweight.sql
\i supabase/tests/history-missed-sets.sql
\i supabase/tests/weighted-sets.sql
\i supabase/tests/optional-days.sql
\i supabase/tests/supersets.sql
\i supabase/tests/drop-sets.sql
\i supabase/tests/workout-reminders.sql
\i supabase/tests/rest-alerts.sql
\i supabase/tests/daily-nudges.sql
\o
\echo 'All RLS checks passed.'
