# Återblick 2.0 – beräkningsgrund för etapp 0–1

Utgångspunkt är `0ed6408a` med PR #216 och #217. Analysen görs när vyn läses. Varken dagboksvärden, samtycken, AI-underlag eller databasschema ändras.

## Från svar till jämförelse

Tidigare kunde fyra svar samma dag räcka för en hel jämförelsedel. Servern jämförde kalenderblock, periodkortet jämförde de yttersta visningsfönstren och halvårsvyn drog egna slutsatser från månadssnitt. Dagboken använde periodhalvor. En tät skrivdag kunde väga tyngre än många andra dagar.

1. Använd datum i Europe/Stockholm. SQL läser från och med startdygnets början fram till men exklusive nästa dygn efter slutdatum. Insiktsanropet använder samma klockslag för alla beräkningar.
2. Räkna ett aritmetiskt medelvärde av dagens skattningar. Räkna sedan medelvärdet av dessa dagsvärden, med en röst per registrerad dag. Avrunda först i presentationen. Dagar utan skattning bidrar varken till summan eller nämnaren.
3. Behåll råa antal svar och antal olika dagar separat. Periodkortets min och max kommer från de enskilda svaren så att även variation inom dagen syns. Spridning över tid beräknas på dagsvärden.
4. Använd `src/lib/progress-mood.ts` för tidsfönster, dagssnitt och minimikrav. För varje jämförelsedel krävs minst fyra svar på minst tre dagar. Det befintliga veckokortet kräver tre svar på tre olika dagar per vecka. Dagbokens befintliga sjudagarsval jämför de första och sista tre dagarna. Inga nya periodval har införts.

| Val i Återblick | Trendens början och slut | Visningsfönster |
| --- | --- | --- |
| 30 dagar | 14 dagar vardera | 3 × 10 dagar |
| 90 dagar | 30 dagar vardera | 3 × 30 dagar |
| 180 dagar | 60 dagar vardera | 6 × 30 dagar |

Visningsfönstren täcker varje dag exakt en gång. Mellandelen ingår i periodens beskrivning men avgör inte skillnaden mellan början och slutet. En rullande halvårsperiod kan beröra sju kalendermånader. Även korta månader vid periodgränserna finns med. Ett månadssnitt kräver fyra svar på tre dagar.

För riktning används dagbokens befintliga gräns 0,75 skalsteg även i Återblick. Servern använde tidigare 0,35 för en mindre förändring. Från 0,9 använder servern den starkare formuleringen. Gränserna är försiktiga produktval utan medicinsk eller statistisk signifikans. Periodkortet och halvårsvyn får samma jämförelse från servern. Ett uteblivet värde betyder att jämförelsen saknar underlag.

## Täckning och teman

Insikter, tidslinje och kvällar använder exakt radantal mot mottagen mängd. Om totalen saknas eller avviker behandlas läsningen som begränsad. Tekniska fel har egna tillstånd. Jämförelser visas bara från den källa som har komplett underlag. En fullständig veckohämtning kan därför fortfarande beskriva veckan om en separat läsning av halvåret har kapats.

Läsgränserna på 500 dagboksrader per analys, 2 000 skattningar i tidslinjen och 500 kvällsrader finns kvar. Vid många äldre skattningar kan hela tidslinjen döljas även om de senaste veckorna skulle ha räckt. Överväg periodavgränsad hämtning och stabil paginering inför etapp 2. Behåll samma datumankare genom alla sidor och avstå från jämförelser om någon sida saknas.

För dagboksteman jämförs antalet texter med ett omnämnande delat med samtliga texter i respektive lika lång periodhalva. Kvällar räknas en gång per datum och tema. Jämförelsen gäller andelen registrerade kvällar med valet. Kvällskortet behåller spärren vid mindre än två kvällars antalsdifferens. Dessutom krävs minst 15 procentenheters andelsskillnad, som för textteman. Den försiktiga spärren kan dölja en ändrad andel vid lika antal träffar. Ett uteblivet omnämnande säger inget om huruvida en svårighet finns kvar.

