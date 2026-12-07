# MittPsyke F7E – samtycke för regelbaserade insikter i Återblick

**7 december 2026.** Arbetsbranch `codex/f7e-progress-consent-hardening`, baserad på `origin/main` vid `891c5e946f08459f75793985c4a51388c1aab230`. F7D visade HTTP 200 med testkontots egen analys efter återkallat hälsosamtycke. Produktionsprov av F7E väntar på separat granskning och driftsättning.

## Rotorsak och avgränsning

`GET /api/diary/insights` i `src/routes/api/diary/insights/+server.ts` verifierade `x-mittpsyke-sensitive-consent` med `hasSensitiveConsentHeader(request)`. Hjälparen jämför headern med en fast policyversion. Samma header är därför giltig före och efter en återkallelse. `supabase.auth.getUser()` verifierade identiteten, och `loadProgressRows` begränsade frågan till den identiteten. Endpointen använde användaruppgifterna för ägarskap och temakorrigeringar men kontrollerade aldrig Auth-postens hälsosamtycke. Återblicks egen samtyckesknapp sparade dessutom sitt val enbart i lokal lagring.

F7A:s inloggade AI-chatt läser det aktuella hälsosamtycket från Supabase Auth och kontrollerar ett separat chattsamtycke. Den jämför hälsosamtyckets tidsstämpel och verifierar samtyckena på nytt kring modellgenereringen. Ett nytt godkännande kan därmed användas för nästa anrop utan att återuppliva ett pågående anrop från ett tidigare samtycke. F7E använder samma mönster för hälsosamtycket. Den regelbaserade analysen har inget separat AI-samtycke.

| Annan yta | Kontroll i main och omfattning för F7E |
| --- | --- |
| `POST /api/diary/insights/period-summary` | Läser hälsosamtycket via Auth, kräver separat dagboks-AI-samtycke och läser om aktuella samtycken kring modellgenereringen. Förhandsvisningens GET gör ingångskontrollen och visar ett urval av användarens egna anteckningar. Båda använder `private, no-store`. |
| `POST /api/diary/create` och `POST /api/evening-checkins` | Har samma versionsheader som enda hälsosamtyckeskontroll, utöver verifierad Auth-identitet. Det gäller skrivning av egna uppgifter och medför en motsvarande risk för gammal header. Kartlagt i koden. F7E ändrar endast utlämning av härledda insikter. Det separata skrivflödet behöver ett eget granskningsbeslut. |
| Dagboksreflektion, incheckningsreflektion och Dagens fråga | Läser respektive serverlagrat funktionsspecifikt AI-samtycke. Dessa vägar använder egna villkor och ingår inte i ändringen. |
| Egna anteckningar, tidslinje och övriga kontodata | Läsningen av ägda anteckningar och registrerade humörvärden följer befintlig autentisering och ägarskap. Den ska förbli tillgänglig när regelbaserad analys spärras. |

