-- Sparade chattar ska alltid försvinna med kontot.
--
-- supabase/chat_conversations.sql deklarerar conversations.user_id ->
-- auth.users med ON DELETE CASCADE, men tabellen i den hostade databasen
-- skapades tidigare utan den nyckeln ("create table if not exists" hoppade
-- över deklarationen). Ett konto som raderades utan att appen först tog bort
-- chattarna lämnade då samtal och meddelanden kvar utan ägare.
--
-- Den här migrationen lägger till nyckeln om den saknas, utan att röra några
-- rader. Finns rader utan giltig ägare läggs nyckeln till som NOT VALID: den
-- gäller då direkt för nya rader och för kontoraderingar, och valideras när
-- de gamla raderna har städats bort i ett separat, godkänt steg.
-- Indexen gör kaskaden och ägarfiltret snabba.

do $$
declare
	v_delete_action "char";
begin
	select con.confdeltype into v_delete_action
	from pg_catalog.pg_constraint con
	join pg_catalog.pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
	where con.conrelid = 'public.conversations'::regclass
		and con.contype = 'f'
		and con.confrelid = 'auth.users'::regclass
		and a.attname = 'user_id'
	limit 1;

	if v_delete_action is null then
		alter table public.conversations
			add constraint conversations_user_id_fkey
			foreign key (user_id) references auth.users (id) on delete cascade not valid;
	elsif v_delete_action <> 'c' then
		raise exception 'conversations.user_id har en främmande nyckel utan ON DELETE CASCADE';
	end if;
end $$;

create index if not exists conversations_user_id_created_at_idx
	on public.conversations (user_id, created_at desc);
create index if not exists messages_conversation_id_created_at_idx
	on public.messages (conversation_id, created_at);

do $$
begin
	if exists (
		select 1 from pg_catalog.pg_constraint
		where conname = 'conversations_user_id_fkey'
			and conrelid = 'public.conversations'::regclass
			and not convalidated
	) then
		if exists (
			select 1 from public.conversations c
			where not exists (select 1 from auth.users u where u.id = c.user_id)
		) then
			raise notice 'conversations har rader utan giltig ägare; nyckeln valideras efter städningen';
		else
			alter table public.conversations validate constraint conversations_user_id_fkey;
		end if;
	end if;
end $$;
