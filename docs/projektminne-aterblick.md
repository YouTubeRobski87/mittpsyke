# Projektminne för Återblick

## Min plats borttagen (2026-12-25)

**Produktbeslut** – Återblick är en lugn reflektionsyta med tre flikar: Mina insikter (standard), Humör och mönster, Min utveckling. Perioderna 30 dagar, 3 månader och 6 månader är kvar. Stugmiljö, världsstadier, växande landskap, besökare och relationsnivåer är borttagna. Balder visas som en dekorativ bild i sidhuvudet.

**Data** – Ingen tabell, migration eller sparad rad är ändrad. `companion_presence_weeks`, `companion_daily_answers` och `user_metadata.world_progress` ligger kvar. Exporten är oförändrad. Sidan läser och skriver inte längre något av detta, och den hämtar inte längre streak, milstolpar eller aktivitetskarta. Endpointsen finns kvar.

**Länkar** – `/framsteg` öppnar Mina insikter. Gamla länkar med `?tab=place` gör samma sak.

**Uppföljning** – Veckonärvaron och de oanvända scenbilderna hanteras i egna PR:er. Frågekortet om vad världen förändras av är borttaget. Gamla svar ligger kvar.

## Det känns igen

**Plats** – Återblick → Insikter → Det som ofta fanns med under lättare dagar.

**Status** – Implementerat för granskning i `codex/aterblick-positive-feedback` från `82e440ed`. Fristående från F6.0 och F6.1. Ingen produktionsändring.

### Produktbeslut

Användaren äger tolkningen. Kortet frågar ”Känner du igen det här mönstret?” och ger **Det känns igen** och **Det här stämmer inte** samma utformning. **Visa underlaget** ligger kvar direkt på kortet. **Fler val** öppnar **Byt namn**.

Efter sparning ersätts frågan av **✓ Du känner igen det här** och det positiva valet av **Ångra bekräftelse**. Ett misslyckat försök behåller tidigare läge. Vid förlorat svar kan sparningen ha gått igenom. Användaren kan upprepa samma val eller ladda om för att läsa kontots värde.

Igenkänningen gäller temat över perioder. Ett namnbyte behåller den. Vid ändrade antal och andelar räknas underlaget om som tidigare. Om temat faller bort från urvalet försvinner även markeringen från vyn. Den visas igen om samma tema åter kvalificerar sig. Vid ändrad betydelse bör temat få ett nytt tekniskt id. Att avvisa temat rensar markeringen och döljer temat enligt tidigare beteende. **Visa igen** återställer det neutralt.

### Implementation och integritet

- `src/lib/progress-theme-overrides.ts` utökar befintliga `progress_theme_overrides` med `lighterDaysRecognized?: true`. En post per ursprungligt tema-id. Dold status har företräde. Ångra tar bort flaggan och tomma poster städas bort.
- `src/routes/api/diary/insights/+server.ts` lägger bara till igenkänning på visningskopior efter analys och urval. Inga ändrade trösklar, humörvärden, inlägg, rekommendationer eller AI-anrop. Se [beräkningsgrunden](aterblick-analysgrund.md).
- PUT på samma endpoint verifierar token, konto och samtycke, läser aktuella korrigeringar och skriver endast det aktuella metadatafältet via Supabase Auth med samma token. Kontots id i anropet används för kontroll. Auth avgör ägarskap. Ingen ny tabell, migration eller ändring av RLS. Befintliga dagboksläsningar använder fortsatt användarens token och id-filter.
- Svaren är privata med `no-store`. Ingen ny klientlagring eller analysrapportering. Befintliga `watchDiaryAccess` rensar vid kontobyte och utloggning. Kortet avbryter pågående anrop vid avmontering. Exporten omfattar redan metadatafältet och kontoradering tar bort Auth-kontot.
- Temats id kan i sig vara känsligt. Supabase kan inkludera användarmetadata i sessionens JWT. Hantera därför sessionen som privat. För igenkänning sparas ingen kopia av underlaget, datum eller fritext. Metadata används aldrig som behörighetsbevis.
- Upprepade val är idempotenta. Kortet spärrar parallella ändringar under sparning. Insikts-API:t köar skrivningar per verifierat konto inom samma serverprocess. Se kvarstående begränsning nedan.

