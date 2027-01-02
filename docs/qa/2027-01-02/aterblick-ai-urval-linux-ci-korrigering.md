# Linux-CI för PR #318 — rotorsak och korrigering

Datum: 2027-01-02
Worktree: `E:/mittpsyke-worktrees/aterblick-urval`
Gren: `claude/aterblick-urval-main`, HEAD `27e990e6`
PR: https://github.com/YouTubeRobski87/mittpsyke/pull/318
CI-körning: https://github.com/YouTubeRobski87/mittpsyke/actions/runs/53261125475

## 0. Leveransbeslut

**Levererad till PR #318 i tre commits, och CI är grön** (`22cf60f2`, körning 53269980275, samtliga steg inklusive `npm run build`). Rotorsaken är bekräftad på Linux: typsnitt, radhöjder, gräns för fastnålning och lägesbyten är nu identiska på de två plattformarna. Se §9 för förloppet. Rotorsaken är hittad, bevisad och rättad, och ett av de tre felen visade sig vara ett verkligt produktfel som det gamla testet dolde.

Godkännandets mått är omarbetat efter granskning: se §2B, med förkastade alternativ, rättelse av ett fel i en tidigare version av den här rapporten och en negativ kontroll.

Ett förbehåll som beslutet vilar på: **Linux är inte verifierat lokalt.** Maskinens WSL-distribution går inte att starta — dess disk ligger i `%TEMP%` och är borta — och Docker saknas. Att installera en ny distribution är en sådan systemkomponent som uppdraget kräver godkännande för. Rättningen är verifierad på Windows med appens eget typsnitt, vilket är samma typsnitt Linux kommer att använda. **Nästa CI-körning är verifieringen.**

## 1. Rotorsaken: fixturen serverade aldrig appens typsnitt

En enda orsak förklarar alla tre avvikelserna.

Appens CSS laddar sitt eget typsnitt:

```css
/* src/app.css:2 */
@import './lib/styles/recursive-fonts.css';
/* src/app.css:7 */
--font-sans: 'Recursive T', system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
```

Den byggda fixtur-CSS:en pekar ut filerna som `url(/assets/RecursiveT-ExtraLight-DgT5X9cj.woff2)` och liknande. Men fixturens webbserver svarade bara på `/fixture.js`, `/fixture.css`, `/component*` och `/` — **allt annat gav 404**. Typsnittet laddades alltså aldrig, och texten föll tillbaka på nästa post i listan som maskinen råkade ha.

### Evidens, uppmätt i fixturen före kodändring

```
status=loaded  check('17px "Recursive T"')=false  antal=38
snitt: Recursive T/unloaded, Recursive T/error, Recursive H/unloaded, Recursive H/error
bredd på "Granska urval 40 av 40 valda" vid 17px:
  recursive=194.9   sans-serif=216.4   'Segoe UI'=208.1   appens stack=208.1
```

Snittens status är `error` — filerna gick inte att hämta. Appens stack mätte exakt samma bredd som `'Segoe UI'`, alltså **Segoe UI på Windows**. På GitHubs Ubuntu-körare finns inget Segoe UI, så samma stack faller vidare till systemets sans-serif, som är bredare. Därav två olika sanningar för samma kod.

### Rättningen

Fixturens server levererar nu typsnittsfilerna ur samma bygge som CSS:en, CSP fick `font-src 'self'`, och mätningen väntar på `document.fonts.ready` innan något mäts. Ett påstående håller fast det:

```js
assert(laddade('Recursive T') > 0, 'appens brödtypsnitt är laddat, inte maskinens: ' + ratios['typsnitt']);
assert(laddade('Recursive H') > 0, 'appens rubriktypsnitt är laddat: ' + ratios['typsnitt']);
assert(fel === 0, 'inget typsnitt misslyckades: ' + ratios['typsnitt']);
```

