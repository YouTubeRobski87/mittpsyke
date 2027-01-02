# Slutlig oberoende granskning: Återblicks AI-urval

**Datum:** 2027-01-01  
**Beslut:** **NO-GO för commit och PR i nuvarande skick.** De tidigare funktionsfynden är åtgärdade. Däremot är kravet att sticky-raden upptar högst 30 % av skärmhöjden inte säkrat för kort skärm tillsammans med 200 % text. Den ordinarie parallella webbläsarsviten är dessutom röd i min körning. Den seriella sviten är grön, men ersätter inte utan vidare den ordinarie testgaten. Inget fel har rättats inom denna granskning.

## Verifierad arbetsmiljö och omfattning

- Worktree: `E:/mittpsyke-worktrees/aterblick-urval`; branch: `claude/aterblick-urval-main`; HEAD: `98f369c7acbf5111ddbd96e3342d346e16150ccc`.
- Ingenting var stagat eller committat. Lokal `origin/main` låg två commits före HEAD (`git rev-list --left-right --count HEAD...origin/main` gav `0 2`). De två lokalt kända committen, `542c637c` och `d2245edb`, tillför bara `docs/qa/2027-01-01/prioritering-och-status.md`. Ingen `fetch` gjordes.
- Jag läste `AGENTS.md`, produkttilläggen, överlämningen, båda tidigare Codexrapporterna och Claudes slutkorrigering. Jag granskade även de otrackade testfilerna. Endast två produktionsfiler är ändrade: `ConsentGate.svelte` och `PeriodSummaryCard.svelte`. Endpoint, serverns AI- och urvalslogik, databasfiler och GA4-filer saknar diff. GA4 är fortsatt avstängt i den granskade källan; driftsatt miljö har inte kontrollerats.
- `git diff --check` returnerade 0. Git varnade endast för eventuell framtida LF/CRLF-konvertering.

## Fynd

| Prioritet | Evidensstatus | Fynd och konsekvens | Referens |
|---|---|---|---|
| **P2** | **Uppmätt vid 390 × 760; stark kodslutsats för kortare höjder, ej direkt webbläsarmätt där** | Vid 34 px rottext är sticky-raden **203 px** hög, vilket är 26,7 % av 760 px. Höjden styrs av text, bredd och padding. Enda höjdberoende regeln i komponenten ändrar `position` till `static` först vid **520 px**. Vid samma 390 px bredd och exempelvis **600 px höjd** skulle 203 px bli **33,8 %**, över det uttryckliga 30 %-kravet, medan raden fortfarande är sticky. Det godkända undantaget från tidigare **160 px** omfattar inte 30 %-taket. Testmatrisen provar kort höjd och 200 % text var för sig, aldrig tillsammans. Mät kombinationen direkt och rätta om slutsatsen bekräftas. | `src/lib/components/progress/PeriodSummaryCard.svelte:1018–1049`; `tests/runtime/period-summary-selection.browser.test.ts:30–39,195–220` |
| **P2, testgate** | **Verifierat testutfall; rotorsak okänd** | Ordinarie `npm run test:browser` gav **10/16 filer, 56 godkända, 2 fallerade och 48 överhoppade tester**. `my-reflections` överskred `page.goto`-gränsen 60 s vid `/dashboard/reflektioner`. Ett test i `progress-health-withdrawal` och hooks i fyra andra sviter nådde sina tidsgränser. Den seriella körningen gav 106/106. Det talar för känslighet vid parallella isolerade servrar, men bevisar varken maskinbelastning som rotorsak eller att leveransen omöjligen bidrar. Det finns ingen jämförbar parallell baslinjekörning på oförändrad branch i denna granskning. | `tests/runtime/my-reflections.browser.test.ts:60–90`; `tests/runtime/progress-health-withdrawal.browser.test.ts:125`; loggarna nedan |
| **P3** | **Verifierad testprecision; aktuell produktstorlek godkänd i fixturen** | Storleksassertionen accepterar `43.5 × 43.5` px trots projektkravet **44 × 44**. Både `.consent-check` och `.consent-actions button` finns i målmängden, och grinden kräver dessutom att båda noderna hittas. Egen Chromiumkörning mätte etiketten till minst 44 px höjd i de sex fallen och knappen till minst 45 px vid vanlig text. Skärp toleransen i ett senare testuppdrag. | `tests/runtime/period-summary-selection.browser.test.ts:149–159,405–419` |
| **P3, dokumentation** | **Verifierat mot källan** | Slutkorrigeringens lista över sju `ConsentGate`-användare namnger två komponenter som inte renderar grinden och räknar inte de dubbla instanserna i dagboken och Återblickskortet. Kommentaren till CSS-regeln anger dessutom äldre 16 px-fixturvärden (35/42 px), medan rapportens korrigerade 17 px-mätning anger 37/45 px. Detta ändrar inte samtyckeslogiken. Korrigera dokumentationen vid nästa tillåtna ändring. | `src/lib/components/ConsentGate.svelte:194–205`; `docs/qa/2027-01-01/aterblick-ai-urval-slutkorrigering.md`, avsnitt 0 och 2 |

