# Oberoende omgranskning: Återblick AI-urval

**Datum:** 2027-01-01  
**Beslut:** **NO-GO för commit i nuläget.** De två produktfynden i första granskningen är rättade, men 200 %-fallet uppfyller inte det uppmätta kravet på en synlig sticky-rad, samtyckesgrindens klickytor saknas i den nya mätningen och den fulla webbläsarsviten blev röd i min körning.

## Läget som granskades

Worktree `E:/mittpsyke-worktrees/aterblick-urval`, branch `claude/aterblick-urval-main`, HEAD `98f369c7acbf5111ddbd96e3342d346e16150ccc`. Inget stagat eller committat. Lokal `origin/main` ligger nu **två commits före** (`git rev-list --left-right --count HEAD...origin/main` = `0 2`): `542c637c` och `d2245edb`. Deras diff mot HEAD tillför bara `docs/qa/2027-01-01/prioritering-och-status.md`; ingen ny produktionskod finns i dem. Jag hämtade inte från nätet, bytte inte branch och ändrade inte koden.

Spårade ändringar finns fortsatt bara i `PeriodSummaryCard.svelte`, `period-summary-card.test.ts` och `progress-health-withdrawal.browser.test.ts`. De två nya testfilerna är otrackade. Korrigeringsrapporten och denna omgranskning ligger under `docs/qa/`. Endpoint, AI-logik, serverlager, databas och GA4 är inte ändrade enligt Git-diffen. Tidigare Codexrapport har inte redigerats.

## Åtgärder som håller vid omgranskning

- **P1 datumintervall — rättat.** `includedFirstDate` och `includedLastDate` härleds ur `includedEntries` (`src/lib/components/progress/PeriodSummaryCard.svelte:102–110`) och visas före godkännandet (`:622–628`). Det motsvarar serverns filtrerade urval (`src/lib/server/progress-period-summary.ts:183–199`). Det nya Chromiumtestet väljer bort första och sista anteckningen och kontrollerar antal, datum, listan och `omit` i POST-body (`tests/runtime/period-summary-selection.browser.test.ts:340–387`). Det riktade testet passerade vid egen körning.
- **P2 `403 ai-consent` — rättat.** Svaret nollställer godkännandet och flyttar fokus (`PeriodSummaryCard.svelte:262–270`). Tillbaka och Avbryt ligger utanför grenen för `ConsentGate`, medan Skriv texten saknas bakom grinden (`:649–692`). Browsertestet kontrollerar detta med mockat 403 och inget andra POST-anrop (`period-summary-selection.browser.test.ts:375–408`).
- **P3 konturkontrast — rättat i fixturen.** Månadskortets och sticky-radens konturer använder ett lokalt färgtoken (`PeriodSummaryCard.svelte:725–737,937–939,1005–1016`). Testet läser beräknade färger från appens mörka CSS och kräver minst 3:1 (`period-summary-selection.browser.test.ts:258–267`). Korrigeringsrapportens värde 3,13:1 är förenligt med detta. Det är en mätning i fixturen, inte en full kontrastgranskning av `/framsteg`.
- **Serverns texttak — bekräftat.** `trimEntryText` används när förhandsurvalet byggs; `omitPeriodSummaryEntries` filtrerar sedan de redan kortade posterna utan att ändra texten (`src/lib/server/progress-period-summary.ts:154–160,183–199`). Ingen avvikelse hittad mellan visad posttext och den servern använder efter bortval.

## Kvarvarande fynd och begränsningar

