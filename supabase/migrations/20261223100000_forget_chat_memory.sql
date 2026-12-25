-- En spärr utan innehåll. Den ligger kvar vid nya samtal och nytt AI-samtycke.
-- Endast ägaren av funktionerna arbetar direkt mot den privata tabellen.
create schema if not exists private;
create table private.chat_memory_stops (
    user_id uuid primary key references auth.users(id) on delete cascade
);
alter table private.chat_memory_stops enable row level security;
revoke all on private.chat_memory_stops from public, anon, authenticated, service_role;

create function public.chat_memory_stopped()
returns boolean language sql stable security definer set search_path = ''
as $$
    select auth.uid() is null or exists (
        select from private.chat_memory_stops where user_id = auth.uid()
    );
$$;
revoke all on function public.chat_memory_stopped() from public, anon, service_role;
grant execute on function public.chat_memory_stopped() to authenticated;

-- Lås per konto även för äldre appversioner och svar som redan är på väg.
-- Ingen väntande skrivning får passera en slutförd radering.
create function private.guard_chat_memory()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
    if auth.uid() is not null and auth.uid() is distinct from new.user_id then
        raise insufficient_privilege using message = 'Account mismatch';
    end if;
    if current_setting('transaction_isolation') not in ('read committed', 'read uncommitted') then
        raise exception 'Unsupported memory transaction isolation';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 244));
    if exists (select from private.chat_memory_stops where user_id = new.user_id) then
        return null;
    end if;
    return new;
end;
$$;
revoke all on function private.guard_chat_memory() from public, anon, authenticated, service_role;
create trigger guard_chat_memory before insert or update on public.user_memories
    for each row execute function private.guard_chat_memory();

-- Förväntad identitet förhindrar att ett kontobyte raderar fel kontos minne.
-- Radering ska fungera också efter att samtycke har återkallats.
create function public.forget_chat_memory(expected_owner uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
    owner_id uuid := auth.uid();
begin
    if owner_id is null or owner_id is distinct from expected_owner then
        raise insufficient_privilege using message = 'Account mismatch';
    end if;
    if current_setting('transaction_isolation') not in ('read committed', 'read uncommitted') then
        raise exception 'Unsupported memory transaction isolation';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 244));
    insert into private.chat_memory_stops(user_id) values(owner_id) on conflict do nothing;
    delete from public.user_memories where user_id = owner_id;
    if exists (select from public.user_memories where user_id = owner_id) then
        raise exception 'Memory deletion incomplete';
    end if;
    return true;
end;
$$;
revoke all on function public.forget_chat_memory(uuid) from public, anon, service_role;
grant execute on function public.forget_chat_memory(uuid) to authenticated;
