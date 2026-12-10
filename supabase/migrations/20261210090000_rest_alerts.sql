-- Rest timer alerts by Web Push (Aman, 10 Dec 2026). With the phone locked
-- or another app open, the workout page is paused and cannot beep when rest
-- ends. The logger saves when the running rest ends (one row per person,
-- replaced on every change, deleted when rest is skipped, paused or over).
-- Every 10 seconds pg_cron checks for a due row and, only then, calls the
-- workout-reminders Edge Function, which takes the due rows and sends a push
-- with the phone's notification sound to the person's devices.
--
-- pg_cron, pg_net and Vault exist only on the hosted project. Local test
-- databases skip the scheduling part.

create table public.rest_alerts (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  workout_id uuid not null references public.workouts on delete cascade,
  fire_at timestamptz not null,
  updated_at timestamptz not null default now()
);
create index rest_alerts_fire_at_idx on public.rest_alerts (fire_at);

alter table public.rest_alerts enable row level security;
create policy "Own rest alerts: read" on public.rest_alerts
  for select to authenticated using (user_id = auth.uid());
create policy "Own rest alerts: delete" on public.rest_alerts
  for delete to authenticated using (user_id = auth.uid());
-- Only for the person's own open workout, and at most 2 hours ahead.
create policy "Own rest alerts: add" on public.rest_alerts
  for insert to authenticated with check (
    user_id = auth.uid()
    and fire_at < now() + interval '2 hours'
    and exists (select 1 from public.workouts w
                where w.id = workout_id and w.user_id = auth.uid() and w.ended_at is null));
create policy "Own rest alerts: change" on public.rest_alerts
  for update to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid()
    and fire_at < now() + interval '2 hours'
    and exists (select 1 from public.workouts w
                where w.id = workout_id and w.user_id = auth.uid() and w.ended_at is null));
revoke all on public.rest_alerts from anon;

-- Takes the due alerts (deleting them, so each is sent once) and returns one
-- row per device to push to. Alerts over 2 minutes late, or for a workout
-- that has ended, are dropped without a push. Service role only.
create or replace function public.take_due_rest_alerts()
returns table (subscription_id uuid, endpoint text, p256dh text, auth text,
               workout_id uuid, routine_name text)
language sql
volatile
security definer
set search_path = ''
as $$
  with taken as (
    delete from public.rest_alerts a
    where a.fire_at <= now()
    returning a.user_id, a.workout_id, a.fire_at
  )
  select p.id, p.endpoint, p.p256dh, p.auth, t.workout_id, r.name
  from taken t
  join public.workouts w on w.id = t.workout_id and w.ended_at is null
  join public.push_subscriptions p on p.user_id = t.user_id
  left join public.routines r on r.id = w.routine_id
  where t.fire_at > now() - interval '2 minutes'
$$;
revoke execute on function public.take_due_rest_alerts() from public, anon, authenticated;

-- What pg_cron runs every 10 seconds: calls the Edge Function only when an
-- alert is due, so a quiet gym costs nothing.
create or replace function public.call_rest_alerts()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  if not exists (select 1 from public.rest_alerts where fire_at <= now()) then return; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'workout_reminders_secret';
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://qoeyskhsjvlolbvlvypm.supabase.co/functions/v1/workout-reminders',
    body := '{"kind":"rest"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
    timeout_milliseconds := 10000
  );
end;
$$;
revoke execute on function public.call_rest_alerts() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.take_due_rest_alerts() to service_role;
  end if;
  if to_regnamespace('cron') is null or to_regnamespace('net') is null or to_regnamespace('vault') is null then
    raise notice 'pg_cron, pg_net or Vault not available: rest alerts are not scheduled';
    return;
  end if;
  begin
    perform cron.schedule('rest-alerts', '10 seconds', 'select public.call_rest_alerts()');
  exception when others then
    -- Never block a deploy on scheduling; check cron.job after the release.
    raise warning 'Could not schedule rest alerts: %', sqlerrm;
  end;
end;
$$;
