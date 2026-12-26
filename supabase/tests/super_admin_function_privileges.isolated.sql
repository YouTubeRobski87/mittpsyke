-- Isolerat test av migrationen 20261226112843 mot en tom, lokal PostgreSQL.
-- Körs av scripts/test-super-admin-privileges.sh. Syntetiska konton, inga riktiga data.
--
-- Bygger upp den del av produktionsschemat som funktionen och dess beroenden
-- använder, med samma rättigheter som i produktion 2026-12-26, och kontrollerar
-- beteendet före och efter migrationen samt efter återställningen.
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

do $$ begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, is_super_admin boolean);
-- Som i Supabase: auth.uid() läser JWT:ns sub.
create function auth.uid() returns uuid language sql stable as
	$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;

-- Exakt definition från produktionen.
create function public.current_user_is_super_admin()
returns boolean language sql security definer set search_path to '' as $function$
	select exists (
		select 1
		from auth.users
		where auth.users.id = auth.uid()
			and auth.users.is_super_admin = true
	);
$function$;
revoke execute on function public.current_user_is_super_admin() from public;
grant execute on function public.current_user_is_super_admin() to anon, authenticated, service_role;

-- Beroende: radar-tabellerna och deras policyer (som i produktionen).
create table public.radar_findings (id int primary key, title text);
alter table public.radar_findings enable row level security;
grant select, update on public.radar_findings to authenticated;
grant select on public.radar_findings to anon;
grant all on public.radar_findings to service_role;
create policy radar_findings_admin_select on public.radar_findings for select to authenticated
	using ((select public.current_user_is_super_admin()));
create policy radar_findings_admin_update on public.radar_findings for update to authenticated
	using ((select public.current_user_is_super_admin()))
	with check ((select public.current_user_is_super_admin()));

create table public.radar_sources (id int primary key);
create table public.radar_runs (id int primary key);
alter table public.radar_sources enable row level security;
alter table public.radar_runs enable row level security;
grant select on public.radar_sources, public.radar_runs to authenticated;
create policy radar_sources_admin_select on public.radar_sources for select to authenticated
	using ((select public.current_user_is_super_admin()));
create policy radar_runs_admin_select on public.radar_runs for select to authenticated
	using ((select public.current_user_is_super_admin()));
insert into public.radar_sources values (1);
insert into public.radar_runs values (1);

insert into auth.users values
	('00000000-0000-4000-8000-0000000000a1', true),   -- syntetisk administratör
	('00000000-0000-4000-8000-0000000000b2', false);  -- syntetisk vanlig användare
insert into public.radar_findings values (1, 'syntetiskt fynd'), (2, 'syntetiskt fynd 2');

-- Kör en fråga som en viss roll och användare. Returnerar 'error:<kod>' vid fel.
create function pg_temp.as_role(target_role text, sub text, query text) returns text language plpgsql as $$
declare result text;
begin
	perform set_config('request.jwt.claim.sub', coalesce(sub, ''), true);
	perform set_config('role', target_role, true);
	begin
		execute query into result;
	exception when others then
		result := 'error:' || sqlstate;
	end;
	perform set_config('role', 'none', true);
	return result;
end $$;

create function pg_temp.expect(actual text, expected text, label text) returns void language plpgsql as $$
begin
	if actual is distinct from expected then
		raise exception 'FEL: % – väntade %, fick %', label, expected, actual;
	end if;
	raise notice 'ok: %', label;
end $$;

-- ACL före migrationen, för att kontrollera att återställningen ger exakt samma.
-- Jämförs som sorterad mängd, eftersom ordningen i ACL:en kan skilja.
create temp table acl_fore as select (select array_agg(item::text order by item::text) from pg_proc, unnest(proacl) item where oid = 'public.current_user_is_super_admin()'::regprocedure)::text as acl;

-- Före migrationen: anon kan anropa funktionen (reproduktion av fyndet).
select pg_temp.expect(pg_temp.as_role('anon', null, 'select public.current_user_is_super_admin()::text'), 'false', 'före: anon kan anropa och får false');

\i supabase/migrations/20261226112843_revoke_anon_super_admin_check.sql

