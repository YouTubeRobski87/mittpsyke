-- Kontroll efter migrationen 20261226112843. Läser bara rättigheter.
-- Förväntat: f, t, t, f
select
	has_function_privilege('anon', 'public.current_user_is_super_admin()', 'execute') as anon_far_anropa,
	has_function_privilege('authenticated', 'public.current_user_is_super_admin()', 'execute') as inloggad_far_anropa,
	has_function_privilege('service_role', 'public.current_user_is_super_admin()', 'execute') as service_far_anropa,
	-- Ingen annan SECURITY DEFINER-funktion i public får vara öppen för anon.
	exists (
		select 1
		from pg_proc p
		join pg_namespace n on n.oid = p.pronamespace
		where n.nspname = 'public' and p.prosecdef
			and has_function_privilege('anon', p.oid, 'execute')
	) as nagon_definer_oppen_for_anon;
