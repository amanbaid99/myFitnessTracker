-- Rest timer alerts. Runs inside rls.sql (users 1 and 2, user 1's routine
-- 'Push' and exercise exist).

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select public.save_push_subscription('https://push.example.com/rest', 'p256-r', 'auth-r', 20);
insert into public.workouts (id, routine_id)
  values ('cccccccc-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-000000000001');

insert into public.rest_alerts (workout_id, fire_at)
  values ('cccccccc-0000-0000-0000-0000000000a1', now() + interval '90 seconds');
insert into public.rest_alerts (workout_id, fire_at)
  values ('cccccccc-0000-0000-0000-0000000000a1', now() + interval '60 seconds')
  on conflict (user_id) do update set fire_at = excluded.fire_at, updated_at = now();
select pg_temp.expect(
  (select count(*) from public.rest_alerts) = 1,
  'one rest alert per person, replaced on change');
select pg_temp.expect_error(
  $$insert into public.rest_alerts (workout_id, fire_at) values ('cccccccc-0000-0000-0000-0000000000a1', now() + interval '3 hours')
    on conflict (user_id) do update set fire_at = excluded.fire_at$$,
  'rest alerts stay within 2 hours');
select pg_temp.expect_error($$select * from public.take_due_rest_alerts()$$, 'users cannot take due rest alerts');
select pg_temp.expect_error($$select public.call_rest_alerts()$$, 'users cannot call the rest alert job');

-- Another user cannot see it, aim one at someone else's workout, or delete it.
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect((select count(*) from public.rest_alerts) = 0, 'other users see no rest alerts');
select pg_temp.expect_error(
  $$insert into public.rest_alerts (workout_id, fire_at) values ('cccccccc-0000-0000-0000-0000000000a1', now())$$,
  'rest alerts only for your own workout');
delete from public.rest_alerts;
reset role;
select pg_temp.expect((select count(*) from public.rest_alerts) = 1, 'other users cannot delete rest alerts');

-- Due alerts (as the table owner, standing in for the service role).
select pg_temp.expect(
  (select count(*) from public.take_due_rest_alerts()) = 0 and (select count(*) from public.rest_alerts) = 1,
  'an alert that is not due yet stays');
update public.rest_alerts set fire_at = now() - interval '1 second';
create temp table taken as select * from public.take_due_rest_alerts();
select pg_temp.expect(
  (select count(*) from taken) = 1 and (select routine_name from taken) = 'Push'
  and (select count(*) from public.rest_alerts) = 0,
  'a due alert is returned once per device and removed');
drop table taken;
insert into public.rest_alerts (user_id, workout_id, fire_at)
  values ('11111111-1111-1111-1111-111111111111', 'cccccccc-0000-0000-0000-0000000000a1', now() - interval '5 minutes');
create temp table taken as select * from public.take_due_rest_alerts();
select pg_temp.expect(
  (select count(*) from taken) = 0 and (select count(*) from public.rest_alerts) = 0,
  'an alert over 2 minutes late is dropped without a push');
drop table taken;
insert into public.rest_alerts (user_id, workout_id, fire_at)
  values ('11111111-1111-1111-1111-111111111111', 'cccccccc-0000-0000-0000-0000000000a1', now());
update public.workouts set ended_at = now() where id = 'cccccccc-0000-0000-0000-0000000000a1';
select pg_temp.expect(
  (select count(*) from public.take_due_rest_alerts()) = 0,
  'no rest alert for a finished workout');

-- Clean up so later checks see the same data as before.
delete from public.rest_alerts;
delete from public.workouts where id = 'cccccccc-0000-0000-0000-0000000000a1';
delete from public.push_subscriptions;