Lättare dagar jämför fortfarande grupper av anteckningar med respektive utan högre skattningar. Det är en samförekomst i text, ingen utvecklingstrend eller förklaring. Bara uttryckliga hjälpsamhetsmarkeringar enligt PR #217 räknas som sådana.

## Syntetiska kontrollfall

| Fall | Före | Efter |
| --- | --- | --- |
| Fyra svar på första dagen och fyra på sista, 3 respektive 8 | Tydligt högre för 30, 90 och 180 dagar | Ingen riktning för någon period |
| Första delen har dagsvärdena 3, 9 och 9 med två svar på första dagen. Sista delen har 8 i snitt | 6 mot 8 | 7 mot 8 |
| Samma fall med 80 ytterligare nior på en redan registrerad dag | 8,86 mot 8, riktningen vände | Fortsatt 7 mot 8 |
| Begränsad läsning av två registrerade dagar | Trend för 30 och 90 dagar, tvåveckorsobservation för 90 och 180 | Inga jämförande insikter |
| 17 juni till 13 december 2026 | Juli till december | Juni till december |
| Ett kvällstema valdes 6 av 20 kvällar mot 4 av 6 tidigare | Oftare | Mer sällan, båda nämnarna syns |

## Integritet och nästa säkerhetsgranskning

- Insikter verifierar användare, ägarskap och aktuellt hälsosamtycke före läsningen och kontrollerar identitet och samtyckestid igen före svar. AI-berättelsens separata kontroll av AI-samtycke, urval, krisfilter och godkännande ligger kvar.
- Tidslinjen verifierar token och filtrerar på ägare. Den saknar insiktsruttens uttryckliga avvisning av anonyma auth-konton och kontroll av aktuellt hälsosamtycke före och efter läsning. Återkallelse tömmer insikterna men ger inte motsvarande garanti för redan hämtade diagram och veckodata. Kvällsrader läses i sidladdningen för inloggat konto utan motsvarande kontroll i den läsaren. Prioritera en separat säkerhets-PR som täcker alla konsumenter, befintlig inloggning, kontobyte, återkallelse och svar som kommer sent. Ingen utökad behörighet har införts.
- Insikter, tidslinje och kvällsmönster använder nu generiska fel eller status. De separata laddarna `diary-entry-count.ts` och `diary-activity-days.ts` loggar fortfarande hela felobjekt. Begränsa dessa i säkerhetsuppföljningen. Det finns ingen verifierad läcka av användartext i denna granskning. Händelsen för öppnade insikter skickar inte längre antal mönster eller sammanfattningsflagga. Själva händelsen är fortfarande villkorad av att innehåll finns och kan därför indirekt signalera det. Bedöm om händelsen ska tas bort i säkerhetsgranskningen.
- Produktionsloggar, analysleverantör, faktisk RLS och lagrade användaruppgifter har inte undersökts. All testning av analysen använder syntetiskt underlag.

## Verifiering

På oförändrad Windows-bas gav `npm run check` noll fel och varningar. Första enhetskörningen hade 3 345 godkända test, en timeout i webbplatskartan och ett schematest som inte kunde läsas. Med fyra arbetare passerade webbplatskartan och totalt 3 346 test. Schematestets skript hade CRLF vid shebang-raden. Efter byte till LF i en testkopia kvarstod ett antagande om Unix-sökvägar. På Linux gick samtliga 18 schematest igenom med samma innehåll och LF. Inga ändringar av schemakontrollen ingår.

Efter ändringen passerade typkontrollen och 3 384 test i produktionsbyggets enhetssvit på Linux. Tio isoleringstest för export kräver en tom PostgreSQL-databas och kördes inte. Webbläsartesterna för Återblick använder syntetiskt konto och lokala svar. Den fullständiga webbläsarsviten och manuell skärmläsargranskning ingick inte.