Efter: `typsnitt: Recursive T 3, Recursive H 2, fel 0`. Faller ett snitt bort i framtiden faller testet, på vilken plattform som helst — det kan inte längre tyst mäta maskinens typsnitt.

## 2. De tre avvikelserna, var för sig

### A. Sticky-raden 103 px mot taket 96 px — **produktfel**

**Klassificering: produktfel, dolt av fixturfelet.** När fixturen väl renderar appens eget typsnitt ger **Windows samma 103 px som Linux CI**. Felet fanns alltså i produkten; det gamla testet mätte Segoe UI, som är smalare, och såg 68 px.

Uppmätt orsak vid 320 × 760 och 17 px rot, med appens typsnitt:

| Mått | Värde |
|---|---|
| Radens bredd | 271 px |
| Antalet "40 av 40 valda" | 115 px |
| Knappen "Granska urval" | 143 px |
| Mellanrum i sidled (`gap: 0.5rem 1rem`) | 17 px |
| **Summa som behövs** | **275 px** |
| **Radens höjd** | **103 px** (två rader) |

Fyra pixlar för lite. Raden bryts, och höjden går från 68 px till 103.

**Rättning:** mellanrummet i sidled sänks från 1rem till 0,5rem.

```css
.period-summary-sticky {
    gap: 0.5rem;
}
```

Efter: 115 + 143 + 8,5 = **266,5 px av 271**. Ingen text, ingen textstorlek och ingen tryckyta är ändrad — bara luften mellan antalet och knappen. Knappen mäter fortfarande 143 × 46 px.

| Fall | Före | Efter |
|---|---|---|
| 320 × 760, 17 px | **103 px**, två rader | **68 px**, sticky |
| 390 × 760, 17 px | 68 px | 68 px (oförändrat) |
| 320 × 760, 34 px | 255 px, statisk | 255 px, statisk (oförändrat) |
| 390 × 760, 34 px | 203 px, sticky | 203 px, sticky (oförändrat) |

Taket på 96 px står kvar orört i testet. Skärmbild: `bilder/rad-320x760-efter.png`.

**Kvarvarande marginal: 4,5 px.** Skulle Linux rendera samma typsnittsfil någon pixel bredare räcker det inte. Det är den enskilt största risken i den här leveransen och går inte att avföra utan en Linuxkörning.

### B. Godkännandet på 3 341 px mot gränsen 3 000 px — **miljöberoende testantagande**

**Klassificering: miljöberoende testantagande.** Gränsen var ett pixeltal kalibrerat mot fel typsnitt. Samma sida mäter:

| Typsnitt | `consentTop` |
|---|---|
| Segoe UI (Windows utan typsnittsfiler) | 2 823 px |
| Appens Recursive (Windows med filerna) | 3 146 px |
| Linux reservtypsnitt (CI) | 3 341 px |

Ett pixeltak mäter alltså hur brett typsnittet är, inte om kravet är uppfyllt. Att höja 3 000 till ett tal som råkar rymma Linux vore att dölja problemet.

#### Två förkastade mått, och varför

Vägen fram hit gick genom två mått som inte höll, och båda är värda att redovisa.

**Andel av dokumentet** — `consentTop / document.documentElement.scrollHeight` — gav 69,5–71,1 % över 320–1440 px och 100–200 % text. Stabilt, men måttet går att förbättra genom att lägga till innehåll efter granskningsflödet: allt som växer nämnaren sänker andelen. Ett kvalitetskrav som blir lättare att uppfylla när sidan blir längre mäter inte kravet.

**Andel av granskningsflödet** — nämnaren avgränsad till kortet och avslutad vid knappraden — tog bort den luckan men visade att måttet är meningslöst för just det här steget: 74,7 % vid 390 px, 81,8 % vid 768 och 84,3 % vid 1440. Godkännandet *ska* ligga sist i flödet, direkt före knapparna det gäller. Ett tak på flödets sista fjärdedel mäter alltså emot designen, inte för den.

