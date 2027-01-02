# Återblick AI-urval — slutleverans till PR #318

Datum: 2027-01-02
Worktree: `E:/mittpsyke-worktrees/aterblick-urval`
Gren: `claude/aterblick-urval-main`
Slutlig SHA: **`ff44085a2b3597eec1f58ac5c93ba49df9d0bdd0`**
PR: https://github.com/YouTubeRobski87/mittpsyke/pull/318
CI: https://github.com/YouTubeRobski87/mittpsyke/actions/runs/53272851451 — **success**

## 0. GO/NO-GO

**GO för merge.** CI är grön, P2:n är åtgärdad och besvarad, grenen är synkad med main utan force-push, och samtliga tidigare krav står kvar oförändrade. Kvarvarande begränsningar i §5 ändrar inte den bedömningen, men bör läsas innan knappen trycks.

Ingen merge, auto-merge eller deploy har gjorts.

## 1. P2 — hela förhandsvisningen går att läsa

Codex öppna granskningskommentar gällde att `entry.text.length > 120` avgjorde om knappen Visa hela renderades.

### Varför teckenantal inte fungerar

Rutan klipper vid två rader, och antalet tecken säger ingenting om när det händer.

- `Sov dåligt.\nJobbet var tungt.\nSaknar familjen.` är 45 tecken och tre rader, eftersom `.period-summary-entry-text` har `white-space: pre-wrap`. Sista raden försvann utan knapp.
- Vid 320 px bredd och 200 % text rymmer två rader ett tjugotal tecken. Nästan varje anteckning klipps.
- På en bred skärm vid normal text klipps bara de långa.

Varje gräns som hade fångat alla tre fallen ligger så lågt att den i praktiken är *alla anteckningar*. Därför är knappen nu alltid renderad, i stället för mätlogik per anteckning. Det är den enklaste robusta lösningen, och uppdraget bad uttryckligen om den framför mer mätning.

### Vad som ändrades

| Ändring | Varför |
|---|---|
| `{#if entry.text.length > 120}` borttaget | Teckenantal förutsäger inte klippning |
| `aria-controls` på knappen, `id` på textstycket | Hjälpmedel får veta vad knappen fäller ut; `aria-expanded` fanns redan |
| Skärmläsaretiketten säger "texten" i stället för "anteckningen" | Servern kortar långa anteckningar innan de visas, så det som fälls ut är utdraget som skickas |

Skärmbild: `bilder/anteckning-visa-hela.png`.

### Servergränserna är orörda

`trimEntryText` kortar varje anteckning till `min(400, floor(6000 / antal))` ord, och urvalet är högst 40 anteckningar. Inget av det är ändrat. Kortet redovisar sedan tidigare antalet som inte ryms, antalet som utesluts och antalet som hoppas över. Det som rättats är etiketten på knappen, som tidigare lovade "hela anteckningen" när den bara kunde visa utdraget.

### Expansionen rör inte urvalet

`toggleEntryText` ändrar bara `expandedEntries`. Kryssrutan är ett eget element, och `expandedEntries` nollställs när förhandsvisningen laddas om. Testet kontrollerar både att antalet valda är oförändrat efter utfällningen och att inget `POST` har gått iväg.

## 2. Regressionstester

Fixturen har fyra textformer i stället för en, och svepet går igenom dem i **samtliga 14 skärmfall**, 200 % text inräknat:

| Index | Text | Täcker |
|---|---|---|
| 0 | `Sov dåligt.\nJobbet var tungt.\nSaknar familjen.` | Kort text med egna radbrytningar |
| 1 | `Bra dag.` | Kort text som aldrig klipps |
| 2 | `Lugn kväll hemma med te och en bok i soffan.` | Kort text som bryts förbi två rader på smal skärm |
| 3–39 | Den långa syntetiska anteckningen | Lång text |

