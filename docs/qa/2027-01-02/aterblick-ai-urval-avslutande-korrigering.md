# Återblick AI-urval — avslutande P2/P3-korrigering

Datum: 2027-01-02
Worktree: `E:/mittpsyke-worktrees/aterblick-urval`
Gren: `claude/aterblick-urval-main`, bas-HEAD `98f369c7`
Underlag: `docs/qa/2027-01-01/aterblick-ai-urval-codex-slutgranskning.md`

## 0. Leveransbeslut

> **Överspelat.** Det här avsnittet gällde första omgången. Överflödet vid 320 px är sedan dess rättat efter godkännande, och det aktuella beslutet står i §T0 längst ned. Avsnitten 1–8 står kvar oförändrade som det underlag beslutet byggde på.

**NO-GO för commit och PR kvarstår — men av ett annat skäl än Codex angav.**

Codex tre invändningar är avklarade:

| Codex punkt | Läge nu |
|---|---|
| P2 – 30 %-taket inte säkrat vid kort skärm + 200 % text | **Bekräftat genom mätning och rättat.** Raden går över i flödet när den inte ryms. Åtta nya skärmkombinationer är låsta med påståenden. |
| P2 – ordinarie parallella svit röd, rotorsak okänd, ingen baslinje | **Utrett med kontrollerad jämförelse.** Den parallella sviten är röd även på oförändrad bas-HEAD. Problemet är befintligt. |
| P3 – 43,5 px tolerans | **Skärpt till 44 × 44 px.** Sviten är grön med det skärpta kravet. |
| P3 – felaktig dokumentation av samtyckesgrindens renderingsställen och föråldrad CSS-kommentar | **Rättat.** Codex lista är korrekt; min tidigare var fel. |

Det som håller kvar NO-GO är i stället **ett nyfunnet fel som fanns före det här arbetet** och som jag inte har rättat, eftersom uppdraget säger att ytterligare produktfel ska dokumenteras innan uppdraget utökas: vid **320 px bredd och 200 % text** går kortets inledningsrad 4 px utanför skärmen (§4). Det är ett brott mot WCAG 1.4.10 Reflow. Det finns på bas-HEAD, det berör hela kortet och inte bara urvalet, och det är en rad kod att rätta — men inte utan ditt godkännande.

Dessutom är den **ordinarie parallella testgaten röd, på bas-HEAD såväl som här** (§3). Den seriella körningen är grön, 16/16 filer och 106/106 tester, men **det är inte en grön ordinarie testgate** och redovisas inte som en.

---

## 1. Uppdrag 1 – Sticky-raden

### 1.1 Mätning före, utan kodändring

Mätt i en fristående Chromium-fixtur som importerar komponentens egen källkod och appens `app.css`, med rotstorleken 34 px (appens 17 px × 200 %). Ingen kod ändrades före den här mätningen.

| Skärm | Position | Radens läge | Höjd | Skärmandel | Synlig utan rullning | Fokusöverlapp | Allt går att rulla fram | Akut hjälp fri |
|---|---|---|---|---|---|---|---|---|
| 390 × 700 | sticky | 497–700 | 203 px | 29,0 % | ja | 0 | ja | ja |
| 390 × 667 | sticky | 464–667 | 203 px | **30,4 %** | ja | 0 | ja | ja |
| 390 × 600 | sticky | 397–600 | 203 px | **33,8 %** | ja | 0 | ja | ja |
| 390 × 521 | sticky | 318–521 | 203 px | **39,0 %** | ja | 0 | ja | ja |
| 390 × 520 | static | 5111–5314 | 203 px | 39,0 % | nej | 0 | ja | ja |
| 390 × 480 | static | 5111–5314 | 203 px | 42,3 % | nej | 0 | ja | ja |
| 320 × 600 | sticky | 397–600 | 203 px | **33,8 %** | ja | 0 | ja | ja |
| 320 × 480 | static | 5611–5814 | 203 px | 42,3 % | nej | 0 | ja | ja |

**Avvikelsen är bekräftad.** I fyra fall är raden fastnålad och tar mer än 30 % av skärmen. Orsaken: den enda höjdberoende regeln var `@media (max-height: 520px)`, en brytpunkt vald för den kompakta radens 68 px vid vanlig text. Vid 200 % text är raden 203 px, och då räcker 520 px inte som gräns.

### 1.2 Rättningen

Minsta nödvändiga lokala korrigering i `PeriodSummaryCard.svelte`. Radens höjd och skärmens höjd **mäts** i stället för att antas:

```ts
const stickyTooTall = $derived(viewportHeight > 0 && stickyHeight > viewportHeight * 0.3);
```

