-- Drop sets (Aman, 1 Dec): a lighter set straight after a working set.
-- They count towards weekly volume, but never towards PRs, 1RM, session
-- bests or "last time": working_sets, and every view built on it, stays
-- working-only. Drop sets share their parent set's set_no and sort after it
-- by logged_at, so no new column is needed.

alter type public.set_type add value if not exists 'drop';

-- Sets that count towards volume: working and drop. The comparison is on
-- text so this file can use the new value in the same transaction.
create or replace view public.volume_sets with (security_invoker = true) as
select s.id, s.user_id, s.workout_id, s.exercise_id, s.set_no, s.set_type,
       s.weight_kg, s.added_kg, s.reps, s.logged_at,
       (s.weight_kg + s.added_kg) as load_kg
from public.sets s
where s.set_type::text in ('working', 'drop') and s.deleted_at is null;

revoke all on public.volume_sets from public, anon;
grant select on public.volume_sets to authenticated;

-- Weekly volume now reads volume_sets. Same columns as before, so
-- weekly_muscle_volume and the report functions are unchanged.
create or replace view public.weekly_exercise_volume with (security_invoker = true) as
select w.user_id,date_trunc('week',w.started_at at time zone 'Asia/Kolkata')::date as week_start,
 e.id as exercise_id,e.name as exercise_name,
 sum(s.load_kg*s.reps) filter(where s.reps>0 and s.load_kg is not null and e.equipment::text not in('bodyweight','band') and e.tracking='reps') as volume_kg,
 count(*) filter(where s.reps>0 and s.load_kg is not null and e.equipment::text not in('bodyweight','band') and e.tracking='reps')::int as eligible_sets,
 count(*) filter(where not(coalesce(s.reps>0,false) and s.load_kg is not null and e.equipment::text not in('bodyweight','band') and e.tracking='reps'))::int as excluded_sets
from public.volume_sets s join public.workouts w on w.id=s.workout_id join public.exercises e on e.id=s.exercise_id
where w.source in ('app','sheet_import') and w.ended_at is not null and w.cancelled_at is null
group by w.user_id,date_trunc('week',w.started_at at time zone 'Asia/Kolkata')::date,e.id,e.name;
