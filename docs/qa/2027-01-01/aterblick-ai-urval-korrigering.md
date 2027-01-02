# Korrigeringar efter Codex granskning: Återblick AI-urval

**Datum:** 2027-01-01
**Worktree:** `E:/mittpsyke-worktrees/aterblick-urval`
**Branch:** `claude/aterblick-urval-main`, bas-HEAD `98f369c7acbf5111ddbd96e3342d346e16150ccc`
**Granskningsrapport:** `docs/qa/2027-01-01/aterblick-ai-urval-codex-review.md`, oförändrad.

**Ingenting är stagat, committat, pushat, rebasat, mergat eller deployat.**

Samtliga fyra fynd är åtgärdade. Arbetet hittade dessutom fyra fel som Codex
inte såg, varav tre är riktiga produktfel. De redovisas för sig nedan.

---

## 1. Åtgärd per granskningsfynd

### P1 — Felaktigt datumintervall i godkännandet

**Före:** texten före samtycket hämtade `preview.firstDate` och
`preview.lastDate`. Avmarkerade användaren den första eller sista anteckningen
stod fel datum kvar, medan servern räknade om `basis.firstDate/lastDate` efter
`omit`. Informationen närmast samtycket stämde alltså inte med det som skickades.

**Efter:** intervallet härleds ur det markerade urvalet.

```svelte
const includedFirstDate = $derived(includedEntries[0]?.date ?? null);
const includedLastDate = $derived(includedEntries.at(-1)?.date ?? null);
const includedSingleDay = $derived(includedFirstDate !== null && includedFirstDate === includedLastDate);
```

`includedEntries` är kronologisk, precis som serverns urval, så första och sista
posten räcker — samma beräkning som `omitPeriodSummaryEntries` gör på servern.
Faller allt markerat på samma dag visas ett datum i stället för "från X till X".

Urvalsstegets rad "Hela dagboken, från X till Y" är medvetet kvar på
`preview`-datumen: den beskriver dagboken, inte urvalet.

**Verifierat i Chromium**, i alla sex fallen. Testet avmarkerar den första och
den sista anteckningen och kontrollerar hela kedjan:

| Kontroll | Före bortval | Efter bortval av båda yttersta |
|---|---|---|
| Antal i texten | 40 anteckningar | **38 anteckningar** |
| Datum i texten | 4 juli 2025 – 1 januari 2027 | **18 juli 2025 – 18 december 2026** |
| Poster i den visade listan | 40 | **38**, utan de bortvalda datumen |
| `omit` i POST-bodyn | – | **`["post-1","post-40"]`**, exakt två id:n |
| `confirmed` i bodyn | – | `true` |
| `snapshotId` i bodyn | – | oförändrat med |

### Serverns textbegränsningar — kontrollerat, ingen avvikelse

Efterfrågad kontroll. Serverns tak är 40 anteckningar, 6 000 ord totalt och
högst 400 ord per anteckning, och ordtaket per anteckning räknas som
`min(400, 6000 / antalet)` — vid 40 anteckningar 150 ord styck
(`src/lib/server/progress-period-summary.ts:153–160`).

**Det avgörande:** `trimEntryText` körs redan när förhandsvisningen byggs, så
den text kortet visar **är** den text som skickas, tecken för tecken.
`omitPeriodSummaryEntries` filtrerar bara och räknar inte om ordtaket, så
bortval gör inte de kvarvarande anteckningarna längre. Listan i godkännandet
och POST-bodyn kan därför inte glida isär.

En nyans som inte är ett fel men värd att veta: texten säger att anteckningarna
skickas "precis som du skrev dem". Det syftar på att inget anonymiseras, och
det är sant. Vid 40 anteckningar är varje text däremot klippt till 150 ord
innan den visas, och användaren ser alltså den klippta texten både i listan och
i det som skickas. Ingen ändring gjord; formuleringen är oförändrad.

### P2 — Återgång efter `403 ai-consent`

**Före:** `ConsentGate` låg i `{#if needsAiConsent}` och **Tillbaka till
urvalet** och **Avbryt** i `{:else}`, så de försvann. Godkännandet per tillfälle
låg dessutom kvar satt.

**Efter:**

