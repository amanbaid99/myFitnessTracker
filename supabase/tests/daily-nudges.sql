-- Daily nudge: device preferences, who is due and the sent log. Runs inside
-- rls.sql (users 1 and 2 exist). Uses user 2, who has no workouts yet.
--
-- Times are relative to now(): the "8 am" zone is whichever Etc/GMT zone
-- has 9 o'clock right now, and the "afternoon" zone has 14 o'clock.

create temp table nudge_zones as
select
  (select name from pg_timezone_names where name like 'Etc/GMT%' and extract(hour from now() at time zone name) = 9 order by name limit 1) as morning,
  (select name from pg_timezone_names where name like 'Etc/GMT%' and extract(hour from now() at time zone name) = 14 order by name limit 1) as afternoon;
grant select on nudge_zones to authenticated;

-- Park user 2's earlier test workouts (one is still open) and restore them at the end.
create temp table nudge_parked as
  select id, ended_at, cancelled_at from public.workouts where user_id = '22222222-2222-2222-2222-222222222222';
update public.workouts set ended_at = coalesce(ended_at, now()), cancelled_at = coalesce(cancelled_at, now())
  where id in (select id from nudge_parked);

set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
insert into public.plans (id, name, is_active, days_per_week) values ('eeeeeeee-0000-0000-0000-0000000000d1', 'Two day plan', true, 3);
insert into public.routines (id, plan_id, name, sort_order) values
  ('bbbbbbbb-0000-0000-0000-0000000000d1', 'eeeeeeee-0000-0000-0000-0000000000d1', 'Legs', 0),
  ('bbbbbbbb-0000-0000-0000-0000000000d2', 'eeeeeeee-0000-0000-0000-0000000000d1', 'Arms', 1);
insert into public.routines (id, plan_id, name, sort_order, is_optional) values
  ('bbbbbbbb-0000-0000-0000-0000000000d3', 'eeeeeeee-0000-0000-0000-0000000000d1', 'Extras', 2, true);
insert into public.exercises (id, name) values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'Back Squat');
insert into public.routine_exercises (routine_id, exercise_id, sort_order, target_sets, target_reps)
  values ('bbbbbbbb-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-0000000000d1', 1, 3, 5);

select public.save_push_subscription('https://push.example.com/n2', 'p256-n', 'auth-n', 20);
select pg_temp.expect(
  (select daily_nudge and time_zone is null from public.push_subscriptions where endpoint = 'https://push.example.com/n2'),
  'the daily nudge is on by default and waits for a time zone');
select pg_temp.expect_error(
  $$select public.update_push_preferences('https://push.example.com/n2', 'Mars/Olympus')$$,
  'unknown time zones are refused');
select pg_temp.expect_error(
  $$update public.push_subscriptions set daily_nudge = false$$,
  'users cannot update the nudge setting directly');
select public.update_push_preferences('https://push.example.com/n2', (select afternoon from nudge_zones));
select pg_temp.expect_error($$select * from public.due_daily_nudges()$$, 'users cannot list due nudges');
select pg_temp.expect_error($$select public.call_daily_nudges()$$, 'users cannot call the nudge job');

-- Another user cannot change this device.
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select public.update_push_preferences('https://push.example.com/n2', null, false);
reset role;
select pg_temp.expect(
  (select daily_nudge from public.push_subscriptions where endpoint = 'https://push.example.com/n2'),
  'other users cannot switch off someone else''s nudge');

