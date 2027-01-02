# Riktad slutverifiering: Återblicks AI-urval

**Datum:** 2027-01-02
**Beslut:** **GO för commit och PR som granskningsbar leverans. NO-GO för merge och produktionssättning tills obligatorisk CI är grön och PR-granskningen är klar.** Detta är ett granskningsbeslut, ingen åtgärd i Git. Inga blockerande produktfynd hittades i den riktade verifieringen. Den ordinarie parallella webbläsarsviten är fortfarande röd lokalt; den får inte hoppas över vid merge.

## Omfattning och arbetsläge

Worktree `E:/mittpsyke-worktrees/aterblick-urval`, branch `claude/aterblick-urval-main`, HEAD `98f369c7acbf5111ddbd96e3342d346e16150ccc`. Inget stagat eller committat. Jag läste §T0–T9 i `aterblick-ai-urval-avslutande-korrigering.md`, senaste komponenten och testerna samt baslinjeloggarna. Detta var en riktad kontroll av korrigeringarna, inte en ny fullständig produktgranskning. Den gamla worktreen och baslinjeworktreen ändrades inte.

## Verifierade resultat

| Kontroll | Resultat och evidens |
|---|---|
| **Ord och omflöde** | `overflow-wrap: anywhere` finns på hela `.period-summary` (`PeriodSummaryCard.svelte:791`). Den ändrar varken textinnehåll eller `font-size` och inför ingen dold overflow. Den befintliga två-radersklippningen för valbara anteckningars förhandsrad är avsiktlig och har en väg för att visa hela texten (`:939–943`). Chromiumfixturens exakta `scrollWidth <= clientWidth` passerade vid 320 × 600 och 320 × 480 med 34 px rottext samt övriga provade bredd/höjder. Den tillhörande bilden visar läsbart brutna ord vid 320 px. Ingen oönskad effekt syntes i de provade storlekarna; en komplett app eller alla möjliga texter har inte provats. |
| **14 skärmfall** | `CASES` innehåller sex fullständiga fall och åtta extra radfall (`period-summary-selection.browser.test.ts:32–56`). `noOverflow('utgångsläge')` och `noOverflow('urval')` körs före `if (!rowOnly)` i samtliga 14 (`:344–349,456`). Villkoret begränsar efterföljande funktionssteg i de åtta extra fallen; det hoppar inte över flödeskontrollen. Egen Chromiumkörning gav `PASS` för alla 14, plus stabilitet och avmontering. |
| **30 % och återgång** | Komponentens uppmätta höjder ligger i `$derived(viewportHeight > 0 && stickyHeight > viewportHeight * 0.3)` (`PeriodSummaryCard.svelte:74`); CSS-klassen gör raden statisk när den är för hög (`:1101–1103`). Vid **390 × 700, 34 px** mätte jag **203 px, 29 % och sticky**. Vid **390 × 667** var den **203 px, 30,4 % och statisk**. Vid 390 × 600/521/520/480 och 320 × 600/480 var den också statisk och kunde rullas fram helt. Svepet växlade tillbaka till sticky när höjd, bredd eller textstorlek åter gav plats, utan uppmätt fladder. Den äldre regeln för högst 520 px gör raden statisk även om den i sig är under 30 %; detta är en avsiktlig extra gräns för mycket låga skärmar, inte ett brott mot taket för *fastnålad* rad. |
| **Verkliga browserhändelser** | Jag skapade en separat kopia av fixturen i `E:/mittpsyke-tmp-tests/codex-observer-verify/`, utanför arbetsworktreen. Där togs båda manuella `dispatchEvent(new Event('resize'))` bort. Med Playwright i riktig headless Chromium och samma monterade produktionskomponent registrerades **18 verkliga `ResizeObserver`-callbackar** och **20 verkliga `resize`-händelser**. Svepet passerade med sticky → statisk → sticky även när textstorleken ändrades utan syntetisk resize. Detta täpper till den uttryckliga bevisluckan i §T4. Fixturens logg är `E:/mittpsyke-tmp-tests/codex-observer-verify/run.log`. |
| **Uppstädning** | Komponentens effekt skapar en observerare och en resize-lyssnare samt kopplar ned båda i cleanup (`PeriodSummaryCard.svelte:76–92`). Det befintliga `stadning`-fallet ersätter metoderna med räknare **före montering** och kräver 1/1 när urvalet visas och **0/0 efter `unmount`** (`period-summary-selection.browser.test.ts:306–340`). Det passerade i egen Chromiumkörning. Detta verifierar avmontering; upprepade mount/unmount-cykler i full app är inte provade. |
| **Tidigare funktionsfynd** | Den senaste komponenten härleder datum från `includedEntries` (`:137–140`), nollställer `confirmed` vid urvalsändring och `403 ai-consent` (`:295–296,362–378`), behåller synliga Tillbaka/Avbryt (`:723–726`) och skickar `snapshotId`, `confirmed: true`, `omit` först via POST efter godkännande (`:270–285`). De sex fullständiga Chromiumfallen kontrollerar detta fortsatt. Endpoint, serverns AI-kontrakt, databas och GA4 saknar diff. GA4 är fortsatt avstängt. |
| **Assertions** | Tryckytetaket är nu exakt **44 × 44 px** (`period-summary-selection.browser.test.ts:176–184`). Reservläget kan inte dölja en för hög fastnålad rad: om raden är sticky krävs högst 30 %, synlighet och rullmarginal; om den ryms och höjden är över 520 px krävs sticky (`:365–410`). De åtta extra fallen provar rad/omflöde medan de sex ursprungliga behåller hela tvåstegsflödet, datum, `omit`, 403 och samtycke. Ingen ändrad tidsgräns eller svagare assertion hittades i den granskade diffen. |