- Knapparna **Tillbaka till urvalet** och **Avbryt** flyttade ut ur grenen och
  finns i båda lägena. Bara **Skriv texten** är villkorad, så ingen generering
  går att starta bakom grinden.
- En rad under grinden säger det rent ut: *"Du behöver inte ge samtycket. Du kan
  gå tillbaka till urvalet eller avbryta, och ingenting skickas."*
- `confirmed = false` sätts när 403:an kommer. Godkännandet gavs innan
  användaren visste att AI-samtycket saknades, så det får inte återanvändas;
  efter sparat samtycke måste det ges om.
- Fokus flyttas till rubriken, eftersom knappen användaren tryckte på byts mot
  grinden. Efter sparat samtycke flyttas fokus till kryssrutan.
- Meddelandet efter sparat samtycke ändrat från "Tryck på Skriv texten för att
  fortsätta" till "Godkänn urvalet nedan och tryck på Skriv texten", så det
  stämmer med att godkännandet nollställts.

**Verifierat i Chromium** med ett mockat `403 {reason:'ai-consent'}`: grinden
visas, båda vägarna ut finns, **Skriv texten** finns inte, godkännandet visas
inte, fokus ligger på rubriken, och efter 150 ms extra väntan har inget nytt
anrop skett. Både **Tillbaka till urvalet** och **Avbryt** lämnar grinden utan
att samtycket ges.

Samtyckeskraven och servervalideringen är oförändrade.

### P2 — Tillgänglighetstesterna

Webbläsartestet är ombyggt. Den viktigaste ändringen är att fixturen nu laddar
**appens riktiga `src/app.css`** och sätter klassen `dark` på `<html>`.

> Den gamla fixturen satte egna, **ljusa** färgtokens inline
> (`--surface: 0 0% 100%`) trots att MittPsyke bara har mörkt tema. Allt som
> mättes om utseende mättes därmed mot fel palett, och den globala `.sr-only`
> fick kopieras in för hand. Nu är tokens, fokusmarkeringen och `.sr-only`
> appens egna, och kontrast går att mäta på renderade pixlar.

Testet kör nu sex fall i stället för fyra:

| Fall | Varför |
|---|---|
| 320 × 760 | Smalaste stödda bredd, och WCAG:s omflöde vid **400 % zoom på 1280 px** |
| 390 × 760 | Vanlig mobil |
| 768 × 760 | Surfplatta |
| 1440 × 760 | Desktop |
| 320 × 480 | **Kort höjd**, under `@media (max-height: 520px)` |
| 390 × 760, rotstorlek 32 px | **200 % textförstoring** |

Tillagda kontroller:

- **Bredd och höjd** ≥ 44 px för varje tryckyta, mätt i tre steg (urval, utfälld
  månad, godkännande, samtyckesgrind). Tryckytan är det som går att klicka:
  etiketten för en kryssruta, knappen för en knapp. Urvalet omfattar
  `.period-summary-entry-toggle`, `.period-summary-link` ("Visa hela",
  "Markera alla"), `.period-summary-month-pick`, `.period-summary-month-toggle`,
  radens knapp, samtyckesetiketten och knapparna i godkännandet.
- **Tabbordningen** gås igenom element för element: varje fokuserbart element
  fokuseras, och radens rektangel kontrolleras mot elementets. Ordningen är
  dokumentets, vilket testet låser genom att inget `tabindex` är positivt; då är
  Shift+Tab samma lista baklänges.
- **Kontrast** räknas ur `getComputedStyle` på renderade färger.
- **Radens position** läses ur `getComputedStyle().position` och jämförs mot
  läget: `sticky` normalt, `static` under 520 px höjd.
- **Inget horisontellt överflöde** i alla sex fallen, med det innersta
  överflödande elementet utpekat vid fel.

**Riktiga tangenttryck** gick inte att skicka från Vitest: `--dump-dom` kan inte
injicera betrodda tangenthändelser utan att gå via devtoolsprotokollet. De
provades i stället för hand i webbläsarpanelen mot samma fixtur, med riktiga
tryck. Resultat:

