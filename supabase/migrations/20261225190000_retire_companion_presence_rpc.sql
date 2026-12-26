-- KÖRS INTE AUTOMATISKT. Kräver separat godkännande och verifierad backup.
--
-- Veckonärvaron registreras inte längre av appen. Funktionen går ändå att
-- anropa direkt med en inloggad användares token så länge rätten finns kvar.
-- Här dras bara rätten att köra funktionen in.
--
-- Orört: tabellen, sparade veckor, RLS-policyn för egen läsning (exporten
-- behöver den) och kaskadraderingen med kontot. Funktionen ligger kvar så att
-- ändringen kan backas:
--   grant execute on function public.record_companion_presence_week() to authenticated;
--
-- Kör först när versionen utan registrering är driftsatt. Äldre versioner
-- tål ett nekat anrop: felet fångas och dagboksinlägget sparas ändå.

revoke execute on function public.record_companion_presence_week() from public, anon, authenticated;
