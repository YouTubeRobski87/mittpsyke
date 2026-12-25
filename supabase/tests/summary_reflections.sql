-- Kör med psql -v ON_ERROR_STOP=1 i lokal testdatabas efter migrationen.
begin;
insert into auth.users (id, is_anonymous, raw_user_meta_data)
select id, false, '{"health_data_processing_consent":{"accepted":true,"type":"health_data_processing","policy_version":"2026-04-29","timestamp":"2026-01-01"}}'::jsonb
from (values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid), ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid)) as accounts(id);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}';
insert into public.period_summary_reflections values
(auth.uid(), '11111111-1111-4111-8111-111111111111', now(), current_date, current_date, 'A', 'AI', 'Fråga?');

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}';
do $$
begin
	if exists (select from public.period_summary_reflections) then raise exception 'cross read'; end if;
	update public.period_summary_reflections set content = 'B';
	if found then raise exception 'cross update'; end if;
	update public.period_summary_reflections set ai_summary = null, ai_question = null;
	if found then raise exception 'cross removal'; end if;
	delete from public.period_summary_reflections;
	if found then raise exception 'cross delete'; end if;
	begin
		insert into public.period_summary_reflections values
		('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', gen_random_uuid(), now(), current_date, current_date, 'B');
		raise exception 'cross insert';
	exception when insufficient_privilege then null;
	end;
end $$;

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}';
do $$
begin
	update public.period_summary_reflections set content = 'A2' where content = 'A';
	if not found then raise exception 'own update'; end if;
	begin
		update public.period_summary_reflections set ai_summary = 'Annat';
		raise exception 'changed context';
	exception when insufficient_privilege then null;
	end;
	update public.period_summary_reflections set ai_summary = null, ai_question = null
		where content = 'A2' and ai_summary = 'AI' and ai_question = 'Fråga?';
	if not found or not exists (select from public.period_summary_reflections where content = 'A2'
		and ai_summary is null and ai_question is null) then raise exception 'context removal'; end if;
	insert into public.period_summary_reflections values
	(auth.uid(), gen_random_uuid(), now(), current_date, current_date, 'A3', 'AI', null);
	begin
		update public.period_summary_reflections set summary_id = gen_random_uuid();
		raise exception 'changed identity';
	exception when insufficient_privilege then null;
	end;
end $$;

reset role;
update auth.users set raw_user_meta_data = '{}' where id = auth.uid();
set local role authenticated;
do $$
begin
	if exists (select from public.period_summary_reflections) then raise exception 'withdrawn'; end if;
end $$;
reset role;
set local role service_role;
do $$
begin
	if not exists (select from public.period_summary_reflections where ai_summary = 'AI') then raise exception 'export'; end if;
	if has_any_column_privilege('service_role', 'public.period_summary_reflections', 'UPDATE, INSERT')
		or has_table_privilege('service_role', 'public.period_summary_reflections', 'DELETE') then raise exception 'write'; end if;
end $$;
reset role;
delete from auth.users where id = auth.uid();
do $$
begin
	if exists (select from public.period_summary_reflections where user_id = auth.uid()) then raise exception 'cascade'; end if;
	if has_table_privilege('anon', 'public.period_summary_reflections', 'SELECT') then raise exception 'anon'; end if;
end $$;
rollback;