| Tryck | Utfall |
|---|---|
| `Tab` ×4 i urvalet | "Avmarkera alla" → Juli 2025 kryssruta → Juli 2025 knapp → Augusti 2025 kryssruta |
| `Shift+Tab` | tillbaka till Juli 2025-knappen, samma ordning baklänges |
| `Tab`, `Mellanslag` i godkännandet | kryssar i godkännandet |
| `Tab`, `Retur` | startar genereringen |
| efter mockat 403 | fokus på rubriken, **med synlig fokusring** |
| `Escape` i grinden | tillbaka till urvalet, fokus på "Granska urval" |

Fokusringen mättes till `1,5 px solid rgb(125, 211, 252)` och **9,9:1** mot
kortets yta, och `:focus-visible` matchade vid varje tangenttryck.

### P3 — Kontrast

**Bedömningen:** gränsen bär information. Månadskortet har `background:
hsl(var(--surface))`, alltså **samma bakgrund som panelen bakom**. Konturen är
därför det enda som visar var ett månadskort slutar och nästa börjar, och
korten ser likadana ut. Utan den går det inte att se vilken kryssruta som hör
till vilken månad. Samma sak gäller den kompakta radens överkant: raden har
också `--surface` som bakgrund, och överkanten är det enda som skiljer den från
innehållet den ligger över. Det är information, inte dekoration, och faller
under WCAG 1.4.11.

Codex beräkning bekräftas: `--border` mot `--surface` ger **1,48:1**.

**Åtgärd, lokalt i komponenten:**

```css
.period-summary {
	--period-summary-structural-border: hsl(220 10% 44%);
}
```

Använd för månadskortets kontur och radens överkant. **Inget globalt
färgtoken är ändrat** — `--border` används oförändrat på alla andra ställen,
även de i det här kortet som bara avgränsar text inom samma yta.

**Uppmätt i Chromium på renderade pixlar**, samma värden i alla sex fallen:

| Par | Uppmätt | Krav |
|---|---|---|
| Månadskortets kontur mot ytan bakom | **3,13:1** | 3:1 |
| Radens överkant mot radens bakgrund | **3,13:1** | 3:1 |
| Månadens antal mot ytan | **6,44:1** | 4,5:1 |
| Radens antal mot ytan | **14,75:1** | 4,5:1 |
| Anteckningens text mot ytan | **14,75:1** | 4,5:1 |
| Samtyckestexten mot ytan | **14,75:1** | 4,5:1 |
| Fokusringen mot ytan | **9,9:1** | 3:1 |

Skärmläsarprov gick inte att göra härifrån. Se avsnitt 6.

---

## 2. Fyra fel som korrigeringsarbetet hittade

De strängare mätningarna fångade fel som varken Codex eller den förra omgången
såg. Tre av dem är riktiga produktfel.

1. **Tangentbordsfokus kunde hamna under den kompakta raden.**
   `scroll-margin-block-end: 5.5rem` låg bara på månadskorten och posterna, men
   webbläsaren rullar fram det **fokuserade** elementet och använder dess egen
   marginal. Kryssrutan i det sista månadskortet hamnade därför bakom raden.
   Rättat genom att lägga marginalen på `.period-summary-select :is(input,
   button, label)` också. Den förra omgångens test missade detta eftersom det
   bara provade månadsknappen, inte kryssrutan.

2. **Samtyckesetiketten var 24 px hög på breda skärmar.** Texten ryms på en rad
   vid 1440 px, och utan minsta höjd blev tryckytan 1408 × 24 px. Rättat med
   `min-height: 44px` och `padding-block`. Det här syntes först när testet
   började mäta **båda** dimensionerna på **alla** kontroller, precis som Codex
   bad om.

3. **Sidan flödade över horisontellt vid 200 % text.** Månadsraden hade
   `white-space: nowrap` på månadsnamnet och ingen radbrytning i huvudet, så
   raden satte hela kortets minsta bredd: vid 390 px och 32 px rotstorlek
   slutade innehållet vid 519 px i en 375 px bred vy. Rättat med `flex-wrap:
   wrap` på `.period-summary-month-head`, `min-width: 0` på
   `.period-summary-month-pick` och borttagen `nowrap` på månadsnamnet.

4. **Testfixturen använde ljust tema** (se ovan). Inte ett produktfel, men det
   gjorde allt som mättes om utseende missvisande. Rättat genom att ladda
   `src/app.css`.