För varje synlig anteckning prövas: att knappen finns, att `aria-controls` pekar på textens `id`, att den är hopfälld från början, att den går att nå med tangentbord, att tryckytan är minst 44 × 44 px, att `scrollHeight <= clientHeight` när den är utfälld — alltså att ingenting är dolt — att ingen vågrät rullning uppstår medan den är utfälld, och att den går att fälla ihop igen. Efteråt prövas att urvalet är oförändrat och att inget AI-anrop har startat.

Svepet kräver dessutom att **minst en** text faktiskt är klippt i hopfällt läge, annars prövar det ingenting.

Uppmätt andel klippta texter i hopfällt läge — själva beviset för att ett teckenantal inte kunde fungera:

| Skärmfall | Klippta |
|---|---|
| 1440 × 760 | 1 av 5 |
| 390 × 760 och 320 × 760 | 3 av 5 |
| 320 × 480 | 3 av 5 |
| 390 × 760 vid 200 % text | **4 av 5** |

Ett källkodslås i `period-summary-selection-presentation.test.ts` håller fast att `entry.text.length > 120` inte kommer tillbaka.

### Samtliga tidigare krav står kvar

| Krav | Läge |
|---|---|
| 14 skärmfall | Oförändrade, alla gröna |
| Dynamisk fastnålning med 30 %-gränsen | Oförändrad, svepet räknar ut gränsen ur radens höjd |
| 96 px normalhöjd för den kompakta raden | Oförändrat |
| Minst 44 × 44 px tryckytor | Oförändrat, och prövas nu även på varje ny knapp |
| Godkännandets kvot mot listan, högst två tredjedelar | Oförändrad. Uppmätt 29,0–47,8 %; listan blev något längre av de nya knapparna |
| Negativa kontroller | Oförändrade |
| Uttrycklig typsnittsladdning före montering | Oförändrad |

## 3. Synk med main

`origin/main` hämtades och granskades före synken. Två commits, `542c637c` och `d2245edb`, som lägger till en enda fil: `docs/qa/2027-01-01/prioritering-och-status.md`, 29 rader dokumentation. Ingen kod, inga beroenden, inga migrationer.

Synkad med `git merge origin/main` — merge-commit `40262c65`, strategi `ort`, **inga konflikter**, ingen force-push, ingen rebase. Inget produktbeslut krävdes.

## 4. Verifiering

Chrome 159.0.8154.113, Node v24.22.1, npm 12.2.1.

| Kontroll | Avslutskod | Resultat |
|---|---|---|
| `npm run check` | **0** | 0 fel, 0 varningar |
| Riktat Chromiumtest | **0** | 1 passed, samtliga **16 interna fall** |
| Presentations- och korttester | **0** | **36 passed** |
| `npm run build` | **0** | 250 filer, **3 033 tester**, 18 hoppade, bygget klart |
| `npm run test:browser` (ordinarie, parallellt) | 1 | 15/16 filer. Faller: `my-reflections`, `page.goto: Timeout 60000ms` |
| **GitHub CI, körning 53272851451** | — | **success**, samtliga steg inklusive `npm run build` |

Urvalstestet passerade även inne i den parallella sviten.

## 5. Kvarvarande begränsningar

1. **Knappen visas även på anteckningar som inte är klippta.** På en bred skärm vid normal text gäller det fyra av fem. Det är priset för att slippa mätlogik per anteckning, och det är ett medvetet val enligt uppdragets instruktion om den enklaste robusta lösningen. Ingen text göms, men knappen är ibland överflödig.
2. **Servern signalerar inte per anteckning om texten kortades.** Klienten kan därför inte skilja "hela anteckningen" från "utdraget". Etiketten säger därför "texten", vilket är sant i båda fallen. Att lägga till en flagga vore en serverändring och ligger utanför uppdraget.
3. **De parallella testgaterna är instabila sedan tidigare**, både enhetsgaten i `prebuild` och webbläsargaten. `my-reflections` faller lokalt på `page.goto`-timeout, och `misspelled-url-redirects` på en 30-sekunderstimeout. Baslinjen faller på samma sätt. Registrerad som öppen teknisk skuld: [teknisk-skuld-parallell-testgate.md](teknisk-skuld-parallell-testgate.md). Ingår inte i den här PR:en.
4. **Linux är inte verifierat lokalt.** WSL går inte att starta och Docker saknas. Linux verifieras av CI, som är grön.
5. **Andra P2/P3-punkter från produktgranskningen** i `docs/qa/2027-01-01/prioritering-och-status.md` — navigation, Mina reflektioner, AI-information, fältetiketter — ingår inte i den här PR:en.