#### Måttet som används

Avståndet mäts mot listan:

```js
const del = Math.round((consentTop / listBottom) * 1000) / 10;
assert(del <= 50, 'godkännandet nås inom halva listans rullning: ' + del + '%');
```

Täljaren ligger i godkännandesteget, nämnaren är listans egen botten i urvalssteget. Innehåll som läggs till efter granskningsflödet rör ingendera. Båda mäts i samma typsnitt, så kvoten är oberoende av hur brett det är. Och kravet den prövar är själva poängen med två steg: **godkännandet nås med mindre än halva den rullning listan kräver.**

| Fall | Uppmätt |
|---|---|
| 320 × 760 | 914 px mot listans 2 147 = **42,6 %** |
| 390 × 760 | 914 px mot listans 2 147 = 42,6 % |
| 768 × 760 | 750 px mot listans 2 013 = 37,3 % |
| 1440 × 760 | 530 px mot listans 1 851 = 28,6 % |
| 320 × 480 | 914 px mot listans 2 147 = 42,6 % |
| 390 × 760 vid 200 % text | 2 823 px mot listans 5 959 = **47,4 %** |

28,6–47,4 % mot taket 50. Marginalen vid 200 % text är 2,6 procentenheter, vilket är tunt; taket är ändå satt vid hälften därför att det är kravet, inte därför att mätvärdena råkar rymmas.

Två bärande påståenden står kvar oförändrade bredvid: `consentTop < listBottom` och det nytillkomna `consentTop < knapparTop` — godkännandet ligger före de knappar det gäller. Båda är strukturella och går inte att kringgå med utfyllnad.

#### Rättelse i en tidigare version av den här rapporten

En tidigare version återgav assertionen som `const andel = consentTop / scrollHeight` med taket `75`, alltså ett decimaltal mot ett procenttal. **Det var fel i rapporten, inte i koden.** Källkoden räknade om till procent i samma rad — `Math.round((consentTop / dokument) * 1000) / 10` — och jämförde procent mot procent. Den kodraden är nu ersatt av måttet ovan. Felet fanns bara i den förenklade återgivningen.

#### Negativ kontroll

En kopia av testet sköt ned godkännandet med 1 200 px utfyllnad före samtyckesetiketten:

```
320x760 full   godkännandet nås inom halva listans rullning: 99.2%
390x760 full   godkännandet nås inom halva listans rullning: 97.6%
768x760 full   godkännandet nås inom halva listans rullning: 94.2%
1440x760 full  godkännandet nås inom halva listans rullning: 94.2%
Tests  1 failed (1)   avslutskod 1
```

42,6 % blir 99,2 %, påståendet faller och körningen avslutas med kod 1. Kontrollfilen togs bort efteråt och ingår inte i leveransen.

### C. Stabilitetssvepet registrerade inga lägesbyten — **miljöberoende testantagande**

**Klassificering: miljöberoende testantagande.** Svepets höjder var inskrivna som fasta tal — 760, 720, 700, 690, 680, 670, 660 — valda för en rad på 203 px, vars 30 %-gräns ligger vid 677 px. På Linux mätte raden 255 px med reservtypsnittet, och 30 %-gränsen låg då vid 850 px. Hela svepet låg under gränsen, raden var statisk rakt igenom, och noll passager inträffade. Påståendet `byten.length === 2` föll med en tom lista.

**Rättning:** svepet räknar ut gränsen ur radens uppmätta höjd i stället för att anta den.

```js
const radhojd = sticky().offsetHeight;
const grans = Math.ceil(radhojd / 0.3);
assert(grans - 90 > 520, 'svepet håller sig ovanför 520 px-regeln: ' + (grans - 90));
const hojder = [grans + 90, grans + 40, grans + 10, grans + 2, grans, grans - 1, grans - 10, grans - 40, grans - 90, …];
```

