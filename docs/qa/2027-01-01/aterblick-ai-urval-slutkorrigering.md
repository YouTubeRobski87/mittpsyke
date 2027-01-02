# Slutkorrigering efter Codex omgranskning: Återblick AI-urval

**Datum:** 2027-01-01
**Worktree:** `E:/mittpsyke-worktrees/aterblick-urval`
**Branch:** `claude/aterblick-urval-main`, bas-HEAD `98f369c7acbf5111ddbd96e3342d346e16150ccc`
**Granskningar:** `aterblick-ai-urval-codex-review.md` och
`aterblick-ai-urval-codex-omgranskning.md`, båda oförändrade.

**Ingenting är stagat, committat, pushat, rebasat, mergat eller deployat.**
Ingen synkronisering mot `origin/main`.

Rapporten täcker två omgångar: slutkorrigeringen och de beslut som följde på
den. Besluten var:

1. Radens höjd vid 200 % text godkänns som ett dokumenterat undantag från det
   tidigare höjdtaket på 160 px.
2. GO för minsta nödvändiga CSS-ändring i `ConsentGate.svelte`.
3. Dagbokens fokusåterställning blir ett eget uppdrag; ingen ändring här, och
   rotorsaken ska inte behandlas som bevisad.

---

## 0. En rättelse som ändrar flera siffror

Under arbetet med samtyckesgrinden visade det sig att **webbläsartestets
fixtur satte `html { font-size: 16px }`**, medan appen själv sätter **17 px**
(`src/app.css:133`). Fixturen mätte alltså en app som inte finns, och 200 %
räknades från fel grund: 32 px i stället för 34 px.

Fixturen använder nu appens egen rotstorlek, 17 px och 34 px. Det gör testet
strängare, inte mildare, men **alla pixelvärden i den tidigare versionen av
den här rapporten är därmed ersatta**. Den viktigaste följden står i avsnitt 2:
godkännandeknappen var aldrig 42 px i appen, den var 45 px. Det var etiketten
som var för låg.

---

## 1. Rotorsaken till raden vid 200 % text

### Reproducerat

Reproducerat i en iframe på 390 × 760 px med förstorad text. Mätvärdena stämde
med Codex:

| Mätning | Värde |
|---|---|
| Radens rektangel | **1060–1252 px** |
| Synlig skärmhöjd | 760 px |
| `scrollY` | 0 |
| `position` | `sticky` |

### Rotorsaken

Den mätning som saknades var **var sektionen börjar**:

| Element | Rektangel |
|---|---|
| Kortet `.period-summary` | 32 – 4435 |
| **Sektionen `.period-summary-select`** | **1060 – 4435** |
| Raden, som sticky | 1060 – 1252 |
| Raden, utan sticky | 4244 – 4435 |

Sektionen börjar 1 060 px ned, alltså 300 px under vikten, eftersom kortets
rubrik och inledande text ensamma är drygt 1 000 px höga vid förstorad text.

En `position: sticky` kan aldrig lyfta ett element ovanför sin egen behållare.
Raden låg i sektionen och kunde därför som mest dras upp till sektionens
överkant. Vid vanlig text börjar sektionen inom vyn, och då nålades raden fast
som den skulle. Det är därför felet bara syntes vid förstorad text.

Ärvd `overflow`, `transform` och `contain` var rena hela vägen upp till
`<html>`. Det var inte en fixturegenhet och inte en webbläsarbugg, utan en
felplacerad behållare.

### Åtgärden

Raden ligger nu direkt i kortet, som syskon efter sektionen. Behållaren blir
hela kortet, som börjar vid 32 px, och raden nålas fast så snart kortet syns.
Uppmärkningen i raden är oförändrad, liksom ordningen i dokumentet.

| Läge | Före | Efter |
|---|---|---|
| 390 × 760, vanlig text | 696–760 av 760 | **692–760 av 760** |
| 390 × 760, 200 % text | 1060–1252, under vikten | **557–760 av 760** |

### Ett fel till, som flytten avslöjade

När raden väl syntes vid 200 % föll fokuskontrollen: `scroll-margin-block-end`
var `5.5rem`, mindre än radens höjd, så ett fokuserat element kunde hamna under
raden. Marginalen är nu bunden till ett eget värde med uttalat syfte:

