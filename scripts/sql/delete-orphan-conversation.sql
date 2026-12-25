-- Raderar ETT samtal (och dess meddelanden) vars ägare inte längre finns i
-- auth.users. Körs bara efter uttryckligt godkännande, med psql:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
--     -v conversation_id='<uuid>' -v expected_messages=<antal> \
--     -f scripts/sql/delete-orphan-conversation.sql
--
-- Allt sker i en transaktion. Skriptet avbryter utan att ändra något om
-- samtalet saknas, om ägaren finns kvar, eller om antalet meddelanden inte är
-- exakt det förväntade. Innehållet läses aldrig, bara antal rader.
-- Efter raderingen valideras nyckeln conversations_user_id_fkey om inga fler
-- rader utan ägare finns kvar.

\set ON_ERROR_STOP on
begin;

select set_config('orphan_cleanup.conversation_id', :'conversation_id', true),
	set_config('orphan_cleanup.expected_messages', :'expected_messages', true);

do $$
declare
	v_conversation uuid := current_setting('orphan_cleanup.conversation_id')::uuid;
	v_expected integer := current_setting('orphan_cleanup.expected_messages')::integer;
	v_messages integer;
	v_deleted_conversations integer;
	v_remaining integer;
begin
	perform 1 from public.conversations c where c.id = v_conversation for update;
	if not found then
		raise exception 'Samtalet finns inte';
	end if;
	if exists (
		select 1 from public.conversations c join auth.users u on u.id = c.user_id where c.id = v_conversation
	) then
		raise exception 'Samtalet har en giltig ägare och raderas inte';
	end if;

	select count(*) into v_messages from public.messages m where m.conversation_id = v_conversation;
	if v_messages <> v_expected then
		raise exception 'Fel antal meddelanden: % (förväntat %)', v_messages, v_expected;
	end if;

	delete from public.messages m where m.conversation_id = v_conversation;
	get diagnostics v_remaining = row_count;
	if v_remaining <> v_expected then
		raise exception 'Raderade % meddelanden (förväntat %)', v_remaining, v_expected;
	end if;

	delete from public.conversations c
	where c.id = v_conversation
		and not exists (select 1 from auth.users u where u.id = c.user_id);
	get diagnostics v_deleted_conversations = row_count;
	if v_deleted_conversations <> 1 then
		raise exception 'Raderade % samtal (förväntat 1)', v_deleted_conversations;
	end if;

	raise notice 'Raderade 1 samtal och % meddelanden', v_expected;

	if not exists (
		select 1 from public.conversations c where not exists (select 1 from auth.users u where u.id = c.user_id)
	) and exists (
		select 1 from pg_catalog.pg_constraint
		where conname = 'conversations_user_id_fkey' and conrelid = 'public.conversations'::regclass and not convalidated
	) then
		alter table public.conversations validate constraint conversations_user_id_fkey;
		raise notice 'conversations_user_id_fkey validerad';
	end if;
end $$;

commit;