## 6. Leverans

QA-underlaget är indexerat i [docs/qa/README.md](../README.md), med slutrapporten först och den öppna tekniska skulden för sig.

Codex granskningskommentar är besvarad med verifierade resultat: https://github.com/YouTubeRobski87/mittpsyke/pull/318#discussion_r5121537741

Ingen ny funktionalitet, ingen ändring av AI-logik, endpoint, databas eller samtyckeslogik, ingen försvagning av testkrav, ingen Pages CMS-integration. GA4 är avstängt och orört. `E:/mittpsyke-main` och baslinjeworktreen är orörda.

## 7. Merge (2027-01-02)

| Steg | Resultat |
|---|---|
| Förkontroll: grenens HEAD | `9b9dcdf3`, samma lokalt som på fjärren |
| Förkontroll: obligatorisk CI | `check-and-build` pass, körning 53277252574 |
| Förkontroll: main oförändrad | `d2245edb`, noll nya commits sedan synken |
| Förkontroll: Codex-fyndet i koden | `entry.text.length > 120` borta, knappen ovillkorlig, `aria-controls` mot textens id |
| Merge-strategi | Merge-commit, som projektets tidigare PR:er |
| **Merge-commit på main** | **`44cea3036c5a0db28caa2e18d08bb72c1adb2870`** |
| PR-status | **MERGED** 2027-01-02 09:29 UTC |
| CI på main | Körning 53278540070, **success**, samtliga steg |

En schemalagd körning av arbetsflödet *Reindex search embeddings* föll på `d2245edb` strax före mergen. Den hör inte till den här leveransen och är inte utlöst av den.

## 8. Produktionsdeploy (2027-01-02)

Startad manuellt efter uttryckligt godkännande av exakt den mergade commiten.

| Steg | Resultat |
|---|---|
| Förkontroll: main | `44cea303`, oförändrad |
| Förkontroll: obligatorisk CI | Körning 53278540070, success |
| Förkontroll: rollback | `dep-dcpek02jnfac73d1368g` (`98f369c7`) låg live och blir föregående deploy |
| Tjänst | `mittpsyke`, `srv-d7vvhj3tqb8s73fndebg`, region Frankfurt, gren `main` |
| Automatisk driftsättning | `autoDeploy: no`, `autoDeployTrigger: off` — mergen utlöste ingen deploy |
| **Deploy-ID** | **`dep-dcscbbm8bjmc7388sip0`** |
| **SHA** | **`44cea3036c5a0db28caa2e18d08bb72c1adb2870`** |
| Byggkommando | `npm ci && npx vite build` — Render kör alltså inte `prebuild`, testerna kördes i CI |
| Start | 09:38:54 UTC, **live 09:42:18 UTC** (3 min 24 s) |

## 9. Verifiering i produktion

Utan inloggning, med syntetiska uppgifter, och utan att starta en enda AI-sammanställning.

### Tjänsten

| Kontroll | Resultat |
|---|---|
| `/healthz` | 200 |
| `/` | 200, `cache-control: private, no-store` |
| `www.mittpsyke.se` | 301 till `mittpsyke.se` |
| Säkerhetsrubriker | CSP, HSTS (`max-age=31536000; includeSubDomains; preload`), `x-frame-options: DENY`, `x-content-type-options: nosniff`, `referrer-policy: strict-origin-when-cross-origin` |
| Konsolfel | Inga |

### Att det är rätt kod som ligger ute