```css
.period-summary {
	/* Rullmarginalen måste vara större än den kompakta radens höjd ... */
	--period-summary-focus-gap: 7rem;
}
```

Testet **mäter att marginalen är större än radens uppmätta höjd** i varje läge,
i stället för att anta det.

### Skarpa assertions, inga överhoppade kontroller

De tidigare undantagen för 200 %-fallet är borttagna. Testet kräver nu:

| Kontroll | Krav |
|---|---|
| Synlighet | `top >= 0 && bottom <= innerHeight` i alla lägen utom `kort`, där raden är statisk enligt `@media (max-height: 520px)` |
| Höjd | högst **30 % av skärmhöjden** i alla lägen, och högst 96 px vid vanlig text |
| Fokusöverlapp | mäts för **varje** fokuserbart element, i **alla** lägen |
| Rullmarginal | större än radens uppmätta höjd |

Uppmätt, ur testets egen utskrift, med appens rotstorlek:

| Fall | Radens läge | Höjd | Andel av skärmen | Rullmarginal |
|---|---|---|---|---|
| 320 × 760 | 692–760 | 68 px | 8,9 % | 119 px |
| 390 × 760 | 692–760 | 68 px | 8,9 % | 119 px |
| 768 × 760 | 692–760 | 68 px | 8,9 % | 119 px |
| 1440 × 760 | 692–760 | 68 px | 8,9 % | 119 px |
| 320 × 480 kort | 1728–1796, statisk | 68 px | 14,2 % | 119 px |
| 390 × 760 vid 200 % | **557–760** | **203 px** | **26,7 %** | 238 px |

### Det dokumenterade undantaget

Vid 200 % text är raden **203 px, 26,7 % av en skärm på 760 px**. Det ligger
över det tidigare höjdtaket på 160 px, och är godkänt som ett dokumenterat
undantag med läsbarhet och tillgänglighet som skäl.

Vid vanlig text tar raden 68 px, 8,9 %. Den växer bara när användaren själv har
förstorat texten, och två rader är det minsta som får plats utan att klippa
antalet eller krympa knappen under 44 px. Taket i testet är 30 % av
skärmhöjden, så en framtida ändring som gör raden större faller.

---

## 2. Samtyckesgrindens klickytor

### Vad som faktiskt var fel

Mätt på renderade pixlar med appens riktiga CSS och appens egen rotstorlek,
**före** ändringen:

| Läge | `.consent-check` | Godkännandeknappen |
|---|---|---|
| 390 px, vanlig text, fin pekare | 306 × 61 | 226 × 45 |
| 390 px, vanlig text, grov pekare | 321 × 61 | 226 × 45 |
| **1440 px, vanlig text, fin pekare** | 1356 × **37** | 226 × 45 |
| **1440 px, vanlig text, grov pekare** | 1371 × **37** | 226 × 45 |
| 390 px, 200 % text, fin pekare | 246 × 252 | 246 × 190 |
| 390 px, 200 % text, grov pekare | 261 × 252 | 261 × 138 |

**Bara en av de två ytorna var faktiskt för liten: samtyckesetiketten.** Den är
37 px hög när texten ryms på en rad, alltså på breda skärmar, i båda
pekarlägena. Den globala 44 px-regeln i `src/app.css:602–608` gäller bara
`@media (pointer: coarse)` och träffar `button, a, [role="button"],
input[type="submit"], input[type="button"]` — **aldrig en `label`**. Etiketten
fick därför aldrig hjälp av den. Själva kryssrutan är 13 × 13 px; hela
etiketten är tryckytan.

Godkännandeknappen är **45 px** vid appens rotstorlek. Den tidigare uppgiften
om 42 px kom från fixturens 16 px-rot och gällde inte appen. Se avsnitt 0.

### Ändringen

Minsta möjliga: en regel, två selektorer, ingen ändrad logik, ingen ändrad
text, ingen global regel rörd.

```css
.consent-check,
.consent-actions button {
	min-height: 44px;
}
```

Bredden har alltid räckt, så bara en minsta höjd sätts. Texten står kvar där
den stod: etiketten har `items-start`, knappen centrerar själv. Regeln på
knappen binder inte vid appens nuvarande rotstorlek — den är ett skydd om
radhöjd eller padding ändras senare.

