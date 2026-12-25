# Egna reflektioner i Återblick

## Vad sparas?

Varje godkänd AI-generering får ett nytt id. Först när användaren väljer Spara reflektion lagras svaret, återblickens id, tidpunkt och underlagets första och sista datum för det verifierade kontot. Som standard följer varken AI-text eller fråga med. Datumet som visas avser återblickens tidpunkt även efter redigering.

Mina reflektioner under inloggad navigation hämtar ägarens svar med befintligt API i fallande tidsordning. Sökningen omfattar svaret, sparad AI-text och fråga och sker i sidans minne. Söktexten läggs aldrig i URL, webbläsarlagring eller API-anrop. Ett ofullständigt svar ska följas av möjlighet att försöka igen. Återblick och Mina reflektioner ska visas i dokument utan Rampify och GA4.

## Behörigheter

Normal läsning och ändring kräver en verifierad, icke-anonym användare och gällande hälsosamtycke. RLS kontrollerar även det aktuella samtycket i auth.users. Hjälpfunktionen i private har tom search_path och tar inga parametrar. Den kontrollerar bara det anropande kontot. Kontrollera vid byte av samtyckesversion att både SQL och applikationen använder samma version.

Kontoexport är en separat, uttrycklig begäran från ägaren. Endast exportens servermodul får läsa svar med service_role. Rollen får SELECT på tabellen. Läsningen använder det id som auth.getUser() verifierar, fasta kolumner, ägarfilter på varje sida, kontroll av varje rads ägare och exakt antal rader. Återkallat samtycke ska stänga vanlig åtkomst och ändå tillåta ägaren att exportera. Saknad tabell, saknad servernyckel, fel ägare eller ofullständig läsning ska ge ofullständig export eller fel. Ett verifierat tomt resultat är giltigt.

## Frivilligt sammanhang (2026-12-20)

Kryssrutan är från början tom. Bara vid ett aktivt val ingår `context.save = true` med AI-text och eventuell fråga i POST. Texten kommer från samma generering. Servern bygger en separat textversion utan källsegment, länkar till anteckningar eller förhandsvisning. Den ersätter citat och utelämnar stycken eller frågor med kvarvarande citattecken eller ordagranna träffar på fyra ord i följd (hela texten för kortare underlag). Filtret kan även träffa vanliga fraser och kan inte identifiera alla kortare uttryck. Texten är fortfarande känslig. API:t validerar format och ägare, inte AI-textens äkthet.

Äldre svar får null i båda fälten. Ingen ny generering görs. Redigering ändrar endast svaret. Efter bekräftelse nollställer PATCH med `remove_context` båda fälten. RLS gäller hela raden. Export inkluderar sparade fält även efter återkallelse. Borttagning av svaret eller kontot omfattar sammanhanget.

### Inför separat godkänd driftsättning

Kontrollera grundmigrationen enligt historiken nedan. Kör den inte igen. Efter verifierad backup och provåterställning ska endast `20261220120000_optional_reflection_context.sql` tillämpas före ny appversion. Kontrollera nullable-kolumner, trigger, RLS och rättigheter. Utan kolumnerna misslyckas läsningar och exporten blir ofullständig. Vid återställning behåll kolumnerna och exportstöd. En äldre export som saknar fälten får inte rapporteras som fullständig.

## Ursprunglig förberedelse och backup (grundmigration)

1. Kontrollera målprojekt, migrationshistorik och att tabellen, indexet och funktionen inte redan finns. Utred avvikelser innan någon ändring. Kontrollera roller, auth.users-kolumner, att private inte exponeras via API och att service_role har BYPASSRLS.
2. Prova först i en isolerad testdatabas med syntetiska konton. Kör `npm run test:export-db` med PostgreSQL lokalt. Kör även `supabase/tests/summary_reflections.sql` med psql och ON_ERROR_STOP i en separat, isolerad testdatabas efter migrationen. Testet använder en transaktion som rullas tillbaka.
3. Säkerställ en färsk, åtkomstskyddad backup eller återställningspunkt som omfattar schema, roller, rättigheter, auth-kopplingar och data. Verifiera återläsning i avskild miljö. Dokumentera tidpunkt, backup-id, ansvarig och återställningsresultat i driftjournalen. Förvara inga nycklar eller exportfiler i repot.
4. Invänta uttryckligt produktionsgodkännande. Avbryt om återställning inte är verifierad.

