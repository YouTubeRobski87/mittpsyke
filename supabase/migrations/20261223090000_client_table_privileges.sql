-- Tabelladministration hör till migrationsrollen. Behåll radbehörigheter och RLS.
do $$
declare
    t record;
    client name;
begin
    for t in
        select c.oid, c.relname from pg_catalog.pg_class c
        where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
          and not exists (select from pg_catalog.pg_depend d
              where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
        order by c.oid
    loop
        execute format('revoke truncate, trigger, references on table public.%I from public, anon, authenticated, service_role', t.relname);
        foreach client in array array['anon','authenticated','service_role'] loop
            if has_table_privilege(client, t.oid, 'TRUNCATE,TRIGGER,REFERENCES')
                or has_any_column_privilege(client, t.oid, 'REFERENCES') then
                raise exception 'Unexpected administrative grant on % for %', t.relname, client;
            end if;
        end loop;
    end loop;
end $$;
