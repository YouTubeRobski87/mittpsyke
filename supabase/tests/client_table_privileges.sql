-- Kör endast i en isolerad testdatabas med Supabase-roller.
\set ON_ERROR_STOP on
begin;
create table public.grant_fixture(id int, owner_id uuid);
alter table public.grant_fixture enable row level security;
create policy own_rows on public.grant_fixture for select using (owner_id = auth.uid() or owner_id is null);
insert into public.grant_fixture values
 (0,null),(1,'00000000-0000-4000-8000-000000000001'),(2,'00000000-0000-4000-8000-000000000002');
grant all on public.grant_fixture to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
\ir ../migrations/20261223090000_client_table_privileges.sql
\ir ../migrations/20261223090000_client_table_privileges.sql
create table public.grant_future(id int);
do $$
declare
    roles name[] := array['anon', 'authenticated', 'service_role'];
    client name;
begin
    foreach client in array roles loop
        assert has_table_privilege(client, 'public.grant_future', 'SELECT');
        assert not has_table_privilege(client, 'public.grant_future', 'TRUNCATE,TRIGGER,REFERENCES');
        if current_setting('server_version_num')::integer >= 170000 then
            assert not has_table_privilege(client, 'public.grant_future', 'MAINTAIN');
            assert not has_table_privilege(client, 'public.grant_fixture', 'MAINTAIN');
        end if;
    end loop;
end $$;
set local role anon;
do $$begin
 assert (select array_agg(id) from public.grant_fixture) = array[0];
 assert not has_table_privilege('public.grant_fixture','TRUNCATE,TRIGGER,REFERENCES');
end$$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$begin
 assert (select array_agg(id order by id) from public.grant_fixture) = array[0,1];
 assert not has_table_privilege('public.grant_fixture','TRUNCATE,TRIGGER,REFERENCES');
end$$;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$begin
 assert (select array_agg(id order by id) from public.grant_fixture) = array[0,2];
end$$;
set local role service_role;
do $$begin
 assert (select count(*) from public.grant_fixture) = 3;
 assert not has_table_privilege('public.grant_fixture','TRUNCATE,TRIGGER,REFERENCES');
end$$;
rollback;