## Ursprunglig tillämpning (grundmigration)

- Använd ordinarie migrationsverktyg i en transaktion och granska att endast `20261218120000_period_summary_reflections.sql` ingår. Kör före aktivering av applikationsändringen. Stoppa vid fel. Kör inte testfiler eller andra väntande migrationer i produktion.
- Verifiera RLS, ägarpolicy, funktionsbehörighet, kolumnbegränsad UPDATE och att service_role endast kan läsa tabellen. Kontrollera i testmiljön att kontobyte, återkallelse, export med två konton, paginering och kontoradering fungerar. Använd inga verkliga dagbokstexter.
- Kontrollera efter separat godkänd driftsättning att den nya sidan kräver inloggning och att exporten innehåller egna_reflektioner. Följ endast tekniska felkoder.

## Återställning

Om transaktionen misslyckas, rulla tillbaka den och verifiera migrationshistoriken. Efter en genomförd migration är förstahandsvalet att återställa applikationsversionen och behålla tabell, RLS och data. Bevara exportstödet eller markera berörda exporter som ofullständiga under återställningen. En äldre version känner inte till reflektionerna.

Vid misstänkt åtkomstfel, stoppa åtkomsten till funktionen och utred innan återöppning. Radera inte tabellen, hjälpfunktionen eller schemat private som rutinåtgärd. Om data har skrivits krävs separat plan, ny backup, kontroll av beroenden och uttryckligt beslut innan en korrigerande migration eller återläsning. Beakta senare ändringar och kontoraderingar så att en återställning inte återinför raderade uppgifter.

## Verifieringsstatus inför lansering (2026-12-18)

Endast det som faktiskt har kontrollerats står som klart.

**Produktionsmiljö (endast läsfrågor, inget ändrat)**
- Målprojekt: Supabase `rfxbytkhwxvxrqswdakh` ("mittpsyke"), bekräftat via produktionens CSP-rubrik.
- Senaste tillämpade migration: `20261209113049`. Tabellen `period_summary_reflections`, indexet, funktionen `private.can_use_summary_reflections` och schemat `private` finns inte än.
- Rollerna `anon`, `authenticated`, `authenticator` och `service_role` finns; `service_role` har BYPASSRLS. `auth.users` har `is_anonymous` och `raw_user_meta_data`. `authenticator` har ingen egen `pgrst.db_schemas`-inställning.
- Hälsosamtycke: appen använder `2026-04-29` / `health_data_processing`. Samtliga sparade samtycken i `auth.users` har samma version och typ, och `accepted` är boolean.
- Organisationen har Pro-plan (dagliga backuper). **En färsk backup och verifierad återläsning har inte kunnat kontrolleras**: Supabase CLI kräver inloggning av ägaren och MCP-verktygen saknar backupåtkomst.

**Tester (lokalt, Windows)**
- `npm run check`: 0 fel. `npm run check:schema`: godkänd. `vite build`: godkänd.
- `test:unit`: 3 517 godkända. Två fel finns även på main i Windows (schema-verification p.g.a. CRLF, sitemap-timeout som går igenom med längre timeout).
- Chromium: Mina reflektioner (320–1 280 px, sökning över flera sidor, laddningsstatus, förskjutna sidor, redigera, radera, kontobyte, inga anrop till GA4/Rampify) godkänd. "sparar, visar, redigerar och raderar ett svar från en genererad återblick" når 90 s-gränsen lokalt även på PR:ens ursprungliga kod; CI avgör.
- PostgreSQL 17.12 (officiella EDB-binärer, SHA-256 kontrollerad) i en isolerad lokal instans på 127.0.0.1:
  - `tests/integration/export`: 10 av 11 godkända direkt. Det elfte (återkallelse) stoppade på rad 151 av ett teckenkodningsfel i Windows-psql (`'ändrat'` som argument), inte av RLS. Kontrollerna på rad 146–150 gick igenom, och rad 151–155 kördes sedan som UTF-8-fil: uppdatering och radering som ägaren efter återkallelse påverkar 0 rader, `service_role` läser endast respektive ägares rad och saknar INSERT/UPDATE/DELETE/TRUNCATE.
  - `supabase/tests/summary_reflections.sql` med `ON_ERROR_STOP`: godkänt (kors-läsning, -ändring och -radering nekas; transaktionen rullas tillbaka).
  - Skriptet `npm run test:export-db` fungerar inte på Windows (Unix-socket i MSYS-sökväg); testerna kördes därför med samma steg via TCP.