### Efter ändringen

| Läge | `.consent-check` | Godkännandeknappen |
|---|---|---|
| 320 px, vanlig text, fin pekare | 235 × 85 | 226 × 45 |
| 390 px, vanlig text, fin pekare | 305 × 61 | 226 × 45 |
| 390 px, vanlig text, grov pekare | 320 × 61 | 226 × 45 |
| 768 px, vanlig text, fin pekare | 683 × **44** | 226 × 45 |
| 1440 px, vanlig text, fin pekare | 1355 × **44** | 226 × 45 |
| 390 px, 200 % text, fin pekare | 244 × 267 | 244 × 202 |
| 390 px, 200 % text, grov pekare | 260 × 251 | 260 × 138 |

Samtliga ytor når 44 × 44 px i alla fyra kombinationerna av textstorlek och
pekarläge. Den enda synliga skillnaden är att etiketten blir 7 px högre på
breda skärmar.

**Kravet är ett påstående, inte ett loggat mätvärde.** `.consent-check` och
`.consent-actions button` ingår nu i testets `TARGETS`, som kräver minst
43,5 × 43,5 px av varje synlig tryckyta i varje läge. Att påståendet biter är
kontrollerat genom att tillfälligt ta bort regeln i `ConsentGate`: testet föll
då med

```
tryckyta i samtyckesgrind (consent-check flex items-start …): 1355 × 37 px
```

i fyra av de sex fallen. Regeln lades tillbaka och testet blev grönt igen.
Siffrorna i tabellen ovan skrivs dessutom ut, så marginalen till kravet går att
läsa av.

### Regressionskontroll på alla sju användningsställen

`ConsentGate` renderas av sju ställen:

| Ställe | Kontroll | Utfall |
|---|---|---|
| `ChatPage.svelte` | `chat-route.test.ts`, `chat-consent-error-visibility.test.ts` | godkänt |
| `ChatWindow.svelte` | `chat-mobile-keyboard-layout.test.ts`, `chat-session-privacy.browser.test.ts` | godkänt |
| `CookieBanner.svelte` | `cookie-banner-space.test.ts` | godkänt |
| `LocalEntriesImportPrompt.svelte` | `local-entries-import-prompt.test.ts` | godkänt |
| `progress/PeriodSummaryCard.svelte` | `period-summary-selection.browser.test.ts`, mätt ovan | godkänt |
| `dagbok/checkin/+page.svelte` | `diary-draft-protection.browser.test.ts`, `daily-question-scope.test.ts` | godkänt |
| `framsteg/+page.svelte` | `progress-analysis-presentation.test.ts`, `progress-health-withdrawal.browser.test.ts` | godkänt |

Alla dessa ingår i `npm run build` respektive `npm run test:browser`, som är
gröna enligt avsnitt 5. Ingen av dem behövde ändras.

`.consent-actions` är `position: sticky` i chattens skrollbehållare. Ändringen
rör bara minsta höjd och flyttar ingenting; chattens layouttest är grönt.

---

## 3. Dagbokens fokusåterställning

**Ingen ändring i dagbokens produktionskod. Befintliga testassertions är
orörda.** Det här avsnittet dokumenterar en **hypotes**, inte en bevisad
rotorsak, och lämnas över som eget uppdrag.

### Vad Codex såg

`tests/runtime/diary-draft-protection.browser.test.ts:300`: efter Escape var
dialogen stängd, men `document.activeElement.textContent.trim()` var `''` i
stället för `Stäng skrivytan`. Testet passerade isolerat.

### Försök att reproducera

**Inte reproducerat.** Tio fulla körningar av sviten, fullständiga utskrifter
sparade i `E:/mittpsyke-tmp-tests/browser-run-1.log` till `-10.log`.

