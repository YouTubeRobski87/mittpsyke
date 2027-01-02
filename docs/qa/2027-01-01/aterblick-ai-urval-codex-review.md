# Oberoende kodgranskning: Återblick AI-urval

**Datum:** 2027-01-01  
**Beslut:** **NO-GO för commit.** Rätta P1 och P2 nedan och verifiera dem innan nytt beslut. Ingen kod, testfil, commit eller Git-historik ändrades under granskningen.

## Sammanfattning

Tvåstegsflödet fungerar i huvudsak i koden och den syntetiska Chromium-fixturen. Urvalet grupperas per månad från tre månader, enskilda anteckningar och hela månader kan väljas, mellanläge visas, och massval fungerar. Varje ändring av urvalet sätter `confirmed = false`. Generering kräver minst fem markerade anteckningar och ett aktivt godkännande. Serverns tak på 40, `snapshotId`, `omit`, samtyckeskontroller och validering har inte ändrats.

Det finns ändå ett verifierat fel i informationen om vad som skickas: datumintervallet i godkännandet kommer från hela förhandsurvalet, även om yttersta anteckningar avmarkerats. Vid serverns svar `403 ai-consent` saknas dessutom synliga knappar för att återgå till urvalet eller avbryta. Den tidigare rapporterade avvikelsen i `my-reflections.browser.test.ts` kunde inte reproduceras i denna fulla körning; dess tidigare felorsak är inte belagd av överlämningen.

## Branch, HEAD och diff

- **Verifierat:** `claude/aterblick-urval-main`, HEAD `98f369c7acbf5111ddbd96e3342d346e16150ccc`. Lokal `origin/main` pekar på samma commit; `git rev-list --left-right --count HEAD...origin/main` gav `0 0`. Ingen nätverksuppdatering av origin gjordes.
- **Verifierat:** inget stagat eller committat. Spårad diff omfattar endast `src/lib/components/progress/PeriodSummaryCard.svelte` (+414/−38), `src/routes/framsteg/period-summary-card.test.ts` (+10/−2) och `tests/runtime/progress-health-withdrawal.browser.test.ts` (+2/−0). Otrackade filer: `src/routes/framsteg/period-summary-selection-presentation.test.ts` och `tests/runtime/period-summary-selection.browser.test.ts`. Rapporten är den enda ytterligare fil som skapats under granskningen.
- **Verifierat:** ingen annan produktionsfil, endpoint, `src/lib/server/`, databasfil eller GA4-fil ingår i ändringarna. `git diff --check` gav inga diff-fel; Git meddelade endast att LF kan ersättas med CRLF vid en framtida Git-skrivning.

## Fynd

| Prioritet | Status | Fynd och konsekvens | Referens | Åtgärd |
|---|---|---|---|---|
| **P1** | Verifierat i kod | Godkännandets text säger att de markerade anteckningarna sträcker sig från `preview.firstDate` till `preview.lastDate`. Om användaren avmarkerar den första eller sista anteckningen stämmer inte intervallet med det som faktiskt skickas. Servern beräknar däremot `approved.basis.firstDate/lastDate` efter `omit`. Informationen direkt före samtycket blir alltså fel för ett tillåtet urval. | `src/lib/components/progress/PeriodSummaryCard.svelte:605–610`; `src/lib/server/progress-period-summary.ts:183–198` | Härled intervallet från `includedEntries` och testa bortval av båda yttersta anteckningarna i Chromium, inklusive POST-body och texten före samtycke. |
| **P2** | Verifierat i kod, ej reproducerat mot riktig server | Vid `403` med `reason: 'ai-consent'` sätts `needsAiConsent = true` och steget blir `confirm`. Då visas `ConsentGate`, medan **Tillbaka till urvalet** och **Avbryt** ligger i `{:else}` och försvinner. Escape kan ta användaren tillbaka, men det finns ingen synlig väg att avböja samtycket och lämna granskningen med pekare. Detta inträffar i det avsedda flödet när dagbokens AI-samtycke saknas vid POST. | `src/lib/components/progress/PeriodSummaryCard.svelte:252–255,631–666` | Visa en tydlig tillbaka- och avbrytväg även medan AI-samtyckesgrinden visas; testa `403 ai-consent` i klientflödet. |
| **P2** | Verifierad testlucka | Nya Chromiumtestet mäter endast **höjd** och bara för månadsväljare, månadsknapp och sticky-knapp. Det testar inte 44 px **bredd**, enskild anteckningskontroll, `Visa hela`, samtyckeskontroll eller knapparna i godkännandet. Det använder `.focus()` och en syntetisk `KeyboardEvent`, så full tabbordning, faktisk Escape-tangent och synligt fokus är inte verifierade där. | `tests/runtime/period-summary-selection.browser.test.ts:137–148,150–163,198–218` | Mät båda dimensionerna för samtliga interaktiva ytor och använd riktiga tangenttryck i ett Chromiumtest. |
| **P3** | Risk, ej fastställd WCAG-avvikelse | Månadskortets gräns använder `--border` mot `--surface`. Statisk beräkning av de mörka tokens ger cirka **1,48:1**, under 3:1 om gränsen behövs för att uppfatta kortets kontur. Betydelsen av konturen och dess faktiska bakgrund i hela sidan behöver mätas i den körande appen. | `src/lib/components/progress/PeriodSummaryCard.svelte:891–895`; `src/app.css:28–37` | Mät konturer och fokus mot faktisk bakgrund i appen och justera där gränsen bär information. |