**Status 2026-12-18**: stoppad i väntan på backup och grön CI (se nedan).

## Lansering (2026-12-19)

- Backup och återläsning: bekräftade av ägaren 2026-12-19 före migrationen (tidpunkt och backup-id finns inte dokumenterade här).
- CI `check-and-build` grön på `2f1f4301`. Inga externa granskningar fanns på PR #237.
- Produktionsdatabasen var oförändrad strax före migrationen (senaste `20261209113049`, inga befintliga objekt).
- Migrationen tillämpades ensam via Supabase. Den registrerades med versionen `20261219212801` (körtid); namnet sattes till `20261218120000_period_summary_reflections` enligt projektets konvention.
- Efter migrationen: RLS på, policy `own_summary_reflections` (authenticated), `anon` utan tabellrätt, `authenticated` SELECT/INSERT/DELETE samt UPDATE endast på `content`, `service_role` endast SELECT, funktionen ej körbar för `anon`. Supabases säkerhetsgranskning gav inga nya varningar.
- PR #237 mergad som `55e757b3` (låst till verifierad head). Render-driftsättningen startades manuellt av ägaren; ny version live 2026-12-19 kl. 23:07: `/dashboard/reflektioner` ger 303 till inloggning, API:t ger 403 utan giltig token och `Cache-Control: private, no-store`.
- Funktionstest i produktionsdatabasen med två syntetiska konton i en transaktion som rullades tillbaka, 8 av 8 godkända: ägaren ser och ändrar egen rad; annat konto kan inte läsa, ändra eller radera; utan hälsosamtycke ser ägaren inget; exporten (`service_role`) läser ägarens rad efter återkallelse; kontoradering raderar reflektionen. Efteråt fanns 0 syntetiska konton och 0 syntetiska rader.
- Klicktest i produktion 2026-12-19 med ägarens testkonto (inloggat av ägaren, cookieval "Bara nödvändiga", smal vy ca 570 px):
  - Fem syntetiska dagboksinlägg skrevs. I förhandsvisningen bockades kontots elva äldre inlägg ur, så att bara de fem syntetiska skickades till OpenAI. AI-texten byggde enbart på dem.
  - Reflektionen sparades (POST 201), syntes i Mina reflektioner efter intern navigering, sökningen fungerade lokalt (träff respektive "Ingen reflektion matchar") utan nya anrop, och redigering (PATCH 200) och radering (DELETE 200) fungerade. Biblioteket hämtade med `limit=50`.
  - Under hela testet gick inga anrop till Google, Rampify eller OpenAI från webbläsaren, och inget GA4- eller Rampify-skript laddades på Återblick eller Mina reflektioner.
  - Städning: de fem inläggen och reflektionen raderades via gränssnittet. Databasen har därefter 0 syntetiska dagboksrader och 0 reflektioner.
  - Inte kontrollerat: GA4-blockeringen med accepterad analys i just det här testet (täcks av webbläsartesterna i CI).

## Kontroll efter PR #243 (2026-12-20)

Den separata ändringen för analysgränser berör inte reflektionernas API, databas eller gränssnitt. I Chromium med godkänt analyssamtycke observerades inga anrop till GA4 eller Rampify på Återblick eller Mina reflektioner med ett syntetiskt konto. Samma resultat i den lokala kandidaten och i produktion för dessa två sidor.

I den lokala kandidaten gav 56 skyddade testfall inga anrop till leverantörerna. På två publika kontrollsidor laddades båda skripten. Testet använde riktiga skript och fångade upp mätanrop innan de lämnade webbläsaren. Matrisen omfattar även omdirigeringar och URL-varianter. Upprepa efter godkänd lansering.

### Inför nästa schemaändring

- Testa föregående app med utökat schema. Nya fält måste kunna saknas för äldre rader.
- Kontrollera före trafikväxling att rätt miljö har de kolumner och rättigheter som appen kräver. Låt även en manuellt startad leverans stanna om kontrollen misslyckas.
- Bekräfta aktiv commit och testa med syntetiskt konto. Kontrollera särskilt att exporten rapporterar ofullständigt resultat vid läsfel.
