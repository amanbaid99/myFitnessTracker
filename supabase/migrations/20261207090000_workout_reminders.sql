-- Workout reminders by Web Push (Aman, 7 Dec 2026). A device that turns
-- reminders on saves its push subscription here. Every 5 minutes pg_cron
-- calls the workout-reminders Edge Function, which asks due_workout_reminders()
-- for open workouts with no new set for the device's chosen minutes, sends
-- a push and records it so each reminder goes out once.
--
-- Two reminders per quiet spell: after N minutes, then after 3 x N. Logging
-- a set starts a new spell. Workouts started more than 12 hours ago are left
-- alone.
--
-- pg_cron, pg_net and Vault exist only on the hosted project. Local test
-- databases skip the scheduling part.

-- One row per device (browser push endpoint). Writes go through
-- save_push_subscription so a device that changes hands moves to its new
-- owner instead of failing on the unique endpoint.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) <= 2048),
  p256dh text not null check (length(p256dh) between 1 and 200),
  auth text not null check (length(auth) between 1 and 100),
  idle_minutes smallint not null default 20 check (idle_minutes between 5 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "Own subscriptions: read" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy "Own subscriptions: delete" on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());
revoke all on public.push_subscriptions from anon;
revoke insert, update on public.push_subscriptions from authenticated;

-- Reminders already sent: one per device, workout, quiet spell and stage.
create table public.workout_reminders (
  subscription_id uuid not null references public.push_subscriptions on delete cascade,
  workout_id uuid not null references public.workouts on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  active_at timestamptz not null,            -- the last activity this reminder was about
  stage smallint not null check (stage in (1, 2)),
  sent_at timestamptz not null default now(),
  primary key (subscription_id, workout_id, active_at, stage)
);
create index workout_reminders_workout_idx on public.workout_reminders (workout_id);

alter table public.workout_reminders enable row level security;
create policy "Own reminders: read" on public.workout_reminders
  for select to authenticated using (user_id = auth.uid());
revoke all on public.workout_reminders from anon;
revoke insert, update, delete on public.workout_reminders from authenticated;

-- Saves this device for the signed-in user, replacing any earlier owner.
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_idle_minutes int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not signed in'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> v_user;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, idle_minutes)
  values (v_user, p_endpoint, p_p256dh, p_auth, p_idle_minutes)
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth,
        idle_minutes = excluded.idle_minutes, updated_at = now();
end;
$$;
revoke execute on function public.save_push_subscription(text, text, text, int) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, int) to authenticated;

-- Reminders due now, for the Edge Function (service role only).
create or replace function public.due_workout_reminders()
returns table (
  subscription_id uuid, endpoint text, p256dh text, auth text, user_id uuid,
  workout_id uuid, routine_name text, active_at timestamptz, stage smallint, idle_minutes smallint)
language sql
stable
security definer
set search_path = ''
as $$
  with open_workouts as (
    select w.id, w.user_id, w.routine_id,
           greatest(w.started_at, coalesce(
             (select max(s.logged_at) from public.sets s where s.workout_id = w.id and s.deleted_at is null),
             w.started_at)) as active_at
    from public.workouts w
    where w.ended_at is null and w.source = 'app' and w.started_at > now() - interval '12 hours'
  ), due as (
    select p.id as subscription_id, p.endpoint, p.p256dh, p.auth, o.user_id, o.id as workout_id,
           o.routine_id, o.active_at, p.idle_minutes,
           case when now() - o.active_at >= make_interval(mins => p.idle_minutes * 3) then 2::smallint
                when now() - o.active_at >= make_interval(mins => p.idle_minutes::int) then 1::smallint
           end as stage
    from open_workouts o
    join public.push_subscriptions p on p.user_id = o.user_id
  )
  select d.subscription_id, d.endpoint, d.p256dh, d.auth, d.user_id, d.workout_id,
         r.name, d.active_at, d.stage, d.idle_minutes
  from due d
  left join public.routines r on r.id = d.routine_id
  where d.stage is not null
    and not exists (
      select 1 from public.workout_reminders wr
      where wr.subscription_id = d.subscription_id and wr.workout_id = d.workout_id
        and wr.active_at = d.active_at and wr.stage >= d.stage)
$$;
revoke execute on function public.due_workout_reminders() from public, anon, authenticated;

-- The function's way to read the cron secret: service role only.
create or replace function public.workout_reminders_secret()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return (select decrypted_secret from vault.decrypted_secrets where name = 'workout_reminders_secret');
end;
$$;
revoke execute on function public.workout_reminders_secret() from public, anon, authenticated;

-- What pg_cron runs: calls the Edge Function with the secret from Vault.
create or replace function public.call_workout_reminders()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'workout_reminders_secret';
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://qoeyskhsjvlolbvlvypm.supabase.co/functions/v1/workout-reminders',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
    timeout_milliseconds := 10000
  );
end;
$$;
revoke execute on function public.call_workout_reminders() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.due_workout_reminders() to service_role;
    grant execute on function public.workout_reminders_secret() to service_role;
    grant select, insert, delete on public.workout_reminders to service_role;
    grant select, delete on public.push_subscriptions to service_role;
  end if;
  if to_regnamespace('vault') is null or to_regnamespace('net') is null
     or not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'Vault, pg_net or pg_cron not available: workout reminders are not scheduled';
    return;
  end if;
  if not exists (select 1 from vault.secrets where name = 'workout_reminders_secret') then
    -- Two random UUIDs: 64 hex characters, about 244 random bits.
    perform vault.create_secret(
      replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
      'workout_reminders_secret',
      'Shared secret between pg_cron and the workout-reminders function');
  end if;
  begin
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('workout-reminders', '*/5 * * * *', 'select public.call_workout_reminders()');
  exception when others then
    -- Never block a deploy on scheduling; check cron.job after the release.
    raise warning 'Could not schedule workout reminders: %', sqlerrm;
  end;
end;
$$;
