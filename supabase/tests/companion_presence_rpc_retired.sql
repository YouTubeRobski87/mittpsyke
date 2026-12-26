-- Kontroll efter migrationen 20261225190000. Läser bara rättigheter.
-- Förväntat: f, f, t
select
	has_function_privilege('anon', 'public.record_companion_presence_week()', 'execute') as anon_far_kora,
	has_function_privilege('authenticated', 'public.record_companion_presence_week()', 'execute') as inloggad_far_kora,
	has_table_privilege('authenticated', 'public.companion_presence_weeks', 'select') as egen_lasning_kvar;
