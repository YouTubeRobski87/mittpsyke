-- Radar: ett HTTP-fel ska aldrig rapporteras som en lyckad körning.
--
-- Jobbet mittpsyke-radar-daily anropade net.http_post med vault-hemligheten
-- radar_project_url som adress. Den hemligheten är bara projektets adress,
-- utan sökväg, så anropet träffade projektets rot och fick 404. Eftersom
-- net.http_post bara lägger anropet i kö rapporterade cron framgång ändå, och
-- felet syntes aldrig. Senaste verkliga körningen i radar_runs är från
-- 2026-07-18.
--
-- radar_kick bygger rätt adress och läser av svaret. Blir svaret något annat
-- än 2xx, eller uteblir, skrivs en rad med status failed i radar_runs.
-- Hemligheterna lämnas orörda och förekommer aldrig i jobbets kommando.

create or replace function public.radar_kick() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_begaran bigint;
	v_status integer;
	v_fel text;
	v_adress text;
	v_hemlighet text;
begin
	select s.decrypted_secret into v_adress
	from vault.decrypted_secrets s where s.name = 'radar_project_url';
	select s.decrypted_secret into v_hemlighet
	from vault.decrypted_secrets s where s.name = 'radar_cron_secret';

	if v_adress is null or v_hemlighet is null then
		insert into public.radar_runs (started_at, finished_at, status, error_message)
		values (pg_catalog.now(), pg_catalog.now(), 'failed', 'Adress eller hemlighet saknas i valvet');
		return;
	end if;

	select net.http_post(
		url := pg_catalog.rtrim(v_adress, '/') || '/functions/v1/radar-scan',
		headers := jsonb_build_object('Content-Type', 'application/json', 'x-radar-secret', v_hemlighet),
		body := jsonb_build_object('trigger', 'daily'),
		timeout_milliseconds := 120000
	) into v_begaran;

	-- net.http_post är asynkront. Vänta in svaret innan det bedöms.
	perform pg_catalog.pg_sleep(20);

	select r.status_code, r.error_msg into v_status, v_fel
	from net._http_response r where r.id = v_begaran;

	if v_status is null or v_status < 200 or v_status >= 300 then
		insert into public.radar_runs (started_at, finished_at, status, error_message)
		values (pg_catalog.now(), pg_catalog.now(), 'failed',
			pg_catalog.concat_ws(' ', 'HTTP', coalesce(v_status::text, 'inget svar inom 20 sekunder'), v_fel));
	end if;
end;
$$;

revoke all on function public.radar_kick() from public;
revoke all on function public.radar_kick() from anon;
revoke all on function public.radar_kick() from authenticated;

do $$
begin
	if pg_catalog.to_regclass('cron.job') is not null
		and exists (select 1 from cron.job j where j.jobname = 'mittpsyke-radar-daily') then
		perform cron.alter_job(
			(select j.jobid from cron.job j where j.jobname = 'mittpsyke-radar-daily'),
			command := 'select public.radar_kick();'
		);
	end if;
end $$;
