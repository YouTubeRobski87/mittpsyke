-- Utloggade (anon) ska inte kunna anropa public.current_user_is_super_admin().
--
-- Funktionen är SECURITY DEFINER och läser auth.users. Den fick EXECUTE för anon
-- genom Supabases standardrättigheter för nya funktioner i public, inte för att
-- någon behöver den. För anon returnerar den alltid false (auth.uid() är null),
-- så risken är liten, men en SECURITY DEFINER-funktion ska inte vara öppen för
-- roller som inte använder den.
--
-- Rätten för authenticated behålls: fyra RLS-policyer på radar_findings,
-- radar_sources och radar_runs anropar funktionen som inloggad, och
-- src/lib/server/admin-auth.ts anropar den via RPC med användarens session.
-- service_role påverkas inte.
--
-- Ändrar inga data, tabeller, policyer eller andra funktioner.
-- Återställning: supabase/rollback/20261226112843_revoke_anon_super_admin_check.sql

revoke execute on function public.current_user_is_super_admin() from anon;