uppdaterad av en `ResizeObserver` på raden plus `window.resize`. Klassen `period-summary-sticky-flow` sätter `position: static`. Den gamla brytpunkten `@media (max-height: 520px)` står kvar orörd, så låga skärmar beter sig exakt som förut.

Mätningen sker i JS och inte i CSS av två skäl: CSS kan inte jämföra ett elements höjd med vyns, och `rem` i en mediefråga räknas mot webbläsarens grundstorlek, inte mot appens `html { font-size: 17px }`.

**Ingen text, ingen tryckyta och ingen läsbarhet har krympts.** Raden är lika stor som förut; det är dess position som ändras.

### 1.3 Mätning efter

| Skärm | Position | Skärmandel | Synlig utan rullning | Fokusöverlapp | Allt går att rulla fram | Akut hjälp fri |
|---|---|---|---|---|---|---|
| 390 × 700 | **sticky** | 29,0 % | ja | 0 | ja | ja |
| 390 × 667 | static | 30,4 % | nej | 0 | ja | ja |
| 390 × 600 | static | 33,8 % | nej | 0 | ja | ja |
| 390 × 521 | static | 39,0 % | nej | 0 | ja | ja |
| 390 × 520 | static | 39,0 % | nej | 0 | ja | ja |
| 390 × 480 | static | 42,3 % | nej | 0 | ja | ja |
| 320 × 600 | static | 33,8 % | nej | 0 | ja | ja |
| 320 × 480 | static | 42,3 % | nej | 0 | ja | ja |

Taket på 30 % bryts inte längre i något fall där raden är fastnålad.

### 1.4 Skillnaden fastnålad / i flödet, och skyddet mot att den missbrukas

Distinktionen är avsiktlig och uttryckt i påståenden, inte i prosa:

* **Fastnålad rad:** måste synas vid `scrollTop 0` **och** ta högst 30 % av vyn, och rullmarginalen (`--period-summary-focus-gap`) måste vara större än radens uppmätta höjd.
* **Rad i flödet:** 30 %-taket gäller inte — raden tar bara sin egen plats i dokumentet. I stället krävs att den **går att rulla fram i sin helhet** och att den ligger efter urvalet, inte ovanpå det.

För att en statisk rad inte ska kunna dölja en regression gäller dessutom ett villkorslöst krav åt andra hållet:

```js
if (innerHeight > 520 && atTop.height <= innerHeight * 0.3) {
    assert(position === 'sticky', 'raden nålas fast när den ryms: ' + position + ', ' + share + '%');
}
```

Ryms raden inom 30 % av vyn och skärmen inte är låg, **måste** den vara fastnålad. Om någon i framtiden stänger av fastnålningen bredare än nödvändigt faller det här påståendet. Det är därför 390 × 700 vid 200 % text fortfarande är sticky i tabellen ovan: 203 px av 700 är 29 %, raden ryms, alltså ska den nålas fast.

### 1.5 Nya testfall

`tests/runtime/period-summary-selection.browser.test.ts` (580 rader) kör nu **14 fall i en Chromium-start**:

| Läge | Fall |
|---|---|
| `full` (17 px rot) | 320 × 760, 390 × 760, 768 × 760, 1440 × 760 |
| `kort` | 320 × 480 |
| `text200` (34 px rot, hela batteriet) | 390 × 760 |
| `text200rad` (34 px rot, radens batteri) | 390 × 700, 390 × 667, 390 × 600, 390 × 521, 390 × 520, 390 × 480, 320 × 600, 320 × 480 |

De åtta nya fallen kör radens hela batteri — läge, höjd, skärmandel, synlighet, fokusöverlapp genom hela tabbordningen, tryckytor och att allt går att rulla fram — men inte stegen efter urvalet. Skälet står i §4 och är inte att gå runt ett rött påstående: de sex ursprungliga fallen kör fortfarande hela batteriet inklusive flödeskontrollen.

Resultat (`npx vitest run --disableConsoleIntercept tests/runtime/period-summary-selection.browser.test.ts`): **1 passed**, alla 14 fall PASS.

De ursprungliga sex fallen är oförändrade efter rättningen:

```
raden full 320x760:   sticky 692-760 av 760, 68px, 8.9%
raden full 390x760:   sticky 692-760 av 760, 68px, 8.9%
raden full 768x760:   sticky 692-760 av 760, 68px, 8.9%
raden full 1440x760:  sticky 692-760 av 760, 68px, 8.9%
raden kort 320x480:   static 1728-1796 av 480, 68px, 14.1%
raden text200 390x760: sticky 557-760 av 760, 203px, 26.7%
```