Leveransens kod hämtades ur de filer produktionen faktiskt serverar, `_app/immutable/nodes/54.SjDCWQM4.js` och `assets/54.DakHel14.css`:

| Vad | Produktionen |
|---|---|
| `entry.text.length > 120` | **0 träffar** — P2-korrigeringen ligger ute |
| Visa hela / Visa mindre | Finns |
| `period-summary-entry-text-`, `period-summary-entry-clamped` | Finns |
| `aria-controls`, `aria-expanded` | 7 respektive 8 träffar |
| Skärmläsartillägget "av texten från" | Finns |
| Tvåstegsflödet | "Granska urval", "Tillbaka till urvalet" |
| Samtyckestexterna | "godkänner att OpenAI behandlar…", "godkänt urvalet i nästa steg", "samtycker och vill se analysen" |
| `snapshotId`, `confirmed`, `omit` | Finns — servervalideringens fält är oförändrade |
| `gap:.5rem` på `.period-summary-sticky` | Finns — radens korrigering |
| `overflow-wrap:anywhere`, `line-clamp:2` | Finns |
| `@media (max-height: 520px)` | Finns — raden faller ur fastnålning |
| `scroll-margin-block-end`, `--period-summary-focus-gap` | Finns — fokus hamnar inte under raden |
| `min-height:44px` | Finns — tryckytorna |

### Mobil

`/framsteg` utan inloggning visar en publik exempelsida, uttryckligen märkt "Påhittat exempel … inte dina och kommer inte från någon riktig person". Ingen riktig användardata är rörd.

| Läge | Resultat |
|---|---|
| 375 px, normal text | Ingen horisontell rullning, inga element utanför vyn |
| 320 px, normal text | Ingen horisontell rullning |
| 320 px, 200 % text | **Horisontell rullning: 420 px mot vyns 321** |

## 10. Fynd i produktionsverifieringen

**Överflöde vid 320 px och 200 % textförstoring på den publika Återblick-sidan.** Dokumentet blir 420 px brett mot vyns 321. Två källor, båda utanför den här leveransen:

1. Sidhuvudet: `mobile-menu-anchor` och knappraden når 420 px. Logotypen och Akut hjälp lägger sig över varandra.
2. Den utloggade hjälten: `auth-hero`, `companion-avatar` och `companion-portrait-photo` når 398 px.

Ingen av dem är `.period-summary`. Urvalskortet finns inte ens på den här sidan — det kräver konto.