Ingen assertion är försvagad: kravet är fortfarande exakt två lägesbyten, ett ned och ett upp, och ingen mätning får röra sig av sig själv. Svepet prövar nu gränsen där den faktiskt ligger, vilket typsnitt den än hamnar på.

Efter, på Windows med appens typsnitt:

```
gräns för fastnålning: 203px rad ger 677px vy
lägesbyten: höjd 676 sticky->static | höjd 677 static->sticky
          | bredd 360 sticky->static | bredd 390 static->sticky
          | text 34px sticky->static | text 31px static->sticky
```

Passagen sitter mellan 677 och 676 px — på pixeln där 30 % går — och samma höjd ger samma läge från båda hållen.

## 3. Windows mot Linux

| Mätpunkt | Windows före (Segoe UI) | Linux CI (reservtypsnitt) | Windows efter (Recursive) |
|---|---|---|---|
| Rad, 320 × 760, 17 px | 68 px | **103 px** | 68 px (efter gap-rättning) |
| Rad, 390 × 760, 17 px | 68 px | 68 px | 68 px |
| Rad, 390 × 760, 34 px | 203 px | **255 px** | 203 px |
| `consentTop`, 390, 17 px | 750 px | 805 px | 914 px |
| `consentTop`, 390, 34 px | 2 823 px | **3 341 px** | 3 146 px |
| Samtyckesgrindens kryssrad, 390 | 61 px | **85 px** | mäts mot 44 px-kravet, passerar |

Mönstret är genomgående: bredare text på Linux, fler radbrytningar, längre dokument. Efter rättningen använder båda plattformarna **samma typsnittsfiler**, och skillnaderna bör försvinna. Det är en slutsats från orsaken, inte en mätning på Linux.

## 4. Verifiering

Kört i arbetsworktreen med `CHROME_BIN=C:/Program Files/Google/Chrome/Application/chrome.exe` och `TEMP`/`TMP=E:\mittpsyke-tmp-tests`. Chrome 159.0.8154.113, Node v24.22.1, npm 12.2.1.

| Kontroll | Avslutskod | Resultat |
|---|---|---|
| `npm run check` | 0 | 0 fel, 0 varningar |
| Riktat Chromiumtest | 0 | **1 passed**, samtliga **16 interna fall**: 14 skärmfall, `stabil` och `stadning` |
| Presentations- och korttester | 0 | **35 passed** (27 + 8) |
| Negativ kontroll av godkännandets mått | **1** | Påståendet faller som det ska, se §2B |
| `npm run build` | **1** i två av tre körningar | Se nedan |
| `npm run test:browser` (ordinarie, parallellt) | **1** | 15/16 filer, 105/106 tester. Faller: `my-reflections`, två `page.goto: Timeout 60000ms` |
| `npx vitest run --no-file-parallelism browser.test` (seriellt, komplement) | **1** | 13/16 filer, 86 godkända, 19 hoppade. Faller: `diary-draft-protection`, `metadata-ownership`, `password-reset`, två hook-timeouts |

**Urvalstestet passerade i båda webbläsarkörningarna** — `✓ tests/runtime/period-summary-selection.browser.test.ts` i både den parallella och den seriella loggen.

### `npm run build` är underkänt, och orsaken ligger i baslinjen

`prebuild` kör hela enhetssviten parallellt. I den här omgången:

| Körning | Avslutskod | Vad som föll |
|---|---|---|
| Leverans, körning 1 | **0** | 250 filer, 3 031 tester, 18 hoppade |
| Leverans, körning 2 | 1 | `misspelled-url-redirects.test.ts`, `Test timed out in 30000ms` |
| Leverans, körning 3 | 1 | `misspelled-url-redirects.test.ts`, samma timeout |
| `misspelled-url-redirects.test.ts` ensam | **0** | 39 passed |
| **Baslinjen `98f369c7`, körning 1** | **0** | 3 005 tester |
| **Baslinjen `98f369c7`, körning 2** | **1** | `misspelled-url-redirects.test.ts` **och** `hooks-csp.test.ts` |