-- Efter migrationen.
select pg_temp.expect(pg_temp.as_role('anon', null, 'select public.current_user_is_super_admin()::text'), 'error:42501', 'efter: anon nekas');
select pg_temp.expect(pg_temp.as_role('anon', null, 'select count(*)::text from public.radar_findings'), '0', 'efter: anon läser radar utan fel och ser inget');
select pg_temp.expect(pg_temp.as_role('authenticated', '00000000-0000-4000-8000-0000000000b2', 'select public.current_user_is_super_admin()::text'), 'false', 'efter: vanlig inloggad får false');
select pg_temp.expect(pg_temp.as_role('authenticated', '00000000-0000-4000-8000-0000000000b2', 'select count(*)::text from public.radar_findings'), '0', 'efter: vanlig inloggad ser inga radarfynd');
select pg_temp.expect(pg_temp.as_role('authenticated', '00000000-0000-4000-8000-0000000000a1', 'select public.current_user_is_super_admin()::text'), 'true', 'efter: administratör får true');
select pg_temp.expect(pg_temp.as_role('authenticated', '00000000-0000-4000-8000-0000000000a1', 'select count(*)::text from public.radar_findings'), '2', 'efter: administratör ser radarfynden');
select pg_temp.expect(pg_temp.as_role('authenticated', '00000000-0000-4000-8000-0000000000a1', 'with u as (update public.radar_findings set title = title where id = 1 returning 1) select count(*)::text from u'), '1', 'efter: administratör kan uppdatera');
select pg_temp.expect(pg_temp.as_role('authenticated', '00000000-0000-4000-8000-0000000000a1', 'select ((select count(*) from public.radar_sources) + (select count(*) from public.radar_runs))::text'), '2', 'efter: administratör läser radar_sources och radar_runs');
select pg_temp.expect(pg_temp.as_role('authenticated', '00000000-0000-4000-8000-0000000000b2', 'select ((select count(*) from public.radar_sources) + (select count(*) from public.radar_runs))::text'), '0', 'efter: vanlig inloggad ser inga radarkällor eller körningar');
select pg_temp.expect(pg_temp.as_role('service_role', null, 'select public.current_user_is_super_admin()::text'), 'false', 'efter: service_role kan anropa');
select pg_temp.expect((select count(*)::text from public.radar_findings), '2', 'efter: inga data ändrade');

-- Migrationen går att köra igen utan fel.
\i supabase/migrations/20261226112843_revoke_anon_super_admin_check.sql
select pg_temp.expect(pg_temp.as_role('anon', null, 'select public.current_user_is_super_admin()::text'), 'error:42501', 'upprepad körning: anon nekas fortfarande');

-- Kontrollfrågan för produktion ger förväntat resultat.
select pg_temp.expect((select concat_ws(',', anon_far_anropa, inloggad_far_anropa, service_far_anropa, nagon_definer_oppen_for_anon) from (
	select
		has_function_privilege('anon', 'public.current_user_is_super_admin()', 'execute') as anon_far_anropa,
		has_function_privilege('authenticated', 'public.current_user_is_super_admin()', 'execute') as inloggad_far_anropa,
		has_function_privilege('service_role', 'public.current_user_is_super_admin()', 'execute') as service_far_anropa,
		exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
			where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')) as nagon_definer_oppen_for_anon
) k), 'f,t,t,f', 'kontrollfrågan: f, t, t, f');

-- Återställningen ger tillbaka exakt den borttagna rättigheten.
\i supabase/rollback/20261226112843_revoke_anon_super_admin_check.sql
select pg_temp.expect(pg_temp.as_role('anon', null, 'select public.current_user_is_super_admin()::text'), 'false', 'återställning: anon kan anropa igen');
select pg_temp.expect(pg_temp.as_role('authenticated', '00000000-0000-4000-8000-0000000000a1', 'select public.current_user_is_super_admin()::text'), 'true', 'återställning: administratören opåverkad');
select pg_temp.expect((select array_agg(item::text order by item::text) from pg_proc, unnest(proacl) item where oid = 'public.current_user_is_super_admin()'::regprocedure)::text, (select acl from acl_fore), 'återställning: ACL exakt som före migrationen');

\echo 'ALLA KONTROLLER GODKÄNDA'