Inget öppet **P1**-fynd har verifierats i denna omgång.

## Status för tidigare granskningsfynd

| Tidigare fynd | Slutstatus och underlag |
|---|---|
| P1, datum efter bortval | **Åtgärdat.** `includedFirstDate` och `includedLastDate` beräknas från `includedEntries`. Chromiumtestet väljer bort första och sista posten och kontrollerar 38 poster, nytt intervall och `omit: ["post-1", "post-40"]` i POST (`PeriodSummaryCard.svelte:102–110`; browsertestet cirka `:340–399`). Servern beräknar samma gränser efter `omit`. |
| P2, 403 `ai-consent` låste vägen ut | **Åtgärdat.** Tillbaka och Avbryt visas även med grinden. `confirmed` nollställs och fokus flyttas till rubriken. Testet ser inget andra POST-anrop efter mockad 403 (`PeriodSummaryCard.svelte:262–270,649–693`). |
| P2, bristfällig tillgänglighetstäckning | **Delvis åtgärdat.** Sex Chromiumfall mäter båda dimensionerna för synliga kontroller, fokusöverlapp och CSS-kontrast. Testet använder huvudsakligen `.focus()` och syntetisk Escape; verkliga tangenttryck i den fullständiga appen är fortfarande inte oberoende verifierade. 43,5 px-toleransen kvarstår. |
| P3, månadskortets kontur | **Åtgärdat i fixturen.** Lokalt färgtoken ger uppmätt kontrast **3,13:1** mot intilliggande yta vid mörkt tema. Global `--border` ändrades inte (`PeriodSummaryCard.svelte:725–737,937–939`). |
| Omgranskningens P2, sticky osynlig vid 200 % | **Åtgärdat för uppmätt 390 × 760.** Raden ligger nu direkt i kortet och syns vid 557–760 px; fokusmarginalen är 238 px mot radens 203 px. Den nya kombinationen kort skärm och 200 % är öppen enligt fyndet ovan. |
| Omgranskningens P2, `ConsentGate`-tryckytor | **Åtgärdat i uppmätt fixtur.** Den gemensamma CSS-regeln sätter `min-height: 44px` på etikett och knapp. Båda ingår i testets mätning. Andra användningsställens faktiska pixelytor har inte mätts separat. |
| Dagbokens Escape-fokus | **Separat olöst intermittent avvikelse.** Den tidigare Codexkörningen fick tom `activeElement.textContent` efter Escape (`diary-draft-protection.browser.test.ts:300`). Det aktuella seriella fallet passerade. Vilket element som fick fokus vid felet och varför är inte belagt; dagbokens kod och assertions är orörda. |

## Funktion, samtycke och ConsentGate

**Verifierat i kod och befintliga/riktade tester:** Endpointens `loadSummaryRows` använder ingen av Återblickssidans periodgränser. Den läser högst de senaste **1 000** dagboksraderna och redovisar `truncated` om fler finns; det taket är en befintlig del av kontraktet (`progress-rows.ts:61–83`). Urvalet sorteras kronologiskt och sprids till högst **40** poster (`progress-period-summary.ts:112–175`); miniminivån **5** finns både i klient och server. Månadsgrupperna följer den kronologiska listan. Individuellt val, hela månader, markera/avmarkera alla och månadsvis mellanläge fungerar i Chromiumfixturen. Varje ändring av valt underlag sätter `confirmed = false` (`PeriodSummaryCard.svelte:331–349`).