---

## 3. Exakta filer och diff

| Fil | Ändring i denna omgång | Sammanlagt mot HEAD |
|---|---|---|
| `src/lib/components/progress/PeriodSummaryCard.svelte` | P1, P2, kontrast, tre fel ovan | +474 / −45 |
| `tests/runtime/period-summary-selection.browser.test.ts` | ombyggd: riktig CSS, sex fall, nya mätningar | ny, 497 rader |
| `src/routes/framsteg/period-summary-selection-presentation.test.ts` | +6 tester som låser det nya | ny, 22 tester |
| `src/routes/framsteg/period-summary-card.test.ts` | oförändrad i denna omgång | +10 / −2 |
| `tests/runtime/progress-health-withdrawal.browser.test.ts` | oförändrad i denna omgång | +2 / −0 |
| `docs/qa/2027-01-01/aterblick-ai-urval-korrigering.md` | den här rapporten | ny |

Ingen endpoint, ingen AI-logik, ingen fil under `src/lib/server/`, ingen
databasfil, inget globalt färgtoken, ingen testkonfiguration och ingen GA4-fil
är rörd. Inga testgränser är sänkta för att få gröna tester; de två
avgränsningar som finns i det nya 200 %-fallet beskrivs i avsnitt 6.

Hela diffen:

```
git -C E:/mittpsyke-worktrees/aterblick-urval diff
```

---

## 4. Faktiska testresultat

Kört med den verifierade Windows-uppsättningen:

```
CHROME_BIN="C:/Program Files/Google/Chrome/Application/chrome.exe"
TEMP="E:\mittpsyke-tmp-tests"  TMP="E:\mittpsyke-tmp-tests"
```

| Körning | Resultat |
|---|---|
| `npm run check` | **Godkänd:** 0 fel, 0 varningar |
| `npm run build` | **Godkänd:** `prebuild` gav 250 filer, **3 027 tester godkända**, 2 filer och 18 tester överhoppade. Vite byggde klient och server, adapter-node avslutade utan fel |
| `npm run test:browser` | **Godkänd:** 16 filer, **106/106 tester**, 175,8 s |
| `period-summary-selection.browser.test.ts` | **Godkänd i alla sex fallen**: 320×760, 390×760, 768×760, 1440×760, 320×480 kort, 390×760 vid 200 % text |
| `period-summary-selection-presentation.test.ts` | **22 tester godkända** (16 förut) |
| `period-summary-card.test.ts` | 8 tester godkända |
| Riktiga tangenttryck i webbläsarpanelen | Genomförda, se tabellen i avsnitt 1 |

`my-reflections.browser.test.ts` **passerade** i den fulla körningen den här
gången. Codex anmärkning är noterad: en enskild lyckad körning motbevisar inte
det tidigare felet, och ingen felutskrift finns sparad från det. Skulle det
falla igen sparas hela utskriften innan orsaken klassas.

Radens uppmätta läge, ur testets egen rapport:

| Fall | Radens läge |
|---|---|
| 320, 390, 768, 1440 × 760 | `696–760 av 760` — fastnålad i underkant, 64 px hög |
| 320 × 480 kort | `1630–1694 av 480` — statisk i flödet, som avsett |
| 390 × 760 vid 200 % text | `1061–1252 av 760` — **fastnar inte**, se avsnitt 6 |

Syntetiska dagboksuppgifter och mockade svar genomgående. Ingen riktig dagbok,
ingen riktig Supabase, inget riktigt AI-anrop. Det enda POST-anropet i testet
är det mockade 403-svaret; allt annat faller testet.

---

## 5. Skärmbilder

I `E:/mittpsyke-main/docs/planning/aterblick-period-summary-urval/`, tagna på
den byggda komponenten med appens riktiga CSS och mörka tema:

| Fil | Visar |
|---|---|
| `v2-390.png` | Urvalet vid 390 px, med den kompakta raden |
| `v2-390-granska.png` | Godkännandet vid 390 px, med datumen ur urvalet |
| `v2-390-grind.png` | `403 ai-consent`: grinden, med vägarna ut under |
| `v2-1440.png` | Urvalet vid 1440 px |

