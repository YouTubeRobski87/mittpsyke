#!/usr/bin/env bash
# Kör migrationen för AI-kostnadsskyddet mot en tillfällig, lokal PostgreSQL
# som skapas och tas bort av skriptet, och kontrollerar gränser, utgång,
# behörigheter och samtidiga anrop. Rör ingen annan databas.
# Kräver initdb, pg_ctl och psql (PostgreSQL 15 eller senare).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MIGRATION="$ROOT/supabase/migrations/20261220090000_ai_quota_counters.sql"
PG_BIN="${PG_BIN:-$(dirname "$(command -v initdb 2>/dev/null || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}"
WORK="$(mktemp -d)"
PORT="${AI_QUOTA_IT_PORT:-55441}"
RUN_AS=()
if [ "$(id -u)" = "0" ]; then
  chown postgres "$WORK"
  RUN_AS=(su postgres -c)
fi

run() {
  if [ ${#RUN_AS[@]} -gt 0 ]; then "${RUN_AS[@]}" "$*"; else bash -c "$*"; fi
}

cleanup() {
  run "$PG_BIN/pg_ctl -D $WORK/data -m immediate stop" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

run "$PG_BIN/initdb -D $WORK/data -A trust -U postgres" >/dev/null
run "$PG_BIN/pg_ctl -D $WORK/data -o '-p $PORT -k $WORK -c listen_addresses=' -l $WORK/log -w start" >/dev/null
PSQL=(psql -h "$WORK" -p "$PORT" -U postgres -X -q -v ON_ERROR_STOP=1 -d postgres)

"${PSQL[@]}" -c "create role anon; create role authenticated; create role service_role;"
"${PSQL[@]}" -f "$MIGRATION"

"${PSQL[@]}" <<'SQL'
do $$
declare r text;
begin
  set local role service_role;
  if public.consume_ai_quota(array['s','g'], array[2,3], array[60,60]) is not null then raise exception 'första anropet nekades'; end if;
  if public.consume_ai_quota(array['s','g'], array[2,3], array[60,60]) is not null then raise exception 'andra anropet nekades'; end if;
  r := public.consume_ai_quota(array['s','g'], array[2,3], array[60,60]);
  if r is distinct from 's' then raise exception 'förväntade s, fick %', r; end if;
  if public.consume_ai_quota(array['t','g'], array[2,3], array[60,60]) is not null then raise exception 'annan nyckel nekades'; end if;
  r := public.consume_ai_quota(array['u','g'], array[2,3], array[60,60]);
  if r is distinct from 'g' then raise exception 'förväntade globalt stopp, fick %', r; end if;
  reset role;
  if (select count from public.ai_quota_counters where key = 'g') <> 3 then raise exception 'nekat anrop räknades'; end if;
  update public.ai_quota_counters set expires_at = now() - interval '1 second' where key = 's';
  set local role service_role;
  if public.consume_ai_quota(array['s'], array[2], array[60]) is not null then raise exception 'utgången räknare nollställdes inte'; end if;
  reset role;
  if pg_catalog.has_function_privilege('anon', 'public.consume_ai_quota(text[], integer[], integer[])', 'EXECUTE')
    or pg_catalog.has_function_privilege('authenticated', 'public.consume_ai_quota(text[], integer[], integer[])', 'EXECUTE')
    or pg_catalog.has_table_privilege('service_role', 'public.ai_quota_counters', 'SELECT')
    or pg_catalog.has_table_privilege('authenticated', 'public.ai_quota_counters', 'SELECT') then
    raise exception 'klientroller har för breda rättigheter';
  end if;
end $$;
SQL

# 40 samtidiga anrop mot gränsen 25: exakt 25 ska släppas igenom.
OUT="$WORK/parallel.txt"
for _ in $(seq 1 40); do
  psql -h "$WORK" -p "$PORT" -U postgres -X -tA -d postgres \
    -c "set role service_role; select coalesce(public.consume_ai_quota(array['p:m','p:d','p:g'], array[25,100,1000], array[60,60,60]), 'OK')" \
    | grep -v '^SET$' >> "$OUT" &
done
wait
ALLOWED="$(grep -c '^OK$' "$OUT" || true)"
DENIED="$(grep -c '^p:m$' "$OUT" || true)"
if [ "$ALLOWED" != "25" ] || [ "$DENIED" != "15" ]; then
  echo "Samtidiga anrop: $ALLOWED släppta, $DENIED nekade (förväntat 25/15)" >&2
  exit 1
fi
echo "ai_quota_counters: alla kontroller gick igenom (25 av 40 samtidiga anrop släppta)"