[Tidigare endpoint på main](https://github.com/YouTubeRobski87/mittpsyke/blob/891c5e946f08459f75793985c4a51388c1aab230/src/routes/api/diary/insights/%2Bserver.ts) · [AI-chatten](https://github.com/YouTubeRobski87/mittpsyke/blob/891c5e946f08459f75793985c4a51388c1aab230/src/routes/api/chat/%2Bserver.ts)

## Implementation och cache

- Endpointen behåller versionsheadern som ingångskrav. Den kräver också ett giltigt hälsosamtycke för det verifierade kontot från en aktuell Auth-läsning före frågan mot dagboken. Den läser om Auth före utlämningen och jämför ägare, policy och samtyckets tidsstämpel. Avsaknad, återkallelse, ändrad samtyckespost eller Auth-fel stoppar svaret utan analyspayload.
- Den befintliga klienten med användarens bearer-token och `loadProgressRows(supabase, user.id, period)` bevarar både ägarskapsfiltret och användarens RLS-kontext. Analysalgoritmer, dataurval och svarets tre innehållsfält är oförändrade.
- Ingen lagrad eller serverintern cache för analyssvaret hittades. Klienten behöll senaste svaret för vald period i komponentminnet. API-svaret saknade en uttrycklig HTTP-cachepolicy. Samtliga svar får nu `Cache-Control: private, no-store`, och klienten hämtar med `cache: 'no-store'`.
- Återblick sparar ett uttryckligt nytt val via den befintliga Auth-vägen. Vid ändrat samtycke, fokus och återgång ur webbläsarens navigeringscache tömmer sidan analysen, avbryter pågående läsning där det går och ignorerar svar från en tidigare läsning. En ny Auth-läsning avgör om analysen kan laddas igen. Inga anteckningar eller historiska analyser raderas.

## Verifiering

- Åtta nya endpointprov täcker ägarskap, giltigt samtycke, samma gamla header och token efter återkallelse, ändrad status under pågående analys, nytt samtycke, HTTP-cache och Auth-fel. På ren main föll sex av åtta, bland annat det observerade utfallet HTTP 200 efter återkallelse. Med ändringen passerade samtliga åtta.
- Ett nytt Chromium-prov med två flikar använder den riktiga Återblickssidan och syntetisk Auth. Det verifierar att ett gammalt lokalt samtycke inte öppnar insikterna, att ett uttryckligt val sparas i Auth, att en återkallelse tömmer visningen och avbryter en pågående läsning samt att ett nytt val öppnar vyn igen. Provet passerade. Sju befintliga Chromium-prov för chattåterkallelse, Återblicksflikar och dagboksutkast passerade.
- Riktade prov för Återblick, dagbok och chatt: 327 godkända i 27 sviter. AI Evaluation Suite: 130 godkända. `npm run check`: 0 fel och 0 varningar. `npm run check:schema`: godkänd.
- `npm run build` nådde prebuild med 3 293 godkända och åtta redan överhoppade tester. Importen i `tests/schema/schema-verification.test.ts` gav `SyntaxError: Invalid or unexpected token` innan dess tester kördes. Samma fel reproducerades på ren main i Windows och i Linux. Den direkta produktionskompileringen `npx vite build` med Node-adaptern gick igenom i Linux. Schematest och byggkedja ändrades inte.

## Produktionsverifiering efter godkänd driftsättning

1. Återanvänd de två reserverade syntetiska kontona och deras befintliga rapportundantag. Använd separata profiler och blockera GA4, GTM och Ahrefs före första besöket. Håll provet till syntetiska uppgifter och sanerade statuskoder.
2. Logga in med konto A i två flikar. Bekräfta först en giltig insiktsläsning med HTTP 200 och `Cache-Control: private, no-store`. Återkalla i Inställningar och kontrollera att den gamla fliken döljer tidigare innehåll och får HTTP 403 även med samma bearer-token och header. Verifiera att ett överlappande anrop saknar analyspayload när återkallelsen bekräftades före utlämningen. Vid osäker tidsordning, förlita dig på den styrda lokala regressionen och redovisa produktionsprovet som ej verifierat.
3. Godkänn på nytt via Återblick och verifiera en ny HTTP 200. Kontrollera att egna sparade anteckningar går att läsa under hela provet, att konto A och B bara får sina egna data och att de separata AI-samtyckena fortfarande krävs.
4. Verifiera att kanten inte återanvänder ett gammalt insiktssvar. Vid återkallelse på en annan enhet kan den redan renderade sidan behöva återfå fokus eller göra nästa läsning för att tömma klientminnet. Servern spärrar nya svar från återkallelsen och kontrollerar fram till sista Auth-läsningen före utlämning. Information som redan visats kan ha kopierats av användaren.

Leverantörskontrollerna och retentionutredningen ligger utanför F7E. Testkontona och deras data lämnades kvar. Produktionsåtkomsten vid releasegranskningen begränsades till skrivskyddad katalogmetadata.

## Releasegranskning och underlag för F7F

- Vid granskningen pekade nyhämtad `origin/main` fortfarande på `891c5e946f08459f75793985c4a51388c1aab230`. Hela F7E-diffen granskades. Den styrda serverregressionen verifierar att en återkallelse följd av ett nytt godkännande under samma begäran lämnar den gamla begäran spärrad. Nästa begäran får använda det nya godkännandet. Det befintliga schematestfelet redovisas ovan. Test, skript och byggkedja har lämnats orörda.
- Vid releasegranskningen passerade 37 prov för länkade och egna dagboksanteckningar, dagbokens laddningstillstånd och Återblicks samtycke. AI Evaluation Suite passerade med 130 prov.
- Sex Chromium-prov passerade när Återblicks samtyckesprov och dagbokens utkastsvit kördes tillsammans. Återblicks prov håller även kvar en redan mottagen svarskropp över återkallelsen. När kroppen släpps fortsätter vyn att vara tom och analysfältet läses aldrig. Testets Vite- och SvelteKit-utdata ligger i en egen tillfällig katalog så att det kan köras parallellt med dagbokens svit.
- Båda oförändrade skrivhandlers kördes lokalt med syntetisk indata, ett verifierat syntetiskt konto med återkallat hälsosamtycke och en ersatt lagringsadapter utan databasanslutning. För både dagbok och kvällsincheckning gav ett anrop utan header 403 utan skrivförsök. Med den tidigare giltiga headern nådde båda sin normala insert-väg för det egna kontot. Dagboksskapandet gav 200 och kvällsincheckningen 201 med testadaptern. Detta reproducerar luckan i applikationslagret. Ingen produktionsskrivning gjordes.
- En skrivskyddad kontroll av produktionskatalogen visade att RLS är aktiverat, att den autentiserade rollen får använda insert och att de berörda tabellerna saknar aktiva egna triggers. Insert-policyn för dagbok kontrollerar ägare. Kvällsincheckning kontrollerar ägare och dagens Stockholmsdatum. Båda SELECT-policyerna begränsar åtkomsten till ägaren. Katalogkontrollen visar inget extra samtyckeskrav i dessa lagringsgrindar. Ett fullständigt skrivprov i produktion är fortfarande oprövat. Inga användarrader lästes vid katalogkontrollen.
- Föreslaget F7F ska verifiera aktuellt hälsosamtycke på servern för dessa två sparflöden, granska direkta lagringsvägar och ge det gamla flikscenariot egna regressioner. Befintlig läsning av egna anteckningar och separat AI-samtycke ska fortsatt verifieras. F7E ändrar inte skrivhandlers, deras tabeller eller RLS.