| Körning | Maskinläge | Resultat |
|---|---|---|
| 1 | Ledig | 106/106 |
| 2 | Samtidig `npm run build` | 105/106 — `my-reflections`, `page.goto` 60 s |
| 3 | `build` + `vitest` samtidigt | 55 godkända, 3 fallerade — fyra filers `beforeAll` nådde 120 s, däribland `diary-draft-protection` |
| 4 | Samtidig `npm run build` | 105/106 — samma `my-reflections` |
| 5 | Ledig | 106/106 |
| 6 | Spel igång på maskinen | 56 godkända, 2 fallerade, 48 överhoppade |
| 7 | Spel igång | 76 godkända, 1 fallerat, 29 överhoppade |
| 8 | Spel igång | 56 godkända, 2 fallerade — `my-reflections` och `progress-health-withdrawal`, båda på tidsgränser för serverstart |
| 9 | Spelet stängt, parallell körning | 105/106 — `my-reflections`, `page.goto` 60 s |
| 10 | Spelet stängt, **seriell** körning | **106/106** |

Codex exakta fel kom inte tillbaka en enda gång, och i den gröna seriella
körningen passerade `diary-draft-protection` i sin helhet. Det som däremot går att visa
är att **sviten faller godtyckligt under processorlast**: filernas egna
SvelteKit-servrar hinner inte starta inom 120 sekunder, och vilken fil som
faller varierar. Samma last slog ut två enhetstester utan koppling till det här
arbetet — `hooks-csp.test.ts` och `misspelled-url-redirects.test.ts` — som var
gröna direkt efteråt. Inga tidsgränser har förlängts.

### Hypotesen

Koden bakom Escape, `src/routes/dagbok/checkin/+page.svelte:896–922`:

```js
// rad 903
leaveFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
// rad 905
leaveDialog.showModal();
// rad 912-914
leaveDialog.close();
if (!discard) {
	(leaveFocus?.isConnected ? leaveFocus : draftTextarea)?.focus();
```

`oncancel` (rad 2042–2044) anropar `preventDefault()` och sedan
`closeLeaveDialog(false)`, allt synkront. Det finns ingen kapplöpning mellan
webbläsarens egen fokusåterställning och appens.

Resonemanget bygger på vad `''` kan komma ifrån. Testet läser `textContent` på
det fokuserade elementet: på `<body>` ger det hela sidans text, på dialogen
dialogens text, på knappen `Stäng skrivytan`. Det enda målet i den här
kodvägen vars `textContent` är tomt är **`draftTextarea`**, en `<textarea>` med
`bind:value`. Vägen dit är reservfallet, som bara tas när `leaveFocus` inte
längre sitter i dokumentet.

**Detta är en slutledning, inte en observation.** Ingen körning har visat vilket
element som faktiskt var fokuserat, och det finns inget i materialet som säger
*när* eller *varför* noden skulle ha kopplats bort. Andra förklaringar kan
finnas.

### Föreslagen framtida korrigering

Om hypotesen stämmer ligger svagheten i att `leaveFocus` håller en DOM-nod över
omritningar. Samma mönster finns på `writeEditorOpener` (rad 871 och 930).
Förslaget till det egna uppdraget:

1. Lägg instrumentering i testet som skriver ut `tagName`, `id` och `className`
   på det fokuserade elementet när påståendet faller, så nästa träff ger svar.
2. Ersätt den fångade noden med en stabil referens, `bind:this` på knappen
   Stäng skrivytan, och låt reservfallet till skrivrutan gälla bara när knappen
   verkligen inte finns kvar.

Påståendet på rad 300 är riktigt som det står och bör lämnas orört.

---

## 4. Ändringar

| Fil | Ändring |
|---|---|
| `src/lib/components/progress/PeriodSummaryCard.svelte` | Raden flyttad ut ur sektionen; `--period-summary-focus-gap: 7rem` ersätter `5.5rem` |
| `src/lib/components/ConsentGate.svelte` | En regel: `min-height: 44px` på `.consent-check` och `.consent-actions button` |
| `tests/runtime/period-summary-selection.browser.test.ts` | Undantagen för 200 % borttagna; synlighet, höjdandel, fokusöverlapp och rullmarginal är nu assertions i alla lägen; grindens ytor och pekarläge mäts; fixturens rotstorlek rättad till appens egen; mätvärdena skrivs ut |
| `src/routes/framsteg/period-summary-selection-presentation.test.ts` | +2 tester: raden ligger i kortet, och marginalen är bunden till radens höjd |