## Verifierat flöde och regressioner

- **Urval och gränser:** Servern sorterar kandidater kronologiskt och väljer högst 40 (`src/lib/server/progress-period-summary.ts:152–174`). Komponenten grupperar sammanhängande `YYYY-MM`, använder månadsgrupper från tre månader, visar mellanläge, enskilda val och markera/avmarkera alla (`PeriodSummaryCard.svelte:81–99,314–332,393–463,565–598`). Under fem valda spärras nästa steg och generering (`:230–245,589–595,647–654`). Chromium-fixturen provar 40 anteckningar och miniminivån efter avmarkera alla; det befintliga reflektionstestet provar fem. Direkt runtimeprov med 41 anteckningar gjordes inte.
- **Samtycke och AI:** Hälsosamtycke via `ConsentGate` och Auth-metadata, dagbokens AI-samtycke via `ConsentGate` och `/api/consent/diary-ai`, känslig header i `authHeaders()` och samtycke per tillfälle i `confirmed`/POST-body finns kvar (`PeriodSummaryCard.svelte:125–168,230–255,296–318,477–485,631–654`). GET gör inget AI-anrop; POST görs först från `generate()`. Chromium-fixturen registrerar anrop och fick enbart GET före godkännande. Servern kontrollerar samtyckena före och efter AI-anropet (`+server.ts:64–106,128–153`). Inget produktionsanrop eller riktiga användaruppgifter användes.
- **Fel och resultat:** `409` återställer tillståndet; `422 insufficient-data` återställer; `422 too-few-selected` återgår till urval och nollställer godkännandet; övriga fel, rate limit och dygnsgräns lämnar användaren i godkännandet med feltext (`PeriodSummaryCard.svelte:170–181,257–294`). Resultat, källänkar och `SummaryReflections` finns kvar (`:486–532,690–692`). Browsertestet `progress-health-withdrawal` passerade med sparande, redigering, radering, återkallat hälsosamtycke och kontobyte. **409, 429 och återkallat AI-samtycke i annan flik har bara kodgranskats här**, inte körts i ett nytt klienttest.
- **Extra testfiler:** Det nya browsertestet är motiverat för klientsidans beteende och ändringen i `progress-health-withdrawal.browser.test.ts:51–55` är det nödvändiga extra steget för befintligt test. Ändringen i `period-summary-card.test.ts:29–55` anpassar gamla källsträngskontroller utan att ta bort skydden för godkännande och visat underlag. Presentationstestets 16 tester är huvudsakligen källsträngskontroller; de bevisar struktur men inte faktisk interaktion. De tre extra testfilerna försvagar inte befintliga påståenden, men täcker inte P1 eller P2.

## Faktiska testresultat

