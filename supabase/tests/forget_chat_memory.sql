-- Kör endast i en isolerad testdatabas efter båda minnesmigrationerna.
begin;
insert into auth.users(id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.user_memories(user_id, content) select id, 'syntetiskt' from auth.users
where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
do $$ begin
    assert not has_function_privilege('anon','public.forget_chat_memory(uuid)','EXECUTE');
    assert not has_function_privilege('service_role','public.forget_chat_memory(uuid)','EXECUTE');
    assert not has_table_privilege('authenticated','private.chat_memory_stops','DELETE');
end $$;

-- Avbruten radering ska rulla tillbaka även spärren.
create function pg_temp.block_delete() returns trigger language plpgsql as $$
begin return null; end $$;
create trigger test_block_delete before delete on public.user_memories
for each row execute function pg_temp.block_delete();
set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $$ begin
    assert (select count(*) = 1 from public.user_memories);
    begin
        perform public.forget_chat_memory('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
        assert false;
    exception when insufficient_privilege then null;
    end;
    begin
        perform public.forget_chat_memory(auth.uid());
        assert false;
    exception when raise_exception then
        assert sqlerrm = 'Memory deletion incomplete';
    end;
    assert not public.chat_memory_stopped();
end $$;
reset role;
drop trigger test_block_delete on public.user_memories;
set local role authenticated;
do $$ begin
    assert public.forget_chat_memory(auth.uid());
    assert public.forget_chat_memory(auth.uid());
    assert public.chat_memory_stopped();
    insert into public.user_memories(user_id, content) values(auth.uid(), 'försenat svar');
    assert not exists (select from public.user_memories);
end $$;
set local request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
do $$ begin
    assert not public.chat_memory_stopped();
    assert (select count(*) = 1 from public.user_memories);
    delete from public.user_memories where user_id = auth.uid();
    assert public.forget_chat_memory(auth.uid());
end $$;
reset role;
delete from auth.users where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $$ begin
    assert not exists (select from private.chat_memory_stops where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    assert exists (select from private.chat_memory_stops where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
end $$;
rollback;