### 1.6 Skärmbilder

* `bilder/rad-390x700-200-fastnalad.png` — 200 % text, 700 px hög skärm: raden nålad längst ned, 29 % av vyn.
* `bilder/rad-390x600-200-toppen.png` — 200 % text, 600 px hög skärm, överst i kortet: ingen fastnålad rad äter 34 % av läsytan.
* `bilder/rad-390x600-200-i-flodet.png` — samma skärm, framrullad: raden ligger efter sista månadskortet och skymmer ingenting.

### 1.7 Ett påstående som bytte enhet

Ett befintligt påstående mätte avståndet till godkännandet i **skärmhöjder** (`consentTop < innerHeight * screens`). Det gör samma sida underkänd eller godkänd beroende på fönsterhöjd, trots att `consentTop` är en dokumentkoordinat som inte ändras med vyn. Uppmätt: **2823 px** vid 200 % text i samtliga sju 390-breda fall, och 530–886 px vid vanlig text.

Taket räknas nu i pixlar: **3000 px** vid 200 % text, **960 px** vid vanlig text. Båda är snävare än eller lika med det gamla taket vid varje storlek som redan provades (gamla: 4 × 760 = 3040 respektive 2 × 480 = 960). Det bärande kravet — `consentTop < listBottom`, godkännandet ligger före listans slut — är oförändrat.

---

## 2. Uppdrag 3 – Avgränsade P3-korrigeringar

### 2.1 Tryckyteassertionen: 43,5 → 44 px

```js
assert(box.height >= 44 && box.width >= 44, 'tryckyta i ' + where + ' …');
```

Sviten är grön med det skärpta kravet. Att påståendet biter är bevisat tidigare: med `.consent-check { min-height: 44px }` tillfälligt borttagen föll det med `tryckyta i samtyckesgrind (consent-check …): 1355 × 37 px` i fyra av sex fall.

### 2.2 Den föråldrade CSS-kommentaren i ConsentGate

Kommentaren citerade 35 px och 42 px — värden från en fixtur som felaktigt satte rotstorleken till 16 px. Vid appens verkliga 17 px är siffrorna 37 px respektive 45 px. Kommentaren är rättad och säger nu också att regeln inte binder för knappen vid nuvarande rotstorlek, utan är ett skydd om radhöjd eller padding ändras. **Ingen samtyckeslogik och ingen samtyckestext är ändrad.**

### 2.3 Samtyckesgrindens sju renderingsställen

Codex lista är korrekt. Min tidigare rapport angav `ChatPage.svelte` och `CookieBanner.svelte` — **ingen av dem importerar eller renderar `ConsentGate`** — och missade att två filer har två instanser var. Verifierat med `grep -rn "<ConsentGate" src/`:

| Fil | Rad |
|---|---|
| `src/lib/components/ChatWindow.svelte` | 1223 |
| `src/lib/components/LocalEntriesImportPrompt.svelte` | 158 |
| `src/lib/components/progress/PeriodSummaryCard.svelte` | 525, 686 |
| `src/routes/dagbok/checkin/+page.svelte` | 1377, 1465 |
| `src/routes/framsteg/+page.svelte` | 755 |

Sju instanser i fem filer. (Raderna i `PeriodSummaryCard` var 495 och 656 i Codex rapport; de har flyttats av den här leveransens tillägg i samma fil.)

---

## 3. Uppdrag 2 – Parallell testgate mot baslinje

### 3.1 Metod

En **separat, ren temporär worktree** skapades för baslinjen:

```
git worktree add --detach E:/mittpsyke-worktrees/aterblick-baslinje 98f369c7
cd E:/mittpsyke-worktrees/aterblick-baslinje && npm ci
```

Inga befintliga worktrees ändrades. Samma förutsättningar i båda:

| | |
|---|---|
| Node | v24.22.1 |
| npm | 12.2.1 |
| Chromium | Google Chrome 159.0.8154.113 (`CHROME_BIN`) |
| Kommando | `npm run test:browser` (ordinarie, parallellt) |
| Miljö | `TEMP`/`TMP` = `E:\mittpsyke-tmp-tests` |
| Maskin | samma, ingen annan tung last, World of Warcraft och Battle.net stängda |

Körningarna varvades: baslinje, leverans, baslinje, leverans. Ingen testkonfiguration, ingen tidsgräns, ingenting i `my-reflections` och ingenting i dagbokens fokuslogik ändrades.