Ingen server, AI-logik, endpoint, databas, GA4, global färgtoken eller global
CSS-regel ändrad. Inga samtyckeskrav, samtyckeslogik eller texter ändrade. Inga
tidsgränser förlängda och inga assertions försvagade — fyra kontroller som förut
hoppades över är nu skarpa, och fixturen mäter nu appens verkliga textstorlek.

---

## 5. Testresultat

Kört med:

```
CHROME_BIN="C:/Program Files/Google/Chrome/Application/chrome.exe"
TEMP="E:\mittpsyke-tmp-tests"  TMP="E:\mittpsyke-tmp-tests"
```

### Slutresultat

| Steg | Resultat | Tid |
|---|---|---|
| `npm run check` | **0 fel, 0 varningar** | — |
| `npm run build` | **grönt**. `prebuild` körde 252 filer: **3 029 godkända**, 18 överhoppade, 0 fallerade | 22,6 s + 53,6 s |
| **`npm run test:browser`, seriellt** | **16 av 16 filer, 106 av 106 tester, i samma körning** | **579,8 s** |
| `npm run test:browser`, parallellt som vanligt | 15 av 16 filer, 105 av 106 | 195,2 s |
| `period-summary-selection.browser.test.ts` | godkänt i alla sex fall, med grindens 44 px som påstående | — |
| `period-summary-selection-presentation.test.ts` | 24 godkända | — |
| `period-summary-card.test.ts` | 8 godkända | — |

Den gröna körningen är körning 10, utan parallell build och utan annan tung
belastning. Skillnaden mot den vanliga körningen är att filerna kördes en i
taget, `--no-file-parallelism`. Inga tidsgränser, assertions, testfiler eller
produktionsfiler ändrades mellan de två körningarna.

### Det enda som fallerade, och varför

Körning 9, den parallella, gav ett fel:

```
FAIL tests/runtime/my-reflections.browser.test.ts
  > söker lokalt över flera sidor, visar laddning, tål förskjutna sidor,
    redigerar, raderar och tömmer vid kontobyte
TimeoutError: page.goto: Timeout 60000ms exceeded.
Call log:
  - navigating to "http://127.0.0.1:5176/dashboard/reflektioner",
    waiting until "load"
 ❯ tests/runtime/my-reflections.browser.test.ts:90:14
```

Detta tillskrivs inte maskinbelastning. Filen kördes ensam direkt efteråt och
var grön, men **tog 46,7 sekunder**. Tidsgränsen på `page.goto` är 60 sekunder.
Marginalen är alltså drygt 13 sekunder, ungefär en fjärdedel, på en resa som
redan är den längsta i sviten.

Orsaken ligger i testets egen uppställning: det fångar **alla** förfrågningar
med `page.route('**/*')`, och `page.goto` väntar på `load`, alltså på samtliga
delresurser. Utvecklingsservern kompilerar `/dashboard/reflektioner` vid första
anropet, och varje modulbegäran går genom hanteraren. Med så liten marginal
faller filen så snart något annat delar på processorn — det är en svaghet i
testets utformning, inte ett symptom på just den här maskinen, och den fanns
före det här arbetet.

Tidsgränsen har inte rörts. Filen ligger utanför uppdraget och lämnas som den
är; den hör hemma i samma översyn som dagbokens fokusproblem.

### Hur mätvärdena läses av

```
npx vitest run --disableConsoleIntercept tests/runtime/period-summary-selection.browser.test.ts
```

Syntetiska dagboksuppgifter och mockade svar genomgående. Det enda POST-anropet
i urvalstestet är det mockade 403-svaret.

---

## 6. Skärmbilder

Nya bilder ligger i den här worktreen, i
`docs/qa/2027-01-01/bilder/`, tagna på den byggda komponenten med appens
riktiga CSS, mörka tema och appens egen rotstorlek:

| Fil | Visar |
|---|---|
| `urval-390.png` | Urvalet vid 390 px och vanlig text |
| `urval-390-200.png` | **Urvalet vid 200 % text** — raden nålad i underkant, synlig direkt medan inledningen fortfarande rullar under den |
| `grind-390.png` | `403 ai-consent` med vägarna ut |
| `grind-390-200.png` | Samma grind vid 200 % text |

