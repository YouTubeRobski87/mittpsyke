-- Delade räknare för AI-kostnadsskyddet (src/lib/server/ai-quota.ts).
--
-- Räknarna gäller över omstarter och mellan serverinstanser. Nycklarna är
-- HMAC-värden och dygns-/minutfönster, aldrig IP-adresser eller konto-id i
-- klartext. Raderna lever högst två dygn och städas av funktionen själv.
-- Bara servern (service_role) får anropa funktionen. Ingen klientroll kan läsa
-- eller skriva tabellen.

create table public.ai_quota_counters (
	key text primary key check (char_length(key) between 1 and 128),
	count integer not null check (count >= 0),
	expires_at timestamptz not null
);
create index ai_quota_counters_expires_at_idx on public.ai_quota_counters (expires_at);
alter table public.ai_quota_counters enable row level security;
revoke all on public.ai_quota_counters from public, anon, authenticated, service_role;

-- Räknar ett anrop mot alla nycklar på en gång. Returnerar den första nyckeln
-- (i den ordning de skickades) som redan har nått sin gräns, och räknar då
-- ingenting. Annars räknas alla nycklar upp och null returneras.
-- Raderna låses i sorterad ordning så att samtidiga anrop inte kan låsa varandra.
create function public.consume_ai_quota(
	p_keys text[],
	p_limits integer[],
	p_ttl_seconds integer[]
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_count integer := coalesce(pg_catalog.array_length(p_keys, 1), 0);
	v_now timestamptz := pg_catalog.clock_timestamp();
	v_index integer;
	v_current integer;
begin
	if v_count = 0 or v_count > 8
		or coalesce(pg_catalog.array_length(p_limits, 1), 0) <> v_count
		or coalesce(pg_catalog.array_length(p_ttl_seconds, 1), 0) <> v_count then
		raise exception 'consume_ai_quota: invalid arguments' using errcode = '22023';
	end if;
	for v_index in 1..v_count loop
		if p_keys[v_index] is null or p_limits[v_index] is null or p_limits[v_index] < 1
			or p_ttl_seconds[v_index] is null or p_ttl_seconds[v_index] not between 1 and 604800 then
			raise exception 'consume_ai_quota: invalid arguments' using errcode = '22023';
		end if;
	end loop;

	-- Skapa saknade eller utgångna rader och lås alla i sorterad ordning.
	insert into public.ai_quota_counters as c (key, count, expires_at)
	select k.key, 0, v_now + pg_catalog.make_interval(secs => k.ttl)
	from unnest(p_keys, p_ttl_seconds) as k(key, ttl)
	order by k.key
	on conflict (key) do update
		set count = 0, expires_at = excluded.expires_at
		where c.expires_at <= v_now;

	perform 1 from public.ai_quota_counters c
	where c.key = any (p_keys)
	order by c.key
	for update;

	for v_index in 1..v_count loop
		select c.count into v_current from public.ai_quota_counters c where c.key = p_keys[v_index];
		if coalesce(v_current, 0) + 1 > p_limits[v_index] then
			return p_keys[v_index];
		end if;
	end loop;

	update public.ai_quota_counters c set count = c.count + 1 where c.key = any (p_keys);

	-- Städa bort några utgångna rader per anrop så att tabellen hålls liten.
	delete from public.ai_quota_counters c
	where c.key in (
		select o.key from public.ai_quota_counters o
		where o.expires_at <= v_now
		limit 50
		for update skip locked
	);

	return null;
end;
$$;

revoke all on function public.consume_ai_quota(text[], integer[], integer[]) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(text[], integer[], integer[]) to service_role;

-- ---------------------------------------------------------------------------
-- Kostnadstak per dygn (src/lib/server/ai/spend.ts)
-- ---------------------------------------------------------------------------
-- En rad per dygn med summan i mikro-USD. Inga uppgifter om innehåll eller
-- användare. Raderna sparas i 35 dygn så att kostnaden går att följa upp.

create table public.ai_spend_days (
	day date primary key,
	micro_usd bigint not null default 0 check (micro_usd >= 0)
);
alter table public.ai_spend_days enable row level security;
revoke all on public.ai_spend_days from public, anon, authenticated, service_role;

-- Reserverar kostnaden om den ryms under taket. Villkor och uppräkning sker i
-- samma sats, så att samtidiga anrop aldrig kan passera taket tillsammans.
create function public.reserve_ai_spend(p_day date, p_cost bigint, p_cap bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
	if p_day is null or p_cost is null or p_cost < 0 or p_cap is null or p_cap < 0 then
		raise exception 'reserve_ai_spend: invalid arguments' using errcode = '22023';
	end if;

	insert into public.ai_spend_days (day) values (p_day) on conflict (day) do nothing;
	if found then
		delete from public.ai_spend_days where day < p_day - 35;
	end if;

	update public.ai_spend_days set micro_usd = micro_usd + p_cost
	where day = p_day and micro_usd + p_cost <= p_cap;
	return found;
end;
$$;

-- Justerar en reservation till den verkliga kostnaden.
create function public.settle_ai_spend(p_day date, p_delta bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
	if p_day is null or p_delta is null then
		raise exception 'settle_ai_spend: invalid arguments' using errcode = '22023';
	end if;
	update public.ai_spend_days set micro_usd = greatest(0, micro_usd + p_delta) where day = p_day;
end;
$$;

revoke all on function public.reserve_ai_spend(date, bigint, bigint) from public, anon, authenticated;
revoke all on function public.settle_ai_spend(date, bigint) from public, anon, authenticated;
grant execute on function public.reserve_ai_spend(date, bigint, bigint) to service_role;
grant execute on function public.settle_ai_spend(date, bigint) to service_role;