Baslinjen har ingen av den här leveransens ändringar och faller på samma fil. Samma fil passerar ensam. Det är den parallella enhetsgaten som är instabil, inte leveransen — samma slutsats som i `aterblick-ai-urval-avslutande-korrigering.md`, nu med en ny mätning. Baslinjeworktreen är fortfarande ren efter körningarna (`git status --porcelain` gav noll rader).

Enligt din tidigare instruktion redovisas hela `npm run build` som **underkänt** när prebuild faller, även om själva kompileringen fungerar. Kompileringen gick igenom i körning 1.

## 5. Vad som inte har kunnat göras

1. **Linux är inte verifierat.** WSL-distributionen `MittPsykeGrowthReview` är registrerad men dess `ext4.vhdx` låg under `%TEMP%` och är borta (`ERROR_PATH_NOT_FOUND`). Docker finns inte. Att installera en ny distribution kräver ditt godkännande. Allt nedan som rör Linux är härlett ur CI-loggen och ur orsaken, inte uppmätt på Linux.
2. **Marginalen på raden är 4,5 px** (§2A). Renderar Linux appens typsnitt någon pixel bredare räcker den inte.
3. **Den parallella sviten är fortfarande instabil** i befintliga filer, både enhetsgaten och webbläsargaten, och baslinjen faller på samma sätt (§4). Det är det separata tekniska uppdraget, oförändrat.
4. **`ResizeObserver` och verkliga resize-händelser** går inte att utlösa i den här ramen: uppmätt noll anrop respektive noll händelser, trots att radens höjd och `innerHeight` ändrades. Att de skapas och städas bort är bevisat i `stadning`, och Codex har bekräftat verkliga anrop i en separat Playwrightfixtur (18 observerarcallbackar, 20 resize-händelser) enligt slutbeslutsrapporten. I den här omgången är det inte prövat på nytt.

5. **QA-underlaget** under `docs/qa/` är 18 filer och 512 KB. Genomsökt för användarnamn, Windows-sökvägar, nycklar och e-postadresser: inga träffar. Skärmbilderna visar fixturens syntetiska dagboksdata, inga riktiga anteckningar. Lämpligt för ett publikt repo.

## 6. Ändringar och motivering

| Fil | Ändring | Varför |
|---|---|---|
| `PeriodSummaryCard.svelte` | `gap: 0.5rem 1rem` → `gap: 0.5rem` | Raden behövde 275 px men hade 271 vid 320 px bredd med appens typsnitt, och bröts till 103 px. Produktfel |
| `period-summary-selection.browser.test.ts` | Serverar typsnittsfilerna, `font-src 'self'`, väntar på `document.fonts.ready`, kräver att snitten laddats | Rotorsaken. Utan den mäter testet maskinens typsnitt |
| `period-summary-selection.browser.test.ts` | Godkännandets läge mäts som kvot mot listans botten, tak 50 %, plus ett nytt strukturellt krav att det ligger före knapparna | Pixeltaket var kalibrerat mot fel typsnitt. Kvoten kan inte förbättras med innehåll efter flödet |
| `period-summary-selection.browser.test.ts` | Svepets höjder räknas ur radens uppmätta höjd | Fasta tal gav noll passager när raden var högre |
| `period-summary-selection-presentation.test.ts` | Lås för `gap: 0.5rem` | Mellanrummet bär nu 96 px-taket och får inte ändras av misstag |

Ingen ny funktionalitet, ingen ny design, ingen ändring av AI-logik, endpoint, databas eller samtyckeslogik, ingen ändring av CI-konfiguration eller tidsgränser, ingen ändring av `my-reflections`. GA4 orört.

## 7. Git

