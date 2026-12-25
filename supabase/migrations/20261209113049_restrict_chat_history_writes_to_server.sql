-- The normal chat schema must already exist. Missing prerequisites stop the release.
do $$
begin
	-- Drain direct writes while changing their grants. Ordinary reads can continue.
	lock table public.chat_history in share row exclusive mode;
	revoke insert, update, delete, truncate, trigger on table public.chat_history from public, anon, authenticated;
	revoke all on table public.chat_history from service_role;

	-- Resolve dependent relations and column names before installing the RPC.
	perform user_id, topic, messages from public.chat_history limit 0;
	perform id, raw_user_meta_data from auth.users limit 0;
	perform user_id, scope, status, policy_version, revoked_at from public.user_ai_consents limit 0;
	if not (select relrowsecurity from pg_catalog.pg_class where oid = 'public.chat_history'::regclass) then
		raise exception 'chat_history must have RLS enabled';
	end if;
	if pg_catalog.has_any_column_privilege('anon', 'public.chat_history', 'INSERT,UPDATE')
		or pg_catalog.has_any_column_privilege('authenticated', 'public.chat_history', 'INSERT,UPDATE')
		or pg_catalog.has_table_privilege('anon', 'public.chat_history', 'DELETE,TRUNCATE,TRIGGER')
		or pg_catalog.has_table_privilege('authenticated', 'public.chat_history', 'DELETE,TRUNCATE,TRIGGER')
		or pg_catalog.has_any_column_privilege('service_role', 'public.chat_history', 'SELECT,INSERT,UPDATE')
		or pg_catalog.has_table_privilege('service_role', 'public.chat_history', 'DELETE,TRUNCATE,TRIGGER') then
		raise exception 'Effective client write grants remain on chat_history';
	end if;
	if not pg_catalog.has_table_privilege('authenticated', 'public.chat_history', 'SELECT')
		or not exists (select 1 from pg_catalog.pg_policies
			where schemaname = 'public' and tablename = 'chat_history'
			and policyname = 'chat_history_select_own' and cmd = 'SELECT') then
		raise exception 'Expected owner read access is missing on chat_history';
	end if;
	if not exists (
		select 1 from pg_catalog.pg_index i
		where i.indrelid = 'public.chat_history'::regclass
			and i.indisunique and i.indisvalid and i.indimmediate and i.indpred is null
			and array(
				select a.attname::text from unnest(i.indkey) with ordinality as k(attnum, position)
				join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
				where k.position <= i.indnkeyatts order by a.attname
			) = array['topic', 'user_id']
			and i.indnkeyatts = 2
	) then
		raise exception 'Expected unique owner/topic key is missing on chat_history';
	end if;
end $$;

-- Clear generations and snapshot revisions contain no text and cascade with the account.
create table public.chat_history_generations (
	user_id uuid not null references auth.users(id) on delete cascade,
	topic text not null,
	generation uuid not null,
	write_revision uuid not null,
	primary key (user_id, topic)
);
alter table public.chat_history_generations enable row level security;
revoke all on public.chat_history_generations from public, anon, authenticated, service_role;

create function public.chat_history_operation(
	p_operation text, p_user uuid, p_topic text, p_write_revision uuid,
	p_generation uuid default null, p_messages jsonb default null,
	p_health jsonb default null, p_consent_revision text default null,
	p_policy text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	initial_version constant uuid := '00000000-0000-0000-0000-000000000000';
	current_generation uuid;
	current_write_revision uuid;
	current_health jsonb;
	health_revision text;
	consent_revision text;
begin
	if p_user is null or p_operation is null or p_operation not in ('read', 'clear', 'consent', 'write')
		or (p_operation <> 'consent' and (p_topic is null or p_topic not in ('angest', 'nedstamdhet', 'stress-oro', 'allmant'))) then
		raise exception 'Invalid chat history operation' using errcode = '22023';
	end if;
	if p_operation = 'write' and p_write_revision is null then
		raise exception 'Missing chat history write revision' using errcode = '22023';
	end if;

	if p_operation in ('consent', 'write') then
		select u.raw_user_meta_data->'health_data_processing_consent', u.xmin::text
		into current_health, health_revision
		from auth.users u where u.id = p_user for share;
		if p_health is null or current_health is distinct from p_health then
			return jsonb_build_object('status', 'consent');
		end if;
		select c.xmin::text into consent_revision from public.user_ai_consents c
		where c.user_id = p_user and c.scope = 'chat_ai_support'
			and c.status = 'granted' and c.policy_version = p_policy and c.revoked_at is null
		for share;
		if consent_revision is null then
			return jsonb_build_object('status', 'consent');
		end if;
		consent_revision := health_revision || ':' || consent_revision;
		if p_operation = 'consent' then
			return jsonb_build_object('status', 'ok', 'revision', consent_revision);
		end if;
		if consent_revision is distinct from p_consent_revision then
			return jsonb_build_object('status', 'consent');
		end if;
	end if;

	-- One lock for every read, clear and write of the same owner/topic.
	perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('chat-history:' || p_user::text || ':' || p_topic, 0));
	select g.generation, g.write_revision into current_generation, current_write_revision
	from public.chat_history_generations g
	where g.user_id = p_user and g.topic = p_topic;
	current_generation := coalesce(current_generation, initial_version);
	current_write_revision := coalesce(current_write_revision, initial_version);

	if p_operation = 'read' then
		return jsonb_build_object('status', 'ok', 'generation', current_generation,
			'writeRevision', current_write_revision, 'messages', coalesce(
			(select h.messages from public.chat_history h where h.user_id = p_user and h.topic = p_topic), '[]'::jsonb));
	elsif p_operation = 'clear' then
		current_generation := pg_catalog.gen_random_uuid();
		insert into public.chat_history_generations (user_id, topic, generation, write_revision)
		values (p_user, p_topic, current_generation, initial_version)
		on conflict (user_id, topic) do update
			set generation = excluded.generation, write_revision = excluded.write_revision;
		delete from public.chat_history where user_id = p_user and topic = p_topic;
		return jsonb_build_object('status', 'ok', 'generation', current_generation, 'writeRevision', initial_version);
	end if;

	if current_generation is distinct from p_generation then
		return jsonb_build_object('status', 'stale');
	end if;
	if current_write_revision is distinct from p_write_revision then
		return jsonb_build_object('status', 'conflict');
	end if;
	if p_messages is null or jsonb_typeof(p_messages) <> 'array' or jsonb_array_length(p_messages) not between 1 and 20 then
		raise exception 'Invalid chat history snapshot' using errcode = '22023';
	end if;
	insert into public.chat_history (user_id, topic, messages)
	values (p_user, p_topic, p_messages)
	on conflict (user_id, topic) do update set messages = excluded.messages;
	current_write_revision := pg_catalog.gen_random_uuid();
	insert into public.chat_history_generations (user_id, topic, generation, write_revision)
	values (p_user, p_topic, current_generation, current_write_revision)
	on conflict (user_id, topic) do update set write_revision = excluded.write_revision;
	return jsonb_build_object('status', 'ok', 'writeRevision', current_write_revision);
end $$;

revoke all on function public.chat_history_operation(text, uuid, text, uuid, uuid, jsonb, jsonb, text, text)
	from public, anon, authenticated, service_role;
grant execute on function public.chat_history_operation(text, uuid, text, uuid, uuid, jsonb, jsonb, text, text)
	to service_role;
