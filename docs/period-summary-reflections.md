# Egna reflektioner i Återblick

## Vad sparas?

Varje godkänd AI-generering får ett nytt id. Först när användaren väljer Spara reflektion lagras svaret, återblickens id, tidpunkt och underlagets första och sista datum för det verifierade kontot. AI-text, fråga och dagboksutdrag följer inte med. Datumet som visas avser återblickens tidpunkt även efter redigering.

Mina reflektioner under inloggad navigation hämtar ägarens svar med befintligt API i fallande tidsordning. Sökningen sker i sidans minne. Söktexten läggs aldrig i URL, webbläsarlagring eller API-anrop. Ett ofullständigt svar ska följas av möjlighet att försöka igen. Återblick och Mina reflektioner ska visas i dokument utan Rampify och GA4.

## Behörigheter

Normal läsning och ändring kräver en verifierad, icke-anonym användare och gällande hälsosamtycke. RLS kontrollerar även det aktuella samtycket i auth.users. Hjälpfunktionen i private har tom search_path och tar inga parametrar. Den kontrollerar bara det anropande kontot. Kontrollera vid byte av samtyckesversion att både SQL och applikationen använder samma version.

Kontoexport är en separat, uttrycklig begäran från ägaren. Endast exportens servermodul får läsa svar med service_role. Rollen får SELECT på tabellen. Läsningen använder det id som auth.getUser() verifierar, fasta kolumner, ägarfilter på varje sida, kontroll av varje rads ägare och exakt antal rader. Återkallat samtycke ska stänga vanlig åtkomst och ändå tillåta ägaren att exportera. Saknad tabell, saknad servernyckel, fel ägare eller ofullständig läsning ska ge ofullständig export eller fel. Ett verifierat tomt resultat är giltigt.

## Förberedelse och backup

1. Kontrollera målprojekt, migrationshistorik och att tabellen, indexet och funktionen inte redan finns. Utred avvikelser innan någon ändring. Kontrollera roller, auth.users-kolumner, att private inte exponeras via API och att service_role har BYPASSRLS.
2. Prova först i en isolerad testdatabas med syntetiska konton. Kör `npm run test:export-db` med PostgreSQL lokalt. Kör även `supabase/tests/summary_reflections.sql` med psql och ON_ERROR_STOP i en separat, isolerad testdatabas efter migrationen. Testet använder en transaktion som rullas tillbaka.
3. Säkerställ en färsk, åtkomstskyddad backup eller återställningspunkt som omfattar schema, roller, rättigheter, auth-kopplingar och data. Verifiera återläsning i avskild miljö. Dokumentera tidpunkt, backup-id, ansvarig och återställningsresultat i driftjournalen. Förvara inga nycklar eller exportfiler i repot.
4. Invänta uttryckligt produktionsgodkännande. Avbryt om återställning inte är verifierad.

## Tillämpning efter godkännande

- Använd ordinarie migrationsverktyg i en transaktion och granska att endast `20261218120000_period_summary_reflections.sql` ingår. Kör före aktivering av applikationsändringen. Stoppa vid fel. Kör inte testfiler eller andra väntande migrationer i produktion.
- Verifiera RLS, ägarpolicy, funktionsbehörighet, kolumnbegränsad UPDATE och att service_role endast kan läsa tabellen. Kontrollera i testmiljön att kontobyte, återkallelse, export med två konton, paginering och kontoradering fungerar. Använd inga verkliga dagbokstexter.
- Kontrollera efter separat godkänd driftsättning att den nya sidan kräver inloggning och att exporten innehåller egna_reflektioner. Följ endast tekniska felkoder.

## Återställning

Om transaktionen misslyckas, rulla tillbaka den och verifiera migrationshistoriken. Efter en genomförd migration är förstahandsvalet att återställa applikationsversionen och behålla tabell, RLS och data. Bevara exportstödet eller markera berörda exporter som ofullständiga under återställningen. En äldre version känner inte till reflektionerna.

Vid misstänkt åtkomstfel, stoppa åtkomsten till funktionen och utred innan återöppning. Radera inte tabellen, hjälpfunktionen eller schemat private som rutinåtgärd. Om data har skrivits krävs separat plan, ny backup, kontroll av beroenden och uttryckligt beslut innan en korrigerande migration eller återläsning. Beakta senare ändringar och kontoraderingar så att en återställning inte återinför raderade uppgifter.
