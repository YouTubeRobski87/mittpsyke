-- Kontroll efter migrationen 20261226100000. Läser bara rättigheter.
-- Förväntat: t, f, f, f, f
select
	has_table_privilege('service_role', 'public.product_funnel_events', 'delete') as service_far_radera,
	has_table_privilege('service_role', 'public.product_funnel_events', 'update') as service_far_andra,
	has_table_privilege('service_role', 'public.product_funnel_events', 'truncate') as service_far_tomma,
	has_table_privilege('authenticated', 'public.product_funnel_events', 'delete') as inloggad_far_radera,
	has_table_privilege('anon', 'public.product_funnel_events', 'delete') as anon_far_radera;