**Antalet testfiler skiljer sig:** baslinjen har 15 webbläsartestfiler, leveransen 16 (den nya `period-summary-selection.browser.test.ts`). För att skilja den extra lasten från kodändringen kördes leveransen också två gånger **utan** den nya filen, med `--exclude`, vilket inte ändrar någon konfiguration.

### 3.2 Resultat

| Version | Filer | Körning | Fallerade filer | Tid |
|---|---|---|---|---|
| Baslinje `98f369c7` | 15 | 1 | **5** | 274 s |
| Leverans | 16 | 1 | **6** | 236 s |
| Baslinje `98f369c7` | 15 | 2 | **2** | 242 s |
| Leverans | 16 | 2 | **6** | 236 s |
| Leverans utan den nya filen | 15 | 1 | **4** | 254 s |
| Leverans utan den nya filen | 15 | 2 | **5** | 254 s |

Vilka filer som föll:

| Körning | Fallerade |
|---|---|
| Baslinje 1 | chat-session-privacy, metadata-ownership, my-reflections, password-reset, progress-health-withdrawal |
| Baslinje 2 | chat-session-privacy, my-reflections |
| Leverans 1 | chat-session-privacy, diary-draft-protection, my-reflections, password-reset, progress-health-withdrawal, rampify-conversion |
| Leverans 2 | chat-session-privacy, diary-draft-protection, my-reflections, password-reset, progress-health-withdrawal, rampify-history-privacy |
| Leverans utan ny fil 1 | chat-session-privacy, my-reflections, password-reset, progress-health-withdrawal |
| Leverans utan ny fil 2 | chat-session-privacy, diary-draft-protection, my-reflections, password-reset, progress-health-withdrawal |

Feltyper, samtliga körningar: `Hook timed out in 120000ms` (1–6 per körning), `page.goto: Timeout 60000ms exceeded` (2 per körning, alltid `my-reflections`), och `Vite module runner has been closed` som följdfel när en fil redan fallit.

Servern startar i samtliga körningar; inget fall beror på att servern inte kom upp. Det som tryter är **navigeringstid**: `my-reflections` dirigerar varje begäran genom `page.route('**/*')` och väntar på `load`, medan utvecklingsservern kompilerar rutten. Den filen tar 46,7 s ensam mot en budget på 60 s.

### 3.3 Slutsats

**Testproblemen är befintliga.** `chat-session-privacy` och `my-reflections` faller i **samtliga sex körningar**, oförändrad bas-HEAD inräknad. Den ordinarie parallella sviten var alltså röd innan den här leveransen fanns.

**Om leveransen bidragit går inte att avgöra med det här underlaget.** Full leverans föll på 6 filer i båda körningarna, baslinjen på 5 respektive 2, och leveransen utan den nya filen på 4 respektive 5. Spridningen inom en och samma version (baslinjen 5 → 2) är lika stor som skillnaden mellan versionerna. Två körningar per uppsättning räcker inte för att skilja ett marginellt lastbidrag från normal variation. Det troliga är att en sextonde webbläsartestfil lägger till parallell last i en svit som redan ligger på gränsen, men **det är en hypotes, inte ett mätresultat**, och jag redovisar den som sådan.

### 3.4 Samma mönster i enhetsgaten

`npm run build` kör `test:unit` som prebuild. Samma jämförelse, samma maskin:

| Version | Körning 1 | Körning 2 | Körning 3 |
|---|---|---|---|
| Baslinje `98f369c7` | grön (251 filer, 3023 tester) | `misspelled-url-redirects` FAIL | `misspelled-url-redirects` FAIL |
| Leverans | `misspelled-url-redirects` FAIL | `misspelled-url-redirects` FAIL | `misspelled-url-redirects` FAIL |

Testet `pekar bara på sidor som sitemapen annonserar som indexerbara` slår i sin 30-sekundersbudget under full parallell last. Kört ensamt passerar det i **båda** versionerna (39/39). Samma slutsats som för webbläsarsviten: befintligt, lastberoende, och ingen tidsgräns har förlängts för att dölja det.

---

## 4. Nytt fynd: horisontellt överflöde vid 320 px och 200 % text

Upptäckt när de nya skärmkombinationerna kördes genom hela batteriet.

```
320x480 text200: horisontellt överflöde: utgångsläge (305px) - STRONG. slutar vid 309
320x600 text200: horisontellt överflöde: utgångsläge (305px) - STRONG. slutar vid 309
```

Elementet är kortets inledningsrad:

```svelte
<strong>Valfri AI-tolkning · Hela dagboken</strong>
```

Den går 4 px utanför innehållsytan vid 320 px bredd och 34 px text, eftersom ordet inte kan brytas. Det ger horisontell rullning, vilket bryter mot WCAG 1.4.10 Reflow.

