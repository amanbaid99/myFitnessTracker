-- Workout reminders: push subscriptions, due reminders and the reminder log.
-- Runs inside rls.sql (users 1 and 2 exist).

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select public.save_push_subscription('https://push.example.com/a', 'p256-a', 'auth-a', 20);
select public.save_push_subscription('https://push.example.com/a', 'p256-a2', 'auth-a2', 15);
select pg_temp.expect(
  (select count(*) from public.push_subscriptions) = 1
  and (select idle_minutes from public.push_subscriptions) = 15
  and (select p256dh from public.push_subscriptions) = 'p256-a2',
  'saving the same device again updates it');
select pg_temp.expect_error(
  $$insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example.com/x', 'k', 'a')$$,
  'users cannot insert subscriptions directly');
select pg_temp.expect_error(
  $$update public.push_subscriptions set idle_minutes = 30$$,
  'users cannot update subscriptions directly');
select pg_temp.expect_error(
  $$select public.save_push_subscription('http://push.example.com/b', 'k', 'a', 20)$$,
  'endpoints must be https');
select pg_temp.expect_error(
  $$select public.save_push_subscription('https://push.example.com/b', 'k', 'a', 1)$$,
  'idle minutes stay in range');
select pg_temp.expect_error($$select * from public.due_workout_reminders()$$, 'users cannot list due reminders');
select pg_temp.expect_error($$select public.workout_reminders_secret()$$, 'users cannot read the reminder secret');
select pg_temp.expect_error($$select public.call_workout_reminders()$$, 'users cannot call the reminder job');
select pg_temp.expect_error(
  $$insert into public.workout_reminders (subscription_id, workout_id, user_id, active_at, stage)
    select id, 'cccccccc-0000-0000-0000-000000000001', user_id, now(), 1 from public.push_subscriptions$$,
  'users cannot write the reminder log');

-- User 2 sees none of it, and taking over the device moves it to them.
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect((select count(*) from public.push_subscriptions) = 0, 'other users see no subscriptions');
delete from public.push_subscriptions;
reset role;
select pg_temp.expect((select count(*) from public.push_subscriptions) = 1, 'other users cannot delete subscriptions');
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select public.save_push_subscription('https://push.example.com/a', 'p256-b', 'auth-b', 20);
reset role;
select pg_temp.expect(
  (select user_id from public.push_subscriptions where endpoint = 'https://push.example.com/a')
    = '22222222-2222-2222-2222-222222222222'
  and (select count(*) from public.push_subscriptions) = 1,
  'a device signed in by a new user moves to them');

-- Due reminders (as the table owner, standing in for the service role).
delete from public.push_subscriptions;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select public.save_push_subscription('https://push.example.com/a', 'p256-a', 'auth-a', 20);
insert into public.workouts (id, routine_id, started_at)
  values ('cccccccc-0000-0000-0000-0000000000f1', 'bbbbbbbb-0000-0000-0000-000000000001', now() - interval '25 minutes');
reset role;

select pg_temp.expect(
  (select count(*) from public.due_workout_reminders() where workout_id = 'cccccccc-0000-0000-0000-0000000000f1' and stage = 1) = 1
  and (select routine_name from public.due_workout_reminders() where workout_id = 'cccccccc-0000-0000-0000-0000000000f1') = 'Push',
  'an open workout quiet for 25 of 20 minutes is due its first reminder');

insert into public.workout_reminders (subscription_id, workout_id, user_id, active_at, stage)
  select subscription_id, workout_id, user_id, active_at, stage from public.due_workout_reminders()
  where workout_id = 'cccccccc-0000-0000-0000-0000000000f1';
select pg_temp.expect(
  (select count(*) from public.due_workout_reminders() where workout_id = 'cccccccc-0000-0000-0000-0000000000f1') = 0,
  'a sent reminder is not sent again');

update public.workouts set started_at = now() - interval '70 minutes' where id = 'cccccccc-0000-0000-0000-0000000000f1';
select pg_temp.expect(
  (select stage from public.due_workout_reminders() where workout_id = 'cccccccc-0000-0000-0000-0000000000f1') = 2,
  'after 3 x the minutes the second reminder is due');

insert into public.sets (id, user_id, workout_id, exercise_id, set_no, weight_kg, reps, logged_at)
  values ('dddddddd-0000-0000-0000-0000000000f1', '11111111-1111-1111-1111-111111111111',
          'cccccccc-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 20, 8, now() - interval '5 minutes');
select pg_temp.expect(
  (select count(*) from public.due_workout_reminders() where workout_id = 'cccccccc-0000-0000-0000-0000000000f1') = 0,
  'logging a set starts a new quiet spell');

-- Sets are append-only: a deleted set no longer counts as activity.

update public.sets set deleted_at = now() where id = 'dddddddd-0000-0000-0000-0000000000f1';
insert into public.sets (id, user_id, workout_id, exercise_id, set_no, weight_kg, reps, logged_at)
  values ('dddddddd-0000-0000-0000-0000000000f2', '11111111-1111-1111-1111-111111111111',
          'cccccccc-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 20, 8, now() - interval '21 minutes');
select pg_temp.expect(
  (select stage from public.due_workout_reminders() where workout_id = 'cccccccc-0000-0000-0000-0000000000f1') = 1,
  'a new quiet spell gets its own first reminder');

update public.workouts set ended_at = now() where id = 'cccccccc-0000-0000-0000-0000000000f1';
select pg_temp.expect(
  (select count(*) from public.due_workout_reminders() where workout_id = 'cccccccc-0000-0000-0000-0000000000f1') = 0,
  'finished workouts get no reminders');

insert into public.workouts (id, user_id, started_at)
  values ('cccccccc-0000-0000-0000-0000000000f2', '11111111-1111-1111-1111-111111111111', now() - interval '13 hours');
select pg_temp.expect(
  (select count(*) from public.due_workout_reminders() where workout_id = 'cccccccc-0000-0000-0000-0000000000f2') = 0,
  'workouts started over 12 hours ago are left alone');

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect((select count(*) from public.workout_reminders) = 1, 'users can read their own reminder log');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect((select count(*) from public.workout_reminders) = 0, 'other users see no reminder log');
reset role;

-- Clean up so later checks see the same data as before.
delete from public.workouts where id in ('cccccccc-0000-0000-0000-0000000000f1', 'cccccccc-0000-0000-0000-0000000000f2');
delete from public.push_subscriptions;