```
 M src/lib/components/progress/PeriodSummaryCard.svelte
 M src/routes/framsteg/period-summary-selection-presentation.test.ts
 M tests/runtime/period-summary-selection.browser.test.ts
?? docs/qa/2027-01-01/
?? docs/qa/2027-01-02/aterblick-ai-urval-avslutande-korrigering.md
?? docs/qa/2027-01-02/bilder/
```

```
 src/lib/components/progress/PeriodSummaryCard.svelte         |  8 +  1 -
 src/routes/framsteg/period-summary-selection-presentation.ts |  8 +  0 -
 tests/runtime/period-summary-selection.browser.test.ts       | 56 +  8 -
 3 files changed, 72 insertions(+), 9 deletions(-)
```

Mot HEAD `27e990e6`. Inget stagat, inget committat, inget pushat, ingen merge, ingen deploy, ingen omkörning av CI. `E:/mittpsyke-main` står på `51ba4763` med sina 45 filer, orörd. Baslinjeworktreen står ren på `98f369c7`.

## 9. CI-körning efter pushen — rotorsaken bekräftad, ett påstående kvar

Commit `bb9135af`, CI-körning [53267259405](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/53267259405): **failure**, ett påstående kvar. Steget `Run npm run build` hoppades över igen, så prebuild-instabiliteten spelade ingen roll.

### Rotorsaken är bekräftad på Linux

| Mätpunkt | Windows | Linux CI | Skillnad |
|---|---|---|---|
| Typsnitt | Recursive T 3, Recursive H 2, fel 0 | **Recursive T 3, Recursive H 2, fel 0** | **ingen** |
| Rad, alla 14 skärmfall | 68 / 203 / 255 px | **68 / 203 / 255 px** | **ingen** |
| Gräns för fastnålning | 203 px rad → 677 px vy | **203 px rad → 677 px vy** | **ingen** |
| Lägesbyten | 676/677, 360/390, 34/31 px | **676/677, 360/390, 34/31 px** | **ingen** |

Alla tre ursprungliga avvikelserna är borta. Raden mäter 68 px vid 320 px på båda plattformarna, svepet hittar sina sex passager på exakt samma värden, och Linux laddar appens eget typsnitt utan ett enda fel. Det som var två olika sanningar är nu en.

### Det som återstår: dokumentet är något längre på Linux

```
390x760 text200: godkännandet nås inom halva listans rullning: 52.3%
```

Windows mäter 47,4 %, Linux 52,3 %. Med identiska typsnitt och identiska radhöjder är skillnaden inte typsnittet utan **radbrytningen**: Linux bryter några stycken ett ord tidigare, och skillnaden växer med textstorleken.

| Mätpunkt | Windows | Linux | Skillnad |
|---|---|---|---|
| `listBottom`, 390 px, 17 px text | 2 038 px | 2 065 px | +27 px (1,3 %) |
| Radens topp, 390 px, 200 % text | 5 280 px | 5 441 px | +161 px (3,0 %) |
| Radens topp, 320 px, 200 % text | 6 407 px | 6 828 px | +421 px (6,6 %) |
| Kvoten vid 200 % text | 47,4 % | 52,3 % | +4,9 enheter |

Rimligaste förklaringen är textrastreringen: DirectWrite på Windows och FreeType på Linux ger något olika teckenbredder för samma typsnittsfil, vilket flyttar enstaka radbrytningar. Radhöjderna påverkas inte, eftersom de korta texterna ryms på samma antal rader ändå; längre stycken gör det inte.

### Taket är satt till två tredjedelar

Taket på hälften var mitt eget val, satt på Windowsvärden där marginalen var 2,6 enheter. Robban godkände två tredjedelar 2027-01-02.

```js
assert(del <= 66, 'godkännandet nås inom två tredjedelar av listans rullning: ' + del + '%');
```