| Prioritet | Status | Fynd | Nästa steg |
|---|---|---|---|
| **P2** | **Verifierat i korrigeringsfixturens egen mätning; verklig sida ej provad** | Vid 390 × 760 och 200 % rottext ligger sticky-raden enligt korrigeringsrapporten på **1061–1252 px av 760 px** direkt efter att urvalet visas. Den syns alltså inte utan rullning. Testet kräver `position: sticky` men hoppar över både synlighetskontrollen och fokusöverlappet i detta läge (`tests/runtime/period-summary-selection.browser.test.ts:192–213,230–242`). Rapporten nämner ett höjdtak på 160 px för 200 %, men uppmätt rektangel är **191 px** hög och testet hävdar inte detta tak. Orsaken kan inte fastställas från nuvarande test. | Reproducera vid 200 % text i körande app eller en fixtur med samma layout; förklara och rätta läget, eller dokumentera ett uttryckligt accepterat undantag efter UX-granskning. Gör synlighet och rimlig höjd till assertions. |
| **P2** | **Verifierad testlucka; faktisk storlek ej mätt här** | Testets `TARGETS` omfattar kortets kontroller men **inte** `ConsentGate`-komponentens `.consent-check` eller dess godkännandeknapp (`period-summary-selection.browser.test.ts:144–156,394–395`). Påståendet att *varje* tryckyta i samtyckesgrinden mäts till 44 × 44 px stöds därför inte. `ConsentGate.svelte:145–158` anger ingen minsta höjd för dessa; den globala 44 px-regeln gäller bara `pointer: coarse` (`src/app.css:602–608`). | Mät båda ytorna i normal bredd och pekarläge samt vid 200 % text. Rätta om de understiger 44 × 44 px. |
| **P2 testgate** | **Verifierat testfel, rotorsak okänd** | Min fulla `npm run test:browser` gav **105/106**, med fel i oförändrade `tests/runtime/diary-draft-protection.browser.test.ts:300`: efter Escape var dialogen stängd, men `document.activeElement.textContent.trim()` var `''` i stället för `Stäng skrivytan`. Samma test passerade isolerat. Det är förenligt med en timingkänslig fokusåterställning men bevisar inte orsaken eller att produktbeteendet alltid är rätt. | Spara/reproducera felet i full körning och undersök fokus efter Escape. Låt inte en isolerad grön körning ersätta den röda fulla testgaten. |

Kvar utan direkt prov i den körande appen: skärmläsare, native 200 % textförstoring och 400 % zoom, hela sidans fokus och akut hjälp, samt 409/429/dygnsgräns i klientflödet. Den nya fixturen provar syntetisk 32 px rotstorlek och 320 px bredd som approximativa omflödesfall. Det manuella tangentbordsprovet beskrivs i korrigeringsrapporten men kunde inte verifieras oberoende i denna omgång.

## Egna testresultat

| Kommando | Resultat |
|---|---|
| `npm run check` | **Godkänd**, 0 fel, 0 varningar. |
| `npx vitest run tests/runtime/period-summary-selection.browser.test.ts --reporter=verbose` | **Godkänd**, 1/1 test; det testet kör sex fixturfall. `CHROME_BIN`, `TEMP` och `TMP` satta enligt instruktionen. |
| `npm run build` | **Godkänd**; `prebuild` 250 filer, 3 027 tester godkända, 18 överhoppade; Vite klient/server och adapter-node färdiga. |
| `npm run test:browser` | **Ej godkänd**, 15/16 filer, 105/106 tester. Felet vid `diary-draft-protection.browser.test.ts:300` ovan. `my-reflections.browser.test.ts` passerade på 82,2 s. |
| `npx vitest run tests/runtime/diary-draft-protection.browser.test.ts -t 'skyddar stängning' --reporter=verbose` | **Godkänd isolerat**, 1/1 test (övriga sex i filen överhoppade av filtret). |

Alla körningar använde syntetiska testuppgifter och mockade svar; inga produktionsnycklar eller riktiga dagboksuppgifter användes. `git diff --check` gav inga diff-fel.

## Beslut

**NO-GO för commit tills de två kvarvarande tillgänglighetskontrollerna är klarlagda och den fulla browsergaten är grön eller dess fel är begripligt avgränsat.** Detta är ett nytt beslut för den granskade korrigeringen. Ingen kod, staging, commit, push, PR, rebase, merge eller deploy utfördes under omgranskningen.