### Bilder med syntetiska data vid 390 px

[Före](screenshots/aterblick/fore.png) · [Efter](screenshots/aterblick/efter.png) · [Bekräftat](screenshots/aterblick/bekraftat.png)

### Lokal verifiering av bb560aeb

- Riktad körning av Återblick och insikts-API gav 220 godkända tester. Slutlig enhetssvit via `npm run build` gav 3 464 godkända, 10 överhoppade och inga fel. Produktionsbygget godkänt. `npm run check` gav 0 fel och 0 varningar.
- Syntetiska Auth-svar för två konton och en ny session. API-testet jämför hela analyssvaret före och efter igenkänning med enbart visningsflaggan borttagen. Testar även namnbyte, upprepning, ångra, avvisning, återvisning, ändrat underlag och återkallat samtycke.
- Chromium på riktiga Återblickssidan med syntetiska uppgifter. Kontroller vid 320, 375, 390, 430, 768 och 1 280 px med 100 och 200 procent textstorlek, inklusive knappöverlappning och kortets bredd. Verifierade fokus, tangentbord, tillgänglighetsträd, kontrast på ångraknappen, dubbelklick, omladdning, nätfel vid ångra, nytt försök, kontobyte och utloggning.
- Flikar, diagram och underlag godkända. Lokala Chromium gav tomt resultat med `--dump-dom`. Playwright läste därför sidans DOM i Chromium åt samma test. Sidtestet nådde tidsgränsen under parallell belastning och gick igenom separat med ordinarie tidsgräns.
- Appen är permanent mörk. Ljusa färgvariabler simulerades för det bekräftade läget. Ingen manuell provning med fysisk mobil eller uppläsande skärmläsare. Ingen produktionsdata, livekonton eller livekontroll av RLS. Granskningen gäller kod och syntetiska svar.

### Slutkontroll av PR #229 efter granskning av bb560aeb

**Sparknappen.** Båda svaren använder nu HTML-attributet `disabled` under sparning. Den positiva knappen gäller även ångra. Om webbläsaren släpper fokus återfår knappen det efter sparförsöket så länge användaren inte har flyttat vidare. Chromium-testet höll svaret öppet och kontrollerade inaktivering, statusen ”Sparar…”, tillgänglighetsträdet, Enter, mellanslag, upprepade klick och en enda skrivning. Efter nätfel fanns felmeddelandet kvar och det gick att försöka igen. Ingen manuell skärmläsarprovning.

**Samtidiga sessioner.** Regressionstestet låter två syntetiska sessioner för samma konto läsa identiska utgångsvärden innan någon skriver. På bb560aeb svarade båda med 200 men ett temaval försvann. Nu väntar varje anrop på sin tur inom samma serverprocess. Det läser sedan om temaval och verifierar konto och oförändrat samtycke före skrivning. Kön frigörs även vid fel. Testet verifierar båda markeringarna, befintligt temanamn och att endast `progress_theme_overrides` skickas i metadatauppdateringen. Övriga inställningar och samtycke bevaras i den simulerade Auth-tjänsten.

**Kvarstående risk.** Supabase Auth ersätter hela det nästlade fältet. Kön omfattar bara denna endpoint i en serverprocess. Olika instanser, andra skrivvägar eller en sen skrivning efter timeout kan fortfarande ge förlorade uppdateringar. Utred separat en atomär uppdatering per konto och tema med versionskontroll i ett gemensamt datalager. Ingen databas- eller autentiseringsändring i PR #229.

**Resultat.** 49 riktade tester godkända. Sidtestet i Chromium gick igenom isolerat efter ett lokalt Svelte-serverfel i första körningen. Typkontrollen gav 0 fel och 0 varningar. Produktionsbygget gick igenom med 3 465 godkända och 10 överhoppade enhetstester. [CI för respektive commit i PR #229](https://github.com/YouTubeRobski87/mittpsyke/pull/229/checks).