**Felet är befintligt.** Raden är oförändrad sedan bas-HEAD (`git show HEAD:…` rad 318, identisk, och den syns inte i leveransens diff). Det rör hela kortet, inte urvalsflödet.

**Jag har inte rättat det**, eftersom uppdraget säger att ytterligare produktfel ska dokumenteras innan uppdraget utökas. Av samma skäl kör de åtta nya radfallen inte flödeskontrollen: alternativet hade varit att lämna sviten röd på ett fel utanför uppdraget, eller att tumma på ett påstående. De sex ursprungliga fallen kör den fortfarande, och den dagen felet rättas bör de åtta nya fallen köra hela batteriet.

Minsta tänkbara rättning är en regel på kortet, till exempel `overflow-wrap: anywhere`. Den ändrar ingen text, ingen logik och ingen tryckyta. **Den väntar på ditt godkännande.**

---

## 5. Slutverifiering

| Kontroll | Kommando | Resultat |
|---|---|---|
| Typkontroll | `npm run check` | **0 fel, 0 varningar** |
| Bygge | `npm run build` | Bygget självt grönt; prebuild faller på `misspelled-url-redirects` — befintligt och lastberoende, se §3.4. 249 filer passerade, 3029 tester, 18 hoppade |
| Riktat Chromiumtest | `npx vitest run --disableConsoleIntercept tests/runtime/period-summary-selection.browser.test.ts` | **1 passed**, 14 fall |
| Presentationslås | `npx vitest run src/routes/framsteg/period-summary-selection-presentation.test.ts` | **25 passed** |
| Kortets enhetstester | `npx vitest run src/routes/framsteg/period-summary-card.test.ts` | **8 passed** |
| **Webbläsarsvit, parallellt (ordinarie)** | `npx vitest run --reporter=verbose browser.test` | **5 av 16 filer faller.** 2 fallerade tester, 63 passerade, 41 hoppade. 241 s. Fallerade: chat-session-privacy, my-reflections, password-reset, progress-health-withdrawal, rampify-conversion |
| **Webbläsarsvit, seriellt** | `npx vitest run --reporter=verbose --no-file-parallelism browser.test` | **16/16 filer, 106/106 tester**, 754 s, noll timeouts |

De två sista redovisas med avsikt var för sig. **Den seriella gröna körningen är inte en grön ordinarie testgate** — den ordinarie gaten är parallell, och den är röd, på bas-HEAD likaväl som här.

---

## 6. Kvarvarande begränsningar

1. **Den ordinarie parallella webbläsargaten är röd** i både baslinje och leverans. Rotorsaken är navigeringstid under parallell last, inte en kodändring i den här leveransen. En verklig lösning kräver ändringar i testuppsättningen eller i `my-reflections`, vilket ligger utanför uppdraget.
2. **Om leveransen bidragit marginellt till lasten går inte att avgöra** med två körningar per uppsättning (§3.3).
3. **Överflödet vid 320 px och 200 % text är inte rättat** (§4).
4. **Dagbokens fokusåterställning** är fortfarande ett separat uppdrag och är inte rörd.
5. Mätningarna av raden är gjorda i en fristående fixtur som importerar komponentens källa och appens `app.css`, inte i den körande appen. Fixturen använder appens riktiga rotstorlek 17 px.
6. `misspelled-url-redirects` faller i prebuild under full last i båda versionerna; ingen tidsgräns har ändrats.

---

## 7. Git

### Status

```
 M src/lib/components/ConsentGate.svelte
 M src/lib/components/progress/PeriodSummaryCard.svelte
 M src/routes/framsteg/period-summary-card.test.ts
 M tests/runtime/progress-health-withdrawal.browser.test.ts
?? docs/qa/
?? src/routes/framsteg/period-summary-selection-presentation.test.ts
?? tests/runtime/period-summary-selection.browser.test.ts
```

### Diffstat

```
 src/lib/components/ConsentGate.svelte              |  16 +
 src/lib/components/progress/PeriodSummaryCard.svelte | 572 ++++++++++++++---
 src/routes/framsteg/period-summary-card.test.ts    |  12 +-
 tests/runtime/progress-health-withdrawal.browser.test.ts |   2 +
 4 files changed, 555 insertions(+), 47 deletions(-)
```

Nya filer: `tests/runtime/period-summary-selection.browser.test.ts` (580 rader), `src/routes/framsteg/period-summary-selection-presentation.test.ts` (250 rader), `docs/qa/2027-01-01/` och `docs/qa/2027-01-02/`.