GET hämtar en förhandsvisning utan AI-anrop. POST kan bara nås efter den uttryckliga kryssrutan; body behåller `snapshotId`, `confirmed: true` och `omit` (`PeriodSummaryCard.svelte:195–255`). Servern validerar snapshot, bortval, antal, hälsosamtycke, dagbokens AI-samtycke och rate limit före AI-anropet samt samtycke och oförändrat underlag efteråt (`+server.ts:64–170`). 409, 422 och 429 har befintliga servertester; i klienten är deras grenar kodgranskade, men 409/429 är inte körda i den nya Chromiumfixturen. Resultatsteget flyttar fokus och visar källa; `SummaryReflections` för sparade reflektioner finns kvar. Kontobyte, utloggning och återkallat samtycke tömmer tillståndet. Den ändrade hälsosamtyckesfilens två webbläsarfall passerade seriellt. Inga verkliga anteckningar eller produktionsanrop användes.

`ConsentGate` har exakt **sju renderingsställen**: `ChatWindow.svelte:1223`, `LocalEntriesImportPrompt.svelte:158`, `PeriodSummaryCard.svelte:495,656`, `dagbok/checkin/+page.svelte:1377,1465` och `framsteg/+page.svelte:755`. Diffen i den delade komponenten är enbart kommentaren och CSS-regeln på `:202–205`; inga props, texter, funktioner eller samtyckeskrav ändrades. Appens vanliga rotstorlek är **17 px** (`src/app.css:134`); fixturen provar **34 px** som simulerad 200 % text. Den gemensamma regeln träffar alla instanser, men de sex andra instansernas layout har inte kontrollerats visuellt en och en. Claudes uppgift att testet faller när regeln tas bort är inte självständigt upprepad, eftersom uppdraget förbjuder kodändring även för prov.

## Tillgänglighet: verifierat och kvarstående

I Chromiumfixturen passerade 320, 390, 768 och 1440 × 760 px samt 320 × 480 px och 390 × 760 px vid 34 px rottext. Vid vanlig text mättes sticky-raden till **68 px**, vid 200 % till **203 px** på 760 px hög skärm. Den senare höjden är ett dokumenterat undantag från det tidigare 160 px-taket och uppfyller där **30 %**. Vid 320 × 480 är raden statisk och kan rullas fram. Fokuserade synliga kontroller i fixturens hopfällda urval hamnade inte bakom raden, och akut hjälp överlappades inte. Beräknade färger gav **3,13:1** för månadskort och radkontur, minst **6,44:1** för mätta texter. Samtyckesetiketten mättes bland annat till **1355 × 44 px** vid 1440 px, godkännandeknappen till **226 × 45 px**. Detta är avgränsade fixturmätningar, inte bevis för full WCAG 2.2 AA-efterlevnad.

**Ej verifierat här:** den kombinerade korta skärmen med 200 % text, webbläsarens native zoom eller native textförstoring, skärmläsare, grov pekare i ett automatiserat test, en fullständigt inloggad `/framsteg` med sidans alla element, verklig tangentbordssekvens med Tab/Shift+Tab/Retur/Mellanslag/Escape och fokusåterställning i den fulla appen. 320 px bredd är en omflödesapproximation, inte ett eget prov av 400 % browserzoom. Worktreen saknar `.env` för full appkörning. Claudes manuella tangentbordsprov är redovisat i deras rapport, men inte upprepat oberoende här.

## Egna testresultat och seriell kontra parallell körning

Alla kommandon kördes i `E:/mittpsyke-worktrees/aterblick-urval`. För Chromium sattes `$env:CHROME_BIN='C:/Program Files/Google/Chrome/Application/chrome.exe'`, `$env:TEMP='E:\mittpsyke-tmp-tests'` och `$env:TMP='E:\mittpsyke-tmp-tests'`.

