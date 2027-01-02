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

## 8. Ingen produktionsdeploy

Render-tjänsten `mittpsyke` kör fortfarande `98f369c7` från 2026-12-28, deploy `dep-dcpek02jnfac73d1368g`, status `live`. **Ingen deploy finns för `44cea303` eller något senare.** Driftsättning startas manuellt i det här projektet och kräver separat godkännande.

Databasen, GA4, Pages CMS och den gamla arbetsworktreen är orörda.
