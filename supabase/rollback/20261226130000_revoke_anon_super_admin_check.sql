-- Återställer rättigheten som migrationen 20261226130000 tar bort.
-- Körs bara om migrationen visar sig bryta något; ändrar inget annat.
grant execute on function public.current_user_is_super_admin() to anon;
