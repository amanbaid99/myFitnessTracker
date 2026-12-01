-- Drop sets count towards volume only.
reset role;
insert into auth.users(id) values('99999999-0000-4000-8000-000000000101');
set role authenticated;
set request.jwt.claim.sub='99999999-0000-4000-8000-000000000101';
insert into public.exercises(id,name,equipment) values('99999999-0000-4000-8000-000000000102','Drop bench','barbell');
insert into public.workouts(id,started_at) values('99999999-0000-4000-8000-000000000103',now()-interval '1 hour');
insert into public.sets(id,workout_id,exercise_id,set_no,set_type,weight_kg,reps) values
 ('99999999-0000-4000-8000-000000000104','99999999-0000-4000-8000-000000000103','99999999-0000-4000-8000-000000000102',1,'working',100,5),
 ('99999999-0000-4000-8000-000000000105','99999999-0000-4000-8000-000000000103','99999999-0000-4000-8000-000000000102',1,'drop',80,20),
 ('99999999-0000-4000-8000-000000000106','99999999-0000-4000-8000-000000000103','99999999-0000-4000-8000-000000000102',1,'warmup',50,10);
update public.workouts set ended_at=now() where id='99999999-0000-4000-8000-000000000103';
select pg_temp.expect((select volume_kg=2100 and eligible_sets=2 from public.weekly_exercise_volume where exercise_id='99999999-0000-4000-8000-000000000102'),'weekly volume counts working and drop sets, not warm-ups');
select pg_temp.expect((select set_id='99999999-0000-4000-8000-000000000104' from public.exercise_prs where exercise_id='99999999-0000-4000-8000-000000000102'),'a drop set never becomes the PR');
select pg_temp.expect((select working_sets=1 from public.exercise_session_best where exercise_id='99999999-0000-4000-8000-000000000102'),'session bests read working sets only');
select pg_temp.expect((select count(*)=0 from public.working_sets where set_type::text='drop'),'working_sets stays working-only');
select pg_temp.expect((select public.correct_set('99999999-0000-4000-8000-000000000105',75,0,20)) is not null,'a drop set can be corrected');
select pg_temp.expect((select set_type::text='drop' from public.sets where exercise_id='99999999-0000-4000-8000-000000000102' and deleted_at is null and weight_kg=75),'a corrected drop set stays a drop set');
set request.jwt.claim.sub='22222222-2222-2222-2222-222222222222';
select pg_temp.expect((select count(*)=0 from public.volume_sets where exercise_id='99999999-0000-4000-8000-000000000102'),'another user cannot see drop sets');
reset role;
set role anon;
select pg_temp.expect_error($$select count(*) from public.volume_sets$$,'anon cannot read volume sets');
reset role;