| Kommando | Faktiskt resultat |
|---|---|
| `npm run check` | **Godkänt**, 0 fel och 0 varningar. |
| `npx vitest run --disableConsoleIntercept tests/runtime/period-summary-selection.browser.test.ts` | **Godkänt**, 1/1 test med sex viewportfall; syntetiska poster och mockad AI. |
| `npm run build` | **Godkänt**; prebuild **250 testfiler, 3 029 godkända, 18 överhoppade**, klient/server och adapter-node färdiga. |
| `npm run test:browser` | **Ej godkänt**: 10/16 filer, 56 godkända, 2 fallerade, 48 överhoppade; **229,48 s**. `my-reflections` nådde inte `load` inom 60 s, ett fall i `progress-health-withdrawal` och fyra filhooks överskred sina tidsgränser. |
| `npm run test:browser -- --no-file-parallelism` | **Godkänt**: 16/16 filer, **106/106 tester**, **680,75 s**. `my-reflections` tog **57,435 s** som helt test; det anger inte hur lång just `page.goto` var. |
| `git diff --check` | Exit 0; endast radslutsvarningar. |

Fullständiga körloggar finns utanför worktreen i `E:/mittpsyke-tmp-tests/codex-final-browser-parallel.log` och `E:/mittpsyke-tmp-tests/codex-final-browser-serial.log`. Resultatskillnaden och tidsgränsfelen i flera oberoende sviter är förenliga med konkurrens mellan isolerade testservrar. De **fastställer inte** processorlast eller testuppställning som rotorsak. `my-reflections` och dess route är oförändrade i diffen, och dess seriella test passerade, så en direkt produktregression är mindre sannolik; den är inte utesluten utan kontrollerad baslinje och bättre tids- och serverloggning. Ingen tidsgräns, konfiguration eller assertion ändrades för att få den seriella sviten grön.

## Slutlig gitstatus och diffstat

Spårat (`git diff --stat`):

```text
 src/lib/components/ConsentGate.svelte              |  14 +
 .../components/progress/PeriodSummaryCard.svelte   | 532 +++++++++++++++++++--
 src/routes/framsteg/period-summary-card.test.ts    |  12 +-
 .../progress-health-withdrawal.browser.test.ts     |   2 +
 4 files changed, 513 insertions(+), 47 deletions(-)
```

Otrackat: `src/routes/framsteg/period-summary-selection-presentation.test.ts`, `tests/runtime/period-summary-selection.browser.test.ts`, de två tidigare Codexrapporterna, Claudes två korrigeringsrapporter, fyra bilder under `docs/qa/2027-01-01/bilder/` och **denna rapport**. Inget stagat. Inga andra produktionsfiler har ändrats. Den gamla worktreen `E:/mittpsyke-main` har inte ändrats av denna granskning.

## Rekommenderade nästa steg och leveransbeslut

1. Prova **390 × 600 och 390 × 480 med 34 px rottext** i samma Chromiumfixtur och i full app när testmiljön tillåter det. Säkerställ 30 %-taket även i kombinationen; rätta produktkoden endast i ett separat, godkänt uppdrag om den uppmätta avvikelsen bekräftas.
2. Utred ordinarie parallell testgate med sparade server- och navigeringstider samt en jämförbar baslinje. Behandla `my-reflections` och dagbokens intermittent avvikande fokus separat. Förläng inte gränser eller försvaga assertions utan förklaring.
3. I ett senare testuppdrag: kräv exakt **44 × 44 px**, rätta listan över `ConsentGate`-instanser och den föråldrade CSS-kommentaren. Prova native zoom, verkliga tangenter, grov pekare och skärmläsare på en fullständig app innan breda tillgänglighetspåståenden görs.

**Leveransbeslut: NO-GO för commit och PR tills 30 %-frågan är direkt avgjord och den ordinarie röda testgaten har en förstådd, dokumenterad hantering.** Ingen kod, befintlig testfil, staging, commit, push, PR, rebase, merge, fetch, pull eller deploy har utförts i denna granskning. Ytterligare åtgärder väntar på Robbans uttryckliga godkännande.