Fyndet är registrerat som **[ärende #320](https://github.com/YouTubeRobski87/mittpsyke/issues/320)**, med reproduktionssteg, uppmätta bredder, berörda komponenter och skärmbilder. Där skiljs också WCAG 1.4.4 (textförstoring, underkänt och uppmätt) från WCAG 1.4.10 (omflöde, inte avgjort — kräver mätning med riktig sidzoom).

Vidare mätning efter den här rapporten visade att felet slår även vid **1280 px** och 200 % text, där dokumentet blir 1939 px mot vyns 1265 och endast 37 px av Akut hjälp-knappen är synlig före horisontell rullning. Det är alltså inte ett mobilproblem utan ett som följer textstorleken.

Felet är verifierat som befintligt mot föregående driftsatta version `98f369c7`, både genom att varje berörd fil är byte för byte identisk och genom att samma mätning på den versionen ger identiska värden. Detaljerna ligger i #320.

**Ärendet är klassat P1** enligt sina egna beslutskriterier: den synliga tryckytan för Akut hjälp är 37 px vid 1280 px och 200 % text, och ett tryck på knappens vänsterkant navigerar till startsidan vid 320 och 390 px. Det är nästa prioriterade utvecklingsuppdrag, avgränsat till tillgänglighet, textförstoring, omflöde, navigation och Akut hjälp.

**Ingen rollback.** Föregående version har identiska fel, så en återgång skulle bara ta bort den här leveransens tillgänglighetsförbättringar. Produktionen behåller `44cea303`. Åtgärden hör till #320, inte hit.

## 11. Kvarvarande begränsningar

1. **Det inloggade urvalsflödet är inte utövat i produktion.** Det kräver ett konto, och verifieringen fick inte använda riktiga uppgifter. Det som är verifierat är att produktionen serverar exakt den kod och den CSS som CI prövade i 16 fall, sträng för sträng. Samma begränsning noterades för Startsidan 2.0.
2. **Linux är verifierat av CI, inte lokalt.**
3. **De parallella testgaterna är fortfarande instabila**, se [teknisk-skuld-parallell-testgate.md](teknisk-skuld-parallell-testgate.md).
4. **Överflödet vid 320 px och 200 % text** enligt avsnitt 10.
5. Knappen Visa hela visas även på anteckningar som inte är klippta, och servern signalerar inte per anteckning om texten kortades.

## 12. Orört

Databasen, Pages CMS, den gamla arbetsworktreen, baslinjen och arbetsflödet *Reindex search embeddings* är inte rörda. GA4 är inte ändrat: mät-ID:t `G-8XG01VCB5N` låg i den levererade HTML:en före deployen och ligger där efter, och leveransen innehåller ingen ändring av `src/lib/analytics.ts`.

Rollback: `dep-dcpek02jnfac73d1368g` (`98f369c7`) är föregående deploy och kan återaktiveras från Renders kontrollpanel.

## 13. BOB:s oberoende produktgranskning

Levererad 2027-01-02, efter driftsättningen av `44cea303`.

| Utfall | Antal |
|---|---|
| Helt godkända testfall | **0** |
| Helt underkända testfall | **0** |
| **Blockerade testfall** | **14** (AB01–AB14) |

Flera delprov på desktop är godkända. Inget testfall är alltså underkänt — de kunde inte genomföras i sin helhet.

### Vad det betyder, och inte betyder

Noll godkända testfall är inte samma sak som noll fungerande funktioner. Samtliga fjorton fall är **blockerade**, vilket betyder att granskningen inte kunde nå det den skulle pröva. Urvalsflödet i Återblick kräver ett konto med sparade anteckningar, och det fanns ingen miljö där det gick att nå med syntetiska uppgifter. Utan sådan miljö kan inget av AB01–AB14 avslutas, oavsett om koden fungerar eller inte.

Det omvända gäller också: granskningen ger inget stöd för att flödet fungerar i produktion. Det som är verifierat står i avsnitt 9 — att produktionen serverar exakt den kod och den CSS som CI prövade i sexton fall — och det är ett annat och svagare påstående än ett genomfört produkttest.

### Påverkan på besluten

| Beslut | Status efter granskningen |
|---|---|
| Behåll nuvarande produktionsversion | Oförändrat. `44cea303` ligger kvar |
| Rollback | Nej. Föregående version `98f369c7` har identiska tillgänglighetsfel, så en återgång hjälper ingen |
| #320 som P1 | Oförändrat. Klassningen vilar på egna mätningar som är reproducerade på två versioner, inte på BOB:s körning. En begränsad webbläsarmiljö ändrar inte vad som är uppmätt |

### Vad som krävs för att AB01–AB14 ska gå att genomföra

En isolerad QA-miljö med syntetiska dagboksanteckningar, relevanta samtyckestillstånd och mockade AI-anrop. Samma behov finns för de inloggade delarna av testmatrisen i [genomförandeplanen för #320](../../planning/issue-320-tillganglighet.md), så det bör lösas en gång för båda. Förslaget tas fram separat.

### Begränsning i den här dokumentationen

Här står de utfall som rapporterats: antalen ovan och att flera desktopdelprov är godkända. **Den fullständiga rapporten ligger inte i repot**, så enskilda testfall, deras blockeringsorsaker och BOB:s reproducerade P2- och P3-fynd är inte införda här. De fynden ska registreras som egna ärenden utan dubbletter mot befintliga, vilket kräver rapporten. Det är en öppen punkt, inte en avslutad.
