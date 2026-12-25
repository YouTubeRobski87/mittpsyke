-- AI-texten och frågan är tillfälliga. Bara ett uttryckligt sparande skapar en rad.
create table public.period_summary_reflections (
	user_id uuid not null references auth.users(id) on delete cascade,
	summary_id uuid not null,
	generated_at timestamptz not null,
	first_date date not null,
	last_date date not null check (last_date >= first_date),
	content text not null check (char_length(content) between 1 and 5000 and content ~ '[^[:space:]]'),
	primary key (user_id, summary_id)
);

create index period_summary_reflections_history
	on public.period_summary_reflections(user_id, generated_at desc, summary_id desc);

alter table public.period_summary_reflections enable row level security;
revoke all on public.period_summary_reflections from public, anon, authenticated;
-- Endast exporten behöver serveråtkomst. Ta bort eventuella breda standardbidrag.
revoke all on public.period_summary_reflections from service_role;
grant select on public.period_summary_reflections to service_role;
grant select, insert, delete, update(content) on public.period_summary_reflections to authenticated;

-- Läs aktuellt samtycke även om en gammal JWT fortfarande är giltig.
create schema if not exists private;
create function private.can_use_summary_reflections() returns boolean
language sql stable security definer set search_path = ''
as $$
	select exists (
		select 1 from auth.users u
		where u.id = auth.uid() and u.is_anonymous is false
		  and u.raw_user_meta_data->'health_data_processing_consent' @>
		    '{"accepted":true,"type":"health_data_processing","policy_version":"2026-04-29"}'::jsonb
		  and jsonb_typeof(u.raw_user_meta_data->'health_data_processing_consent'->'timestamp') = 'string'
	)
$$;
revoke all on function private.can_use_summary_reflections() from public, anon;
grant execute on function private.can_use_summary_reflections() to authenticated;

create policy own_summary_reflections on public.period_summary_reflections
	for all to authenticated
	using (user_id = (select auth.uid()) and (select private.can_use_summary_reflections()))
	with check (user_id = (select auth.uid()) and (select private.can_use_summary_reflections()));