## Egna testkommandon

Körda i arbetsworktreen med `CHROME_BIN=C:/Program Files/Google/Chrome/Application/chrome.exe` och `TEMP`/`TMP=E:\mittpsyke-tmp-tests` för browserfixturen.

| Kommando | Faktiskt utfall |
|---|---|
| `npx vitest run --disableConsoleIntercept tests/runtime/period-summary-selection.browser.test.ts` | **Exit 0**, 1/1 test; **16/16** interna fall PASS, varav 14 skärmfall. Logg: `E:/mittpsyke-tmp-tests/codex-t0-target.log`. |
| `npm run build` | **Exit 0**. Prebuild: **250 filer, 3 031 tester godkända, 18 överhoppade**; klient, server och adapter-node färdiga. Logg: `E:/mittpsyke-tmp-tests/codex-t0-build.log`. Detta verifierar hela kommandot, inte bara Vite-kompileringen. |
| `npm run check` | **Exit 0**, 0 fel och 0 varningar. |
| `npx vitest run src/routes/framsteg/period-summary-selection-presentation.test.ts src/routes/framsteg/period-summary-card.test.ts` | **Exit 0**, 34/34 tester. |
| `npx vitest run --config E:/mittpsyke-tmp-tests/codex-observer-verify/vitest.config.mjs --reporter=verbose` | **Exit 0**, separat Playwrightfixtur 1/1 med 18 observerarcallbackar och 20 resize-händelser; inga manuellt skickade resize-händelser i kopian. |

Jag körde inte om hela webbläsarsviten i denna riktade omgång. Claudes senaste körning gav **106/106 seriellt** och **105/106 parallellt**, där `my-reflections` överskred `page.goto`-gränsen. Min tidigare oberoende körning på föregående korrigeringsläge gav också röd parallell och grön seriell svit; de resultaten ersätter inte en aktuell obligatorisk CI-körning.

## Baslinje och parallella tester

Jag kontrollerade loggarna `jmf-baslinje-1/2.log`, `jmf-urval-1/2.log`, `jmf-urval15-1/2.log` och byggloggarna under `E:/mittpsyke-tmp-tests`. Baslinjeworktreen står kvar **ren** på `98f369c7acbf5111ddbd96e3342d346e16150ccc`. Parallell browser föll på **5 respektive 2 filer på baslinjen**, **6 respektive 6** på full leverans och **4 respektive 5** på leverans utan ny browserfil. Därmed är en röd parallell svit **bevisat befintlig**. Dessa få körningar visar inte om leveransen bidrar till last eller felrisk. Tidsgränser och testkrav är oförändrade.

**Dokumentationsfynd P3:** §3.2 och §T5 i Claudes rapport beskriver feltyperna som enbart timeouts. `jmf-urval15-2.log` innehåller också ett faktiskt assertionsfel i oförändrade `diary-draft-protection.browser.test.ts:300`: efter Escape var fokustexten `''` i stället för `Stäng skrivytan`. Det är den tidigare dokumenterade separata fokusavvikelsen, inte en bevisad effekt av AI-urvalet eller en fastställd följd av maskinlast. Den här rapporten rättar felklassificeringen. `my-reflections` och flera hooks faller däremot på tidsgränser i både baslinje och leverans. Den föreslagna förklaringen med konkurrens mellan isolerade servrar är rimlig men fortfarande en hypotes.

I `.github/workflows/ci.yml:53–62` kör samma obligatoriska CI-jobb `npm run test:browser` i ordinarie läge och därefter `npm run build`. Ingen fil här ändrar eller undantar stegen. Därför kan de parallella problemen hanteras som ett separat tekniskt uppdrag **för commit och PR**, där CI ger ett nytt prövningsresultat. **Merge får inte godkännas genom att åsidosätta ett rött obligatoriskt CI-steg**. Om CI är rött behöver felet utredas och en legitim grön kontroll uppnås innan merge. Teststabilitet, inklusive dagbokens fokusfel, måste följas upp utan att svaga assertions eller längre tidsgränser gömmer avvikelserna.

## Kvarvarande begränsningar och gitläge

Fixturen är inte en fullständig inloggad app. Native browserzoom, skärmläsare, grov pekare och verkliga användaranteckningar har inte provats. Ingen generell WCAG-efterlevnad påstås. `overflow-wrap: anywhere` har granskats i den aktuella mörka fixturen och de 14 skärmfallen, inte mot alla möjliga översättningar eller användartexter.

Slutlig `git diff --stat` för spårade filer: `ConsentGate.svelte` **+16**, `PeriodSummaryCard.svelte` **585 diff-rader**, `period-summary-card.test.ts` **12 diff-rader**, `progress-health-withdrawal.browser.test.ts` **+2**; totalt **568 tillägg och 47 borttagningar**. De två nya testfilerna, QA-rapporterna, bilderna och **denna rapport** är otrackade. Inget stagat; `git diff --check` gav inga diff-fel (endast Git-varningar om framtida radslutskonvertering). Inga andra produktionsfiler har ändrats. Varken den gamla worktreen eller baslinjeworktreen har ändrats av mig.

## Leveransbeslut

**GO för commit och PR**, så att leveransen kan granskas och köras i obligatorisk CI. Baslinjens röda lokala parallellsvit ska beskrivas öppet i PR, tillsammans med att en bidragande effekt från leveransen inte är utesluten och att dagbokens fokusassertion är ett separat fel. **NO-GO för merge och produktionssättning nu**: invänta grön obligatorisk CI, bedöm PR-resultatet och få Robbans uttryckliga slutgodkännande. Ingen staging, commit, push, fetch, pull, PR, merge, deploy eller kodändring har utförts här.