De äldre bilderna under
`E:/mittpsyke-main/docs/planning/aterblick-period-summary-urval/` ligger kvar
orörda. De togs med fixturens felaktiga rotstorlek och är därför ersatta av
bilderna ovan.

---

## 7. Kvarvarande begränsningar

Ingen WCAG-överensstämmelse påstås. Värdena är mätningar på enskilda par och
ytor i en fixtur som monterar de riktiga komponenterna med appens riktiga CSS —
inte en fullständig granskning av `/framsteg` eller av chatten.

| Ej verifierat | Varför |
|---|---|
| **Grön svit i den vanliga parallella körningen** | 106/106 uppnåddes seriellt. Parallellt faller `my-reflections` på sin egen snäva tidsgräns, se avsnitt 5. Den filen ligger utanför uppdraget |
| **Webbläsarens egen zoom** | 200 % provas genom rotstorlek 34 px, 400 % genom 320 px bredd. Webbläsarens inbyggda zoom skalar även layoutvyn, vilket fixturen inte härmar |
| **Skärmläsare** | Kan inte köras härifrån. NVDA och VoiceOver behövs, särskilt för månadens mellanläge, antalet i raden och fokusflytten mellan stegen |
| **Den fullständiga appen** | Den rena worktreen saknar `.env`. Hela `/framsteg` med sidhuvud, navigation, riktig akuthjälp och en inloggad dagbok är inte provad |
| **De sex andra ställen som använder ConsentGate, visuellt** | Regressionskontrollen är deras befintliga tester, inte en ögonkontroll av varje yta. Cookiebannern och chattens grind är inte mätta i pixlar efter ändringen. 44 px-påståendet gäller grinden som den renderas i Återblick |
| **Grov pekare i det automatiserade testet** | Testets sex fall körs med fin pekare. Grov pekare är mätt för hand i webbläsarpanelen, inte låst av ett påstående |
| **409, 429 och dygnsgräns i klienten** | Bara kodgranskade. 403 `ai-consent` och 403 `health-consent` är körda |
| **Codex fel i `diary-draft-protection`** | Inte reproducerat på åtta körningar. Avsnitt 3 är en hypotes, inte en bevisad rotorsak |
| **Riktiga tangenttryck i automatiserat test** | Gjorda för hand i webbläsarpanelen, se förra rapporten. Att få in dem i Vitest kräver devtoolsprotokollet |

---

## 8. Git-status och diff

### Arbetsworktreen

```
sökväg  E:/mittpsyke-worktrees/aterblick-urval
branch  claude/aterblick-urval-main
HEAD    98f369c7acbf5111ddbd96e3342d346e16150ccc
```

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
 src/lib/components/ConsentGate.svelte              |  14 +
 .../components/progress/PeriodSummaryCard.svelte   | 532 +++++++++++++++++++--
 src/routes/framsteg/period-summary-card.test.ts    |  12 +-
 .../progress-health-withdrawal.browser.test.ts     |   2 +
 4 files changed, 513 insertions(+), 47 deletions(-)
```

Otrackat:

| Sökväg | Innehåll |
|---|---|
| `src/routes/framsteg/period-summary-selection-presentation.test.ts` | 240 rader |
| `tests/runtime/period-summary-selection.browser.test.ts` | 537 rader |
| `docs/qa/2027-01-01/` | den här rapporten, den förra korrigeringsrapporten, Codex två granskningar och `bilder/` med fyra skärmbilder |

Hela diffen:

```
git -C E:/mittpsyke-worktrees/aterblick-urval diff
```

Inget stagat, inget committat, ingen push, PR, rebase, synkning, merge eller
deploy.

### Den gamla worktreen — orörd

```
sökväg  E:/mittpsyke-main
branch  claude/project-thread-2rxzaq
HEAD    51ba476344e2179af30f38915f5d66c02d669411
filer   45 ändrade eller otrackade, varav 37 under src/
```

Inget `checkout`, `restore`, `reset`, `clean`, `stash`, branchbyte eller
`worktree remove` har körts där. Det enda som skrivits i den är de äldre
skärmbilderna under `docs/planning/aterblick-period-summary-urval/`. Nya
bilder ligger i arbetsworktreen.

---

## 9. Väntar på

Codex sista oberoende granskning.

Ingen commit utan ditt uttryckliga godkännande.