### Avgränsningar som hållits

* Ingen staging, commit, push, fetch, pull, PR, rebase, merge eller deploy.
* Den gamla worktreen `E:/mittpsyke-main` är orörd: HEAD `51ba4763`, gren `claude/project-thread-2rxzaq`, 45 ändrade filer varav 37 under `src/` — samma som före.
* Ingen ny funktionalitet, ingen ändring av AI-logik, endpoint, databas eller GA4. GA4 förblir avstängt.
* Ingen ändring av dagbokens produktionskod, av `my-reflections`, av testkonfiguration eller av tidsgränser.
* Inget påstående har försvagats. Ett påstående bytte enhet från skärmhöjder till pixlar och blev därmed snävare eller lika snävt vid varje redan provad storlek (§1.7).

---

## 8. Baslinjeworktreen

`E:/mittpsyke-worktrees/aterblick-baslinje`, frånkopplad HEAD `98f369c7`, skapad enbart för jämförelsen i §3. Den kan tas bort med `git worktree remove` när du vill; jag har låtit den stå kvar så att jämförelsen går att göra om.

---

# Tillägg 2027-01-02, andra omgången: överflödet rättat

Allt nedanför den här rubriken gäller den avgränsade korrigering som godkändes efter att rapporten ovan lästs. Mätningarna ovan står kvar som de var när de gjordes.

## T0. Leveransbeslut

**Jag rekommenderar GO för commit och PR.** Samtliga punkter i uppdraget är genomförda och verifierade. Två saker ska följa med beslutet, ingen av dem en blockerare:

* Den ordinarie **parallella** webbläsargaten och den parallella enhetsgaten är fortfarande ostabila. Det är befintliga problem som nu är skilda från den här leveransen, och de hanteras som ett eget tekniskt uppdrag. Att leveransen inte bidragit alls är **inte** uteslutet (§T5).
* Iakttagaren på raden (`ResizeObserver`) går inte att utlösa i testmiljön. Att den skapas och kopplas ned är bevisat; att den utlöser ommätning är det inte (§T4).

## T1. Överflödet vid 320 px och 200 % text

### Felet sitter inte där det syns

Felet visade sig på inledningsraden, men orsaken låg någon annanstans. Uppmätt före rättningen, 320 px bred vy med 34 px rottext:

| Mätpunkt | Värde |
|---|---|
| Vyns bredd | 305 px |
| Sidans rullbredd | **309 px** (4 px överflöde) |
| Kortets bredd | 237 px |
| Kortets rutnätskolumn | **274,6 px** |
| Ordet som stack ut | `AI-tolkning`, slutar vid 308 px |

Kortet är ett rutnät med en kolumn. En rutnätscell har `min-width: auto`, så kolumnen kan aldrig bli smalare än kortets minsta innehållsbredd — det bredaste ord som inte kan brytas. Den blev 274,6 px mot en innehållsyta på 237, och **alla** kortets barn sträcktes till 274,6 och stack ut. Inledningsraden var bara den första i ordningen.

Jag provade först den bokstavliga rättningen, `overflow-wrap: anywhere` enbart på `<strong>`. Den ändrade **ingenting**: rullbredden stod kvar på 309 px. Att gömma inledningsraden sänkte dessutom kolumnen bara till 253,9 px — fortfarande över 237. Flera långa sammansatta ord håller uppe minsta bredden, inte ett enda element.

### Rättningen

En regel på kortet, som ärvs nedåt:

```css
.period-summary {
    overflow-wrap: anywhere;
}
```

`anywhere` valdes framför `break-word` därför att bara `anywhere` räknas in i minsta innehållsbredd — det är precis det som måste sjunka för att rutnätskolumnen ska rymmas. Regeln verkar bara på ord som annars inte får plats.

**Ingenting döljs och ingenting klipps.** Ingen `overflow: hidden`, ingen `text-overflow`, ingen ändrad text, ingen ändrad textstorlek, ingen krympt tryckyta.

### Mätning efter

| Skärm | Vyns bredd | Rullbredd | Överflöde |
|---|---|---|---|
| 320 × 600, 34 px rot | 305 | **305** | inget |
| 320 × 480, 34 px rot | 305 | **305** | inget |
| 390 × 600, 34 px rot | 375 | 375 | inget (oförändrat) |

Inledningsraden bryter vid bindestrecket — `Valfri AI-` / `tolkning · Hela` / `dagboken` — och växer från 112 px till 168 px på 320 px bredd. Vid 390 px och bredare är den oförändrad. Skärmbild: `bilder/rubrik-320-200-efter.png`.