De äldre `impl-*.png` är från före korrigeringarna och har ljusa tokens.

---

## 6. Kvarvarande begränsningar

**Ingen WCAG-överensstämmelse påstås.** Det som står i avsnitt 1 är uppmätta
värden på enskilda par i en syntetisk fixtur, inte en fullständig granskning.

| Ej verifierat | Varför |
|---|---|
| **Raden vid 200 % text** | Raden fastnar inte i fixturen vid 32 px rotstorlek, utan ligger kvar på sin plats i flödet (`1061–1252 av 760`). Orsaken är inte fastställd: ärvd `overflow`, `transform` och `contain` kontrollerades på hela kedjan upp till `<html>` och är alla rena, och raden fastnar korrekt vid 16 px med längre innehåll. Kan vara en egenhet i fixturen. **Den här mätningen hoppas över i testet och påstås inte vara verifierad.** Övriga kontroller i 200 %-fallet körs: inget överflöde, 44 px, kontrast, hela flödet. Behöver provas i den körande appen |
| **Skärmläsare** | Kan inte köras härifrån. NVDA och VoiceOver behövs, särskilt för månadens mellanläge och antalet i raden |
| **Den körande appen med riktig dagbok** | Den rena worktreen saknar `.env`; inga nycklar kopierades dit. Allt ovan är mätt i en fixtur som monterar den riktiga komponenten med appens riktiga CSS, men det är inte hela `/framsteg` med sidhuvud, navigation och riktig akuthjälp |
| **Äkta 400 % sidzoom** | 320 px bredd provas, vilket är WCAG:s omflödeskrav vid 400 % på 1280 px. Webbläsarens egen zoom är inte satt |
| **Äkta textförstoring i webbläsaren** | Provas genom att sätta rotstorleken till 32 px, inte via webbläsarens inställning |
| **409, 429 och dygnsgräns i klienten** | Bara kodgranskade. 403 `ai-consent` och 403 `health-consent` är nu körda |
| **41 anteckningar mot riktig server** | Taket 40 är serverns och oförändrat; kortet visar bara det servern ger |
| **Riktiga tangenttryck i automatiserat test** | Gjordes för hand i webbläsarpanelen. Att få in dem i Vitest kräver devtoolsprotokollet, vilket ligger utanför uppdraget |

Två avgränsningar i det nya 200 %-fallet, båda medvetna och inte sänkta
gränser i befintliga kontroller:

1. Radens höjdtak är 96 px i de fyra vanliga fallen och 160 px vid 200 % text,
   där antalet och knappen tar var sin rad. Uppmätt höjd vid 16 px: 64 px.
2. "Godkännandet nås inom två skärmar" räknas i skärmhöjder och blir fyra vid
   200 % text, eftersom avståndet växer med textstorleken. Det bärande kravet,
   att godkännandet ligger **före listans slut**, gäller oförändrat i alla sex
   fallen.

---

## 7. Git-status

### Arbetsworktreen

```
branch  claude/aterblick-urval-main
HEAD    98f369c7acbf5111ddbd96e3342d346e16150ccc
```

```
 M src/lib/components/progress/PeriodSummaryCard.svelte
 M src/routes/framsteg/period-summary-card.test.ts
 M tests/runtime/progress-health-withdrawal.browser.test.ts
?? docs/qa/
?? src/routes/framsteg/period-summary-selection-presentation.test.ts
?? tests/runtime/period-summary-selection.browser.test.ts
```

Inget stagat. Inget committat. Ingen push, PR, rebase, merge eller deploy.

### Den gamla worktreen — orörd

```
sökväg  E:/mittpsyke-main
branch  claude/project-thread-2rxzaq
HEAD    51ba476344e2179af30f38915f5d66c02d669411
filer   45 ändrade eller otrackade, varav 37 under src/
```

Oförändrat mot läget före den här omgången. Inget `checkout`, `restore`,
`reset`, `clean`, `stash`, branchbyte eller `worktree remove` har körts där.
Det enda som skrivits i den är skärmbilderna under
`docs/planning/aterblick-period-summary-urval/`.

---

## 8. Inväntar

Ny oberoende granskning från Codex. Ingen commit utan uttryckligt godkännande.