| Körning | Resultat |
|---|---|
| `npm run check` | **Godkänd:** 0 fel, 0 varningar. |
| Första `npm run build` | **Ej godkänd:** `prebuild` stannade vid 3 020 godkända, 1 fel och 18 överhoppade tester. `src/routes/api/chat/chat-consent.test.ts:344` nådde sin tidsgräns på 5 s; själva Vite-bygget startade inte. Testfilen är oförändrad. |
| Andra `npm run build` | **Godkänd:** 250 testfiler, 3 021 tester godkända, 2 filer/18 tester överhoppade. Vite byggde klient och server; adapter-node avslutade utan fel. |
| `npm run test:browser` | **Godkänd:** 16 filer, **106/106** tester. `CHROME_BIN` satt till Chrome på C:, `TEMP` och `TMP` till `E:\mittpsyke-tmp-tests`. Syntetiska fixturer och mockade svar. |

`my-reflections.browser.test.ts` passerade i den fulla parallella körningen på **85,0 s** med testgränsen 120 s. Överlämningen innehåller inte felutskriften från Claudes tidigare misslyckade körning, så dess exakta orsak kan inte fastställas. En enskild lyckad körning motbevisar inte det tidigare felet. Testet ändrades inte av implementationen och berör en annan sida, men den långa körtiden motiverar att felspår från en ny misslyckad full körning sparas och undersöks innan man kallar det enbart instabilitet.

## UX och tillgänglighet

- **Verifierat i syntetisk Chromium-fixtur:** bredderna 320, 390, 768 och 1440 px; ingen horisontell överströmning i de testade stegen, sticky-raden synlig vid start och högst 96 px, inget överlapp med fixturens akuthjälp vid sidans slut, månadens mellanläge, låsning utan samtycke och återgång med Escape-händelse. Fixturen har 760 px höjd och förenklade färgtokens; den är inte den kompletta `/framsteg`-sidan.
- **Verifierat i kod:** `@media (max-height: 520px)` gör sticky-raden statisk (`PeriodSummaryCard.svelte:983–988`), `scroll-margin-block-end` används för månadskort och poster (`:877–881`), `aria-expanded`/`aria-controls` används vid fällning och fokus flyttas mellan stegen. Detta är inte ett runtimeprov vid kort skärmhöjd.
- **Statisk färgberäkning:** `--foreground` mot `--surface` cirka 14,80:1 och `--muted-foreground` mot `--surface` cirka 6,47:1 utifrån `src/app.css:28–37`. Dessa tal gäller tokenparen, inte uppmätta pixlar i körande app eller alla tillstånd.
- **Ej verifierat:** 44 × 44 px för alla kontroller, faktisk tangentbordssekvens och synligt fokus genom båda steg, skärmläsarannonsering av mellanläge/antal, korta höjder, 200 % textförstoring, 400 % sidzoom vid 1280 px, kontrast för alla faktiska färger, layoutförskjutning och en inloggad app med riktig dagbok. Särskilt fokus och akut hjälp behöver provas på den riktiga sidan; testfixturens mätning gäller bara dess egna element.

## Rekommenderade åtgärder och beslut

1. Rätta datumintervallet i godkännandet och lägg till ett beteendetest som avmarkerar första och sista anteckningen. Kontrollera samtidigt att POST skickar just deras id:n i `omit` och att visad lista och datum motsvarar underlaget.
2. Ge `403 ai-consent`-läget synliga vägar tillbaka och ut ur flödet. Testa utan att ge AI-samtycke.
3. Utöka Chromiumkontrollerna för tryckytor, Tab/Shift+Tab, faktisk Escape, synligt fokus, 320 px med kort höjd samt större text. Mät kontrast på den körande sidan och gör skärmläsarprov.
4. Behåll testspår från nästa fulla körning om `my-reflections.browser.test.ts` faller igen; notera exakt väntsteg och feltyp innan rotorsaken klassas.

**NO-GO för commit i nuvarande skick.** Beslutet bygger på de två verifierade produktfynden och de kvarvarande tillgänglighetskontrollerna. Ingen commit, staging, push, PR, rebase, merge eller deploy utfördes.