-- Outside 8:00 to 10:59 local time nothing is due.
select pg_temp.expect(
  (select count(*) from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 0,
  'no nudge in the afternoon');

set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select public.update_push_preferences('https://push.example.com/n2', (select morning from nudge_zones));
reset role;
select pg_temp.expect(
  (select count(*) from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 1
  and (select routine_name from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 'Legs'
  and (select exercise_count from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 1
  and (select name from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') is null,
  'due in the morning, naming the first regular day when nothing is logged');

update public.profiles set name = 'Sam' where id = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect(
  (select name from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 'Sam',
  'the nudge carries the first name');

-- Rotation: the regular day after the latest one; optional days and
-- workouts that do not count for the rotation are passed over.
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
insert into public.workouts (id, routine_id, started_at, ended_at) values
  ('cccccccc-0000-0000-0000-0000000000d1', 'bbbbbbbb-0000-0000-0000-0000000000d1', now() - interval '50 hours', now() - interval '49 hours'),
  ('cccccccc-0000-0000-0000-0000000000d2', 'bbbbbbbb-0000-0000-0000-0000000000d3', now() - interval '26 hours', now() - interval '25 hours');
reset role;
select pg_temp.expect(
  (select routine_name from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 'Arms',
  'after Legs comes Arms; the optional day does not move the rotation');
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
insert into public.workouts (id, routine_id, started_at, ended_at) values
  ('cccccccc-0000-0000-0000-0000000000d3', 'bbbbbbbb-0000-0000-0000-0000000000d2', now() - interval '27 hours', now() - interval '26 hours');
reset role;
select pg_temp.expect(
  (select routine_name from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 'Legs',
  'after the last regular day the rotation wraps to the first');

-- Switched off on this device.
update public.push_subscriptions set daily_nudge = false where endpoint = 'https://push.example.com/n2';
select pg_temp.expect(
  (select count(*) from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 0,
  'no nudge when switched off');
update public.push_subscriptions set daily_nudge = true where endpoint = 'https://push.example.com/n2';

-- Sent once per local day.
insert into public.daily_nudges (subscription_id, user_id, local_day)
  select id, user_id, (now() at time zone time_zone)::date from public.push_subscriptions where endpoint = 'https://push.example.com/n2';
select pg_temp.expect(
  (select count(*) from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 0,
  'one nudge per device per day');
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect((select count(*) from public.daily_nudges) = 1, 'users can read their own nudge log');
select pg_temp.expect_error(
  $$insert into public.daily_nudges (subscription_id, user_id, local_day)
    select id, user_id, current_date + 1 from public.push_subscriptions$$,
  'users cannot write the nudge log');
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect((select count(*) from public.daily_nudges) = 0, 'other users see no nudge log');
reset role;
delete from public.daily_nudges;

-- Already trained today, or a workout is open.
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
insert into public.workouts (id, routine_id, started_at)
  values ('cccccccc-0000-0000-0000-0000000000d4', 'bbbbbbbb-0000-0000-0000-0000000000d1', now() - interval '5 minutes');
reset role;
select pg_temp.expect(
  (select count(*) from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 0,
  'no nudge with a workout open or started today');
delete from public.workouts where id = 'cccccccc-0000-0000-0000-0000000000d4';

-- This week's goal met (weeks in India time, like the weekly target).
insert into public.weekly_targets (user_id, week_start, target)
  values ('22222222-2222-2222-2222-222222222222', date_trunc('week', now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (user_id, week_start) do update set target = 1;
insert into public.workouts (id, user_id, routine_id, started_at, ended_at)
  values ('cccccccc-0000-0000-0000-0000000000d5', '22222222-2222-2222-2222-222222222222', 'bbbbbbbb-0000-0000-0000-0000000000d2',
    (date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') + interval '1 minute',
    (date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') + interval '2 minutes');
select pg_temp.expect(
  (select count(*) from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222') = 0,
  'no nudge once this week''s goal is met');
update public.weekly_targets set target = 7 where user_id = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect(
  (select count(*) from public.due_daily_nudges() where user_id = '22222222-2222-2222-2222-222222222222')
    = (select case when (now() at time zone (select morning from nudge_zones))::date
                        = ((date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') at time zone (select morning from nudge_zones))::date
                   then 0 else 1 end),
  'the nudge returns while the goal is still open');

-- Clean up so later checks see the same data as before.
delete from public.workouts where id::text like 'cccccccc-0000-0000-0000-0000000000d%';
delete from public.weekly_targets where user_id = '22222222-2222-2222-2222-222222222222';
delete from public.routine_exercises where routine_id::text like 'bbbbbbbb-0000-0000-0000-0000000000d%';
delete from public.routines where plan_id = 'eeeeeeee-0000-0000-0000-0000000000d1';
delete from public.plans where id = 'eeeeeeee-0000-0000-0000-0000000000d1';
delete from public.exercises where id = 'aaaaaaaa-0000-0000-0000-0000000000d1';
delete from public.push_subscriptions;
update public.profiles set name = null where id = '22222222-2222-2222-2222-222222222222';
update public.workouts w set cancelled_at = p.cancelled_at, ended_at = p.ended_at from nudge_parked p where w.id = p.id;
drop table nudge_parked;
drop table nudge_zones;
