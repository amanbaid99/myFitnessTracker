-- Daily nudge (Aman, 24 Dec 2026): a short push at 8 am phone time naming
-- the next day in the plan, on by default for devices that already get
-- workout reminders, and switched off per device in Settings.
--
-- Skipped that day when a workout was already started today, one is open,
-- or this week's workout goal is already met. Sent at most once per device
-- per local day, between 8:00 and 10:59 so a missed cron run still sends it
-- but never late in the day.

-- The phone's time zone (sent by the app) and the on/off choice, per device.
alter table public.push_subscriptions
  add column time_zone text check (time_zone is null or length(time_zone) between 1 and 64),
  add column daily_nudge boolean not null default true;

-- Updates this device's time zone and/or nudge choice; null leaves a value as it is.
create or replace function public.update_push_preferences(
  p_endpoint text, p_time_zone text default null, p_daily_nudge boolean default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not signed in'; end if;
  if p_time_zone is not null and not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then
    raise exception 'unknown time zone';
  end if;
  update public.push_subscriptions
     set time_zone = coalesce(p_time_zone, time_zone),
         daily_nudge = coalesce(p_daily_nudge, daily_nudge),
         updated_at = now()
   where endpoint = p_endpoint and user_id = v_user;
end;
$$;
revoke execute on function public.update_push_preferences(text, text, boolean) from public, anon;
grant execute on function public.update_push_preferences(text, text, boolean) to authenticated;

-- Nudges already sent: one per device and local day.
create table public.daily_nudges (
  subscription_id uuid not null references public.push_subscriptions on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  local_day date not null,
  sent_at timestamptz not null default now(),
  primary key (subscription_id, local_day)
);
create index daily_nudges_user_idx on public.daily_nudges (user_id);

alter table public.daily_nudges enable row level security;
create policy "Own nudges: read" on public.daily_nudges
  for select to authenticated using (user_id = auth.uid());
revoke all on public.daily_nudges from anon;
revoke insert, update, delete on public.daily_nudges from authenticated;

-- Nudges due now, for the Edge Function (service role only). The next day
-- follows the app's rotation (lib/rotation.ts): the regular day after the
-- latest workout that counts for the rotation, else the first regular day.
create or replace function public.due_daily_nudges()
returns table (
  subscription_id uuid, endpoint text, p256dh text, auth text, user_id uuid,
  local_day date, name text, routine_name text, exercise_count int)
language sql
stable
security definer
set search_path = ''
as $$
  with devices as (
    select p.*, (now() at time zone p.time_zone) as local_now
    from public.push_subscriptions p
    where p.daily_nudge and p.time_zone is not null
  ), due as (
    select d.*, d.local_now::date as day
    from devices d
    where extract(hour from d.local_now) between 8 and 10
      and not exists (
        select 1 from public.daily_nudges n
        where n.subscription_id = d.id and n.local_day = d.local_now::date)
      -- Already trained today, or a workout is open.
      and not exists (
        select 1 from public.workouts w
        where w.user_id = d.user_id and w.source = 'app' and w.cancelled_at is null
          and ((w.started_at at time zone d.time_zone)::date = d.local_now::date
               or (w.ended_at is null and w.started_at > now() - interval '12 hours')))
      -- This week's goal already met (weeks run Monday to Sunday, India
      -- time, like the weekly target and reports).
      and coalesce((
        select count(*) from public.workouts w
        where w.user_id = d.user_id and w.source = 'app' and w.cancelled_at is null
          and w.ended_at is not null
          and (w.started_at at time zone 'Asia/Kolkata')::date
              >= date_trunc('week', now() at time zone 'Asia/Kolkata')::date
      ) < coalesce(
        (select t.target from public.weekly_targets t
          where t.user_id = d.user_id
            and t.week_start = date_trunc('week', now() at time zone 'Asia/Kolkata')::date),
        (select pl.days_per_week from public.plans pl where pl.user_id = d.user_id and pl.is_active)
      ), true)
  ), regular as (
    select r.id, r.name, pl.user_id,
           row_number() over (partition by pl.user_id order by r.sort_order, r.id) as pos,
           count(*) over (partition by pl.user_id) as total
    from public.plans pl
    join public.routines r on r.plan_id = pl.id and not r.is_optional
    where pl.is_active and pl.user_id in (select user_id from due)
  ), latest as (
    select distinct on (w.user_id) w.user_id, g.pos, g.total
    from public.workouts w
    join regular g on g.id = w.routine_id and g.user_id = w.user_id
    where w.counts_for_rotation and w.cancelled_at is null and w.source <> 'sheet_import'
    order by w.user_id, w.started_at desc
  ), next_day as (
    select g.user_id, g.id, g.name
    from regular g
    left join latest l on l.user_id = g.user_id
    where g.pos = coalesce(l.pos % l.total + 1, 1)
  )
  select d.id, d.endpoint, d.p256dh, d.auth, d.user_id, d.day,
         nullif(trim(pr.name), ''), nd.name,
         (select count(*)::int from public.routine_exercises re where re.routine_id = nd.id)
  from due d
  left join public.profiles pr on pr.id = d.user_id
  left join next_day nd on nd.user_id = d.user_id
$$;
revoke execute on function public.due_daily_nudges() from public, anon, authenticated;

-- What pg_cron runs every 15 minutes: calls the Edge Function only when a
-- device may be in its 8 am window, so most runs cost nothing.
create or replace function public.call_daily_nudges()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  if not exists (
    select 1 from public.push_subscriptions p
    where p.daily_nudge and p.time_zone is not null
      and extract(hour from now() at time zone p.time_zone) between 8 and 10) then
    return;
  end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'workout_reminders_secret';
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://qoeyskhsjvlolbvlvypm.supabase.co/functions/v1/workout-reminders',
    body := '{"kind":"nudge"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
    timeout_milliseconds := 10000
  );
end;
$$;
revoke execute on function public.call_daily_nudges() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.due_daily_nudges() to service_role;
    grant select, insert on public.daily_nudges to service_role;
  end if;
  if to_regnamespace('cron') is null or to_regnamespace('net') is null or to_regnamespace('vault') is null then
    raise notice 'pg_cron, pg_net or Vault not available: daily nudges are not scheduled';
    return;
  end if;
  begin
    perform cron.schedule('daily-nudges', '*/15 * * * *', 'select public.call_daily_nudges()');
  exception when others then
    -- Never block a deploy on scheduling; check cron.job after the release.
    raise warning 'Could not schedule daily nudges: %', sqlerrm;
  end;
end;
$$;