En följd värd att notera: på 320 px bred skärm med 200 % text bryter nu även knappen i den kompakta raden, så raden går från 203 px till 255 px. Raden ligger i flödet vid de storlekarna, så 30 %-taket gäller inte, och tryckytan blev större, inte mindre.

## T2. Flödeskontrollen är återaktiverad i samtliga fall

`noOverflow` körs nu i alla 14 skärmfall, utan undantag. Den kommentar som förklarade undantaget är borta.

## T3. Sticky-logikens stabilitet

Ett nytt fall, `stabil`, monterar kortet en gång och sveper sedan vyn fram och tillbaka medan kortet står kvar. Vid varje steg mäts läget **två gånger** med en målning emellan; skiljer sig mätningarna är det ett fladder och påståendet faller. Vid varje steg prövas också regeln: ryms raden inom 30 % av vyn och skärmen är över 520 px, ska den vara fastnålad, annars ligga i flödet.

| Svep | Steg | Lägesbyten |
|---|---|---|
| Höjd 760 → 660 → 760 vid 34 px text | 13 | **2** — ned vid 670, upp vid 680 |
| Bredd 390 → 320 → 390 vid 700 px höjd | 7 | **2** — ned vid 330, upp vid 360 |
| Textstorlek 17 → 34 → 17 px vid 390 × 640 | 11 | **2** — ned vid 34 px, upp vid 31 px |

Sex byten på 31 steg, vart och ett vid en verklig gränspassage. **Samma storlek ger samma läge oavsett från vilket håll man kommer** — ingen hysteres, ingen växling fram och tillbaka, inget steg där mätningen rör sig av sig själv. Det stämmer med hur koden är byggd: lägesbytet ändrar bara `position`, inte radens höjd, så det finns ingen återkoppling som kan svänga.

## T4. Uppstädning vid avmontering

Ett nytt fall, `stadning`, byter ut `ResizeObserver` och fönstrets `addEventListener`/`removeEventListener` mot räknande varianter **före** monteringen:

| Steg | Iakttagare | Fönsterlyssnare |
|---|---|---|
| Efter montering och öppnat urval | 1 | 1 |
| Efter `unmount` | **0** | **0** |

Kortet är också borta ur dokumentet efteråt. Ingen lyssnare och ingen iakttagare läcker.

**Begränsning, uppmätt och inte antagen:** den här ramen får **noll** `ResizeObserver`-anrop, trots att radens höjd verkligen gick från 203 px till 68 px, och **noll** `resize`-händelser, trots att `innerHeight` ändrades. Båda är mätta, inte förmodade. Stabilitetsprovet väcker därför ommätningen genom komponentens andra väg, fönsterlyssnaren. Att iakttagaren finns och kopplas ned är bevisat; att den i en riktig webbläsare utlöser ommätning när texten ändras utan att fönstret ändras är **inte** bevisat av ett automatiskt test och bör bekräftas för hand.

## T5. Gatorna — vad som är bevisat och vad som inte är det

**Bevisat befintligt.** Den parallella webbläsargaten är röd på oförändrad bas-HEAD: 5 respektive 2 fallerade filer i de två baslinjekörningarna i §3. `chat-session-privacy` och `my-reflections` föll i samtliga körningar, i båda versionerna. Den parallella enhetsgaten (`test:unit` i prebuild) faller likadant på baslinjen: `misspelled-url-redirects` i 2 av 3 baslinjekörningar.

**Inte fastställt.** Rotorsaken är inte bevisad. Navigeringstid under parallell last är den bästa förklaringen — `my-reflections` tar 46,7 s ensam mot en budget på 60 s och dirigerar varje begäran genom `page.route`, och felen är uteslutande timeouts i `beforeAll`/`beforeEach` och `page.goto` — men det är en hypotes byggd på mätningar, inte en fastställd orsak.

**Inte uteslutet.** Att den här leveransen bidragit till lasten är inte uteslutet. Den lägger till en sextonde webbläsartestfil och 25 enhetstester till en svit som redan ligger på gränsen. Spridningen inom en och samma version är lika stor som skillnaden mellan versionerna, så underlaget räcker inte för att vare sig visa eller utesluta ett bidrag.

Båda gatorna förs vidare som **ett eget tekniskt uppdrag om teststabilitet**, skilt från den här leveransen.

## T6. Slutverifiering, andra omgången