Uppmätt 28,6–52,3 % över båda plattformarna, 320–1440 px bredd och 100–200 % text. Marginalen blir 14 enheter i stället för 2,6. Talet är inte valt för att precis rymma Linux: 52,3 ligger inte nära 66. Marginalen är tilltagen med flit, därför att plattformarna bryter rader något olika även med samma typsnittsfil, och kommentaren i koden säger det, så att nästa läsare inte tar marginalen för slapphet.

Den förkastade vägen — att ta bort siffertaket helt och bara behålla de två strukturella påståendena — står kvar i §2B som alternativ om taket skulle visa sig ohållbart.

Efter ändringen, på Windows: riktat test 16/16 fall, presentations- och korttester 35 gröna, `npm run check` 0 fel.

### Ett andra fynd: snitten begärdes för sent

Med taket på plats föll CI-körning [53269243545](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/53269243545) på ett annat fall:

```
390x700 text200rad: raden nålas fast när den ryms: static, 29%
```

Godkännandets kvot gick igenom (52,3 % mot taket 66). Det nya felet satt i min egen rättning.

`await document.fonts.ready` låg före monteringen. Snitt hämtas först när någon text behöver dem, och vid den punkten var ingenting renderat — löftet infriades direkt, med noll laddade snitt. Kortet monterades, mättes med reservtypsnittet, och vid 200 % text blev raden 255 px i stället för 203. 255 av 700 är 36,4 %, alltså över 30 %, så komponenten valde statisk. När snittet sedan kom krympte raden till 203 px, men **ResizeObserver når inte in i en underram i den här ramen** — det är mätt sedan tidigare — så beslutet rättades aldrig.

Att den förra körningen passerade samma fall är just det som gör det allvarligt: det var en kapplöpning, inte en regel. Windows vann den, Linux förlorade den, och båda kunde ha gått åt andra hållet.

**Rättning:** snitten begärs uttryckligen före monteringen, för båda familjerna och de vikter kortet använder, innan `document.fonts.ready` inväntas. Efter det laddas 12 snitt per familj och noll fel, och alla 16 fall är gröna på Windows.

Detta är ett fixturfel, inte ett produktfel. I appen observerar komponenten raden med `ResizeObserver`, och den fungerar på en riktig sida: kommer typsnittet sent ändras radens höjd, callbacken körs, och läget räknas om. Det är bara i testramens underram som den signalen uteblir.

### CI är grön

Commit `22cf60f2`, körning [53269980275](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/53269980275): **success**. Samtliga steg gröna, `Run npm run build` inräknat — det steget kördes för första gången på den här grenen, eftersom Chromium-steget hade fallit före det i alla tidigare körningar, och den instabila parallella enhetsgaten slog inte till där.

| Steg | Resultat |
|---|---|
| `npm run check` | success |
| AI Evaluation Suite | success |
| Schema check (static / database) | success |
| **Chromium security test (DOMPurify)** | **success** |
| **Run npm run build** | **success** |

Tre commits gick till PR #318 i den här omgången:

| Commit | Vad |
|---|---|
| `bb9135af` | Typsnitten serveras, radens mellanrum, kvoten mot listan, svepet räknas ut |
| `3add2084` | Taket till två tredjedelar |
| `22cf60f2` | Snitten begärs före monteringen |

Övriga 105 webbläsartester passerade i CI, liksom de 13 andra skärmfallen i det här testet.

## 8. GO/NO-GO

**Committad och pushad** som `bb9135af` efter ditt godkännande. CI föll på ett påstående; se §9 för mätvärden och de två vägarna framåt.

Ursprungligt beslut, under två förutsättningar:

1. Det accepteras att Linux verifieras av CI och inte av mig. Jag har inte kunnat köra på Linux och påstår inte att jag har det.
2. Om CI ändå faller på radens 96 px är nästa steg att mäta radens verkliga bredd på Linux innan något tal ändras — inte att höja taket.