| Kontroll | Kommando | Resultat |
|---|---|---|
| Typkontroll | `npm run check` | **0 fel, 0 varningar** |
| Bygge | `npm run build` | **Godkänt** (avslutskod 0). Prebuild: 250 filer, 3031 tester, 18 hoppade. Bygget 18,6 s + 42,4 s |
| Riktat Chromiumtest | `npx vitest run --disableConsoleIntercept tests/runtime/period-summary-selection.browser.test.ts` | **1 passed**, 16 fall |
| Presentationslås | `npx vitest run src/routes/framsteg/period-summary-selection-presentation.test.ts` | **26 passed** |
| Kortets enhetstester | `npx vitest run src/routes/framsteg/period-summary-card.test.ts` | **8 passed** |
| **Webbläsarsvit, seriellt** | `npx vitest run --reporter=verbose --no-file-parallelism browser.test` | **16/16 filer, 106/106 tester**, 487 s, noll timeouts |
| **Webbläsarsvit, parallellt (ordinarie)** | `npx vitest run --reporter=verbose browser.test` | **15/16 filer, 105/106 tester**, 183 s. Faller: `my-reflections`, två `page.goto: Timeout 60000ms`. Inga hook-timeouts |

Om prebuild fallerar ska hela `npm run build` räknas som underkänt, oavsett att kompileringen går igenom. I den här omgången gick prebuild igenom och bygget är godkänt. I tidigare omgångar gjorde det inte det, och de redovisas som underkända bygg i §5 och §3.4.

Den seriella körningen är grön. **Det är inte en grön ordinarie testgate** — den ordinarie gaten är parallell, och den är röd.

## T7. Testfallen nu

16 fall i en Chromium-start:

| Läge | Fall | Vad som prövas |
|---|---|---|
| `full` | 320/390/768/1440 × 760 | Hela batteriet vid vanlig text |
| `kort` | 320 × 480 | Hela batteriet på låg skärm |
| `text200` | 390 × 760 | Hela batteriet vid 200 % text |
| `text200rad` | 390 × 700/667/600/521/520/480, 320 × 600/480 | Radens läge, höjd, andel, synlighet, fokusöverlapp, tryckytor, **horisontellt flöde** och framrullning |
| `stabil` | 390 × 760, sveper själv | Inget fladder vid ändrad höjd, bredd och textstorlek |
| `stadning` | 390 × 760 | Iakttagare och lyssnare städas bort vid avmontering |

## T8. Git efter andra omgången

```
 M src/lib/components/ConsentGate.svelte
 M src/lib/components/progress/PeriodSummaryCard.svelte
 M src/routes/framsteg/period-summary-card.test.ts
 M tests/runtime/progress-health-withdrawal.browser.test.ts
?? docs/qa/
?? src/routes/framsteg/period-summary-selection-presentation.test.ts
?? tests/runtime/period-summary-selection.browser.test.ts
```

```
 src/lib/components/ConsentGate.svelte              |  16 +
 src/lib/components/progress/PeriodSummaryCard.svelte | 585 ++++++++++++++---
 src/routes/framsteg/period-summary-card.test.ts    |  12 +-
 tests/runtime/progress-health-withdrawal.browser.test.ts |   2 +
 4 files changed, 568 insertions(+), 47 deletions(-)
```

Nya filer: `tests/runtime/period-summary-selection.browser.test.ts` (733 rader), `src/routes/framsteg/period-summary-selection-presentation.test.ts` (257 rader), `docs/qa/2027-01-01/` och `docs/qa/2027-01-02/`.

Oförändrat: ingen staging, commit, push, synkning, PR, merge eller deploy. `E:/mittpsyke-main` står på `51ba4763`, gren `claude/project-thread-2rxzaq`, 45 ändrade filer — orörd. GA4 avstängt och orört. Baslinjeworktreen `E:/mittpsyke-worktrees/aterblick-baslinje` står kvar tills slutgranskningen är klar.

## T9. Kvarvarande, klassificerat efter konsekvens

| Sak | Konsekvens | Hör till leveransen? |
|---|---|---|
| Parallell webbläsargate röd | Blockerar en grön ordinarie gate i CI | Nej — bevisat befintligt, eget uppdrag. Bidrag inte uteslutet |
| Parallell enhetsgate ostabil | Samma | Nej — bevisat befintligt, eget uppdrag |
| `ResizeObserver`-vägen inte utlöst i test | Ingen känd användarpåverkan; vägen finns och städas | Ja — begränsning i testmiljön, bör bekräftas för hand |
| Dagbokens fokusåterställning | Separat uppdrag sedan tidigare | Nej |
| Raden 255 px i stället för 203 px på 320 px bred skärm vid 200 % text | Ingen — raden ligger i flödet där, och tryckytan blev större | Ja, följd av rättningen, dokumenterad |
