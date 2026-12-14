# Instabila chattester i GitHub CI – grundorsaksanalys

Datum: 2026-12-14. Utgångsläge: `main` @ 2083b38 (efter PR #227).
Typ: read-only-utredning. Ingen produktkod eller testkod är ändrad i repot.

## Sammanfattning

- **Ingen produktregression och inget integritetsproblem hittat.** Ingen enda
  läckage-assertion (`not.toContain(<annan användares data>)`) har fallerat, varken
  i CI eller i lokala körningar. Alla fel är av typen "eget innehåll saknas",
  "klick når inte fram" eller "timeout". Inget blockerande för produktleveranser.
- **Verifierad grundorsak (testmiljö):** `chat-session-privacy.browser.test.ts` kör
  en Vite-utvecklingsserver med HMR påslaget och med repots delade `.svelte-kit/`
  och standard-cache. När en annan webbläsartest-fil i samma körning startar sin egen
  SvelteKit-server (framför allt `metadata-ownership`, men även `diary-draft-protection`)
  kör den `svelte-kit sync`, som skriver om `.svelte-kit/generated/**`. Chattestets
  server ser ändringarna och skickar **`page reload`** till webbläsaren mitt i ett test.
  Sidan laddas om, textfält töms, knappar blir inaktiva och körningskontexten försvinner.
- **Sekundär orsak:** kallstart. Första testet gör första sidladdningen mot en kall
  Vite-server (kompilering + beroendeoptimering) samtidigt som två andra servrar startar.
  Det tar ofta 30–36 s, och `page.goto` har 30 s gräns.
- Samma mekanism drabbade dagbokstestet fram till d521e45 (2026-12-12), som isolerade
  dess cache och stängde av HMR. Dagbokstestet har inte fallerat sedan dess. Chattestet
  fick aldrig samma isolering.

## Fallerande tester per CI-försök

Alla fel ligger i steget "Chromium security test (DOMPurify)" (`npm run test:browser`).

| Körning | PR/commit | Försök | Fallerande test (rad) | Fel |
|---|---|---|---|---|
| 48748763205 | main 7366b3a | 1 ✗ | chat: vanlig utloggning (337) | `page.goto` timeout 30 s (kallstart) |
| 48965877070 | main 4b41800 | 1 ✗, 2 ✓ | diary: gäst skriver direkt (509) | null.click (före d521e45) |
| 48991051373 | aterblick-teman | 1 ✗, 2 ✓ | diary (517) | två gästinlägg hittas inte |
| 48991707375 | main 2ed9982 | 1 ✗, 2 ✗ | diary (517) | samma |
| 48994034357 | stabilt-dagbokstest | 1 ✗ | diary 390 px (547) | waitForURL timeout |
| 49014098765 | aterblick-2 6a21ba3 | 1 ✗, 2 ✗ | chat: bakåtknappen (448) + diary; sedan diary | waitForURL `/login` timeout; dagbokstext tom |
| **49119949238** | **PR #219** 5b60cf5 | 1 ✗ | chat: bakåtknappen (448) | klick på "Logga ut" hänger |
| | | 2 ✗ | chat: kontobyte medan historiken laddas (492) | Execution context was destroyed (navigering) |
| | | 3 ✗ | chat: återinloggning samma konto (473) | Execution context was destroyed |
| | | 4 ✗ | chat: kontoradering (435) | sidan navigerades om under klicket, knappen blev inaktiv |
| | | 5 ✓ | | |
| 49129550344 | main c1bd0fa (#219) | 1 ✗ (ej omkörd) | chat: återinloggning (473) | egen historik saknas efter 400 ms |
| **49204259333** | **main 0414464 (#221)** | 1 ✗ | chat: återinloggning (473) | egen historik saknas |
| | | 2 ✗ | chat: kontoradering (435) | "navigated to /dashboard/installningar" mitt i klicket, knappen inaktiv |
| | | 3 ✓ | | |
| **49280075287** | **main d07fa4b (#222)** | 1 ✗ | chat: bakåtknappen (446) | "Skicka" blev inaktiv (textfältet tömt) |
| | | 2 ✗ | chat: återinloggning (473) | egen historik saknas |
| | | 3 ✓ | | |
| 49291573619 / 49291582334 | codex/f6-* | 1 ✗ | chat: kontoradering (435) | som ovan |
| 49300531399 | PR #226 e8f80df | 1 ✗ | article-mobile-layout | **äkta fel i grenen** (`$app/environment` kunde inte lösas), rättat i nästa commit, inte instabilt |
| 49302775524 | PR #226 baa3880 | 1 ✗, 2 ✓ | chat: bakåtknappen (448) | klick på "Logga ut" hänger |
| 49304280695 | main 7bf4ecc (#226) | 1 ✗ (ej omkörd) | chat: kontoradering (435) | som ovan |
| 49331389354 | main 2083b38 (#227) | 1 ✗, 2 ✓ | chat: vanlig utloggning (337) | `page.goto` timeout (kallstart) |

Frekvens sedan dagbokstestet isolerades (2026-12-12 19:14): 22 körningar, 32 försök,
14 försök röda på chattestet (44 %). Två main-commits (c1bd0fa, 7bf4ecc) står kvar som röda.

## Bevis

1. **Playwrights egna anropsloggar i CI** visar navigeringar som testet aldrig begärde,
   t.ex. under klick på "Radera mitt konto": `waiting for ".../dashboard/installningar"
   navigation to finish... navigated to ... element was detached from the DOM ...
   <button disabled>`. Efter omladdningen är bekräftelsefältet tomt, så knappen är
   inaktiv i 30 s. Samma mönster för "Skicka" (textfältet tomt) och
   "Execution context was destroyed, most likely because of a navigation".
2. **Tidslinjer i CI:** i 49204259333/2, 49280075287/1 och 49119949238/4 tar det
   fallerande chattestet slut 4–6 s innan `metadata-ownership` blir klart. Den filen
   startar sist (när en arbetare blir ledig) och dess server kör `svelte-kit sync`
   inom chattestets 30-sekundersfönster.
3. **Lokal reproduktion med loggning** (Vite `logLevel: 'info'`): i röda körningar loggar
   chattestets server `[vite] (client) page reload .svelte-kit/generated/client/app.js`
   (och nodes/*.js, root.js) mitt i körningen. Gröna körningar har noll sådana rader.
4. **Kontrollerat försök** (bara chattestfilen, en sidoprocess kör `svelte-kit sync`
   var 7:e sekund, d.v.s. exakt det en annan testserver gör vid start):

   | Variant | Resultat | `page reload` i loggen |
   |---|---|---|
   | Oförändrat test | 3 av 3 röda (samma felbilder som i CI) | 91–125 |
   | Isolerat: egen `cacheDir` + `hmr: false` | 3 av 3 gröna | 0 |
   | Oförändrat test, utan störning | 3 av 3 gröna (26/26) | 0 |

5. Hela `test:browser` lokalt (4 kärnor), oförändrat: 1 av 9 rena körningar röd
   (chattestet). Isolerad variant: 3 av 3 rena körningar gröna. Lokalt är frekvensen
   lägre än i CI eftersom det beror på när den sista testservern startar. Fem lokala
   körningar kasserades för att två sviter råkade köra samtidigt i samma mapp.

## Bedömning av de undersökta områdena

| Område | Fynd |
|---|---|
| Race conditions | Ja, i testmiljön: flera Vite/SvelteKit-servrar skriver samma `.svelte-kit/`. Lokalt sågs även `ENOENT .svelte-kit/types/.../proxy+layout.server.ts` när två sviter körde i samma mapp (inte sett i CI). |
| Asynkron laddning | Kallstart av dev-servern i första testet (30–36 s). Saknad förvärmning. `/integritet` saknas i `optimizeDeps.entries`. |
| Sessionstillstånd / autentisering / återinloggning | Produktlogiken (`handleAuthUser`, `clearPrivateChatState`) beter sig rätt i alla gröna körningar. Felen vid återinloggning beror på att sidan laddades om och den fasta väntan på 400 ms inte räckte för att läsa historiken igen. |
| Chatthistorik / isolering mellan användare | Alla läckagekontroller gröna. Inga fel av typen "annan användares data syns". |
| Testdata | Syntetisk, per test (egen webbläsarkontext). Inget delat tillstånd mellan testerna. |
| Parallell testkörning | Utlösande faktor. Vitest kör filerna parallellt, och tre filer startar SvelteKit-servrar mot repots rot. |
| Fasta väntetider | Rad 375 (800 ms), 455 (500), 472 (400), 491 (300), 495 (3500), 519 (300), 522 (4000). Rad 472 och 491/519 gör testet tidskänsligt. |
| Nätverksberoenden | Inga. Chrome blockerar allt utom 127.0.0.1, Supabase och AI är fejkade. |
| Windows/Linux | Inget fel kopplat till plattform i dessa körningar. CI kör bara Linux. På Windows krävs `CHROME_BIN`. CRLF-problemet från 2026-11-04 gäller enhetstester som läser källfiler, inte dessa. |

## Produkt- och integritetsrisk

- Ingen verifierad risk. Integritets-assertions har aldrig fallerat.
- **Testrisk åt andra hållet:** en oväntad omladdning tömmer vyn. Ett negativt test
  (`not.toContain(SECRET)`) kan då bli grönt av fel skäl. Det är ett starkt argument för
  att åtgärda instabiliteten och inte bara köra om.
- Sett i testmiljön (inte integritet): ett osänt utkast i chatten följer inte med när
  sidan laddas om.

## Rekommenderad korrigering (en PR, efter godkännande)

1. **Isolera chattestets Vite-server** på samma sätt som `progress-health-withdrawal`:
   `configFile: false`, egen `cacheDir` och egen SvelteKit-`outDir` i testets temp-mapp,
   samt `server.hmr: false`. Gör samma sak för `diary-draft-protection` och
   `metadata-ownership`, så att ingen testserver skriver repots `.svelte-kit/`.
2. **Förvärm servern i `beforeAll`** (inom den befintliga gränsen på 120 s): hämta
   `/chat/samtal`, `/login`, `/dashboard/installningar` och `/integritet` en gång och
   lägg `/integritet` i `optimizeDeps.entries`. Då hamnar kallstarten i uppsättningen
   och inte i första testets `page.goto`. Inga timeouts höjs.
3. **Vakt mot oväntad navigering:** lyssna på `framenavigated` och låt testet fallera
   med ett tydligt meddelande om huvudramen laddas om utan att testet begärt det.
   Gör att en omladdning aldrig kan ge ett falskt grönt integritetstest.
4. **Ersätt fasta väntetider med observerbara tillstånd** där det går: fejken räknar
   historikläsningar per användare (`window.__testHistoryReads`). Återinloggningstestet
   väntar på att auth-händelsen hanterats, och kontobyte-under-laddning byter konto
   först när A:s läsning bevisligen pågår. De negativa kontrollerna behåller en
   väntan, men först efter en observerbar händelse.

Inga assertions försvagas, inga omkörningar (retries) läggs till och inga timeouts höjs.

## Genomförd åtgärd (2026-12-14, testkod enbart)

Ingen produktkod, autentisering, integritetslogik eller AI-chatt är ändrad. Inga
retries, inga höjda timeouts och oförändrad parallellism.

**Isolering.** Ny hjälpfil `tests/runtime/support/isolated-kit-server.ts`
(`createIsolatedKitServer`) med samma upplägg som `progress-health-withdrawal`:
`configFile: false`, egen `cacheDir`, egen SvelteKit-`outDir` i testets temp-mapp,
`server.hmr: false` och `watch.ignored` för `**/.svelte-kit/**`. Den sista behövdes:
`tsconfig.json` ärver `.svelte-kit/tsconfig.json`, och när en annan process skrev om
den tömde Vite sina cacher (se körning R1 nedan). Används av `chat-session-privacy`,
`diary-draft-protection` och `metadata-ownership`. Under hela `test:browser` sker nu
inga skrivningar i repots `.svelte-kit` efter vitest-starten (sista skrivning 1,3–1,6 s
efter start i alla tio mätta körningar).

**Förvärmning.** `warmRoutes` hämtar `/chat/samtal`, `/login`,
`/dashboard/installningar`, `/integritet` och `/` från Node och följer alla moduler
som sidornas webbläsarkod importerar (146 moduler). Därefter laddas varje sida en gång
i webbläsaren (under 1 s per sida). Klart när alla nåbara moduler är hämtade, inom
`beforeAll`-gränsen på 120 s. `optimizeDeps.entries` har kompletterats med `/` och
`/integritet`.

**Navigeringsvakt.** Varje ny dokumentladdning i en flik registreras. Navigeringar
som testet gör eller väntar på (goto, goBack, reload, utloggning till `/login`,
kontoradering till `/`) sker inom `intended()`. Allt annat fäller testet i
`afterEach`, även om alla assertions gick igenom. Ett eget test bevisar att vakten
upptäcker en `location.reload()` som testet inte begärt.

**Positiva förutsättningar före negativa kontroller.** `expectIntactChatView`
kräver samma dokument, hydrerad sida, `/chat`-sökväg och synligt textfält innan
"syns inte" bedöms. Vid kontobyte krävs att det nya kontots historik har lästs och
visas. `watchForText` bevakar hela dokumentet med en MutationObserver, så att även en
kort blixt av fel kontos innehåll fäller testet.

**Observerbara tillstånd i fejken.** `__testAuthEvents` (auth-händelse har nått
lyssnarna), `__testHistoryReads` (historikläsning start/klar per användare),
`__testConversationReads` och `__testSessionChecks`. Ersätter de fasta väntetiderna
på rad 472 (400 ms före kontrollen), 491 och 519 (300 ms före kontobytet). Kontobytet
sker nu bevisligen medan A:s läsning pågår. Kvarvarande väntetider är negativa
observationsperioder som startar först efter en observerbar händelse.

### Körningar, redovisade var för sig

| Omgång | Vad | Resultat |
|---|---|---|
| F1 | chattestet ensamt, första versionen | rött i `beforeAll`: gästsidan `/integritet` sätter inte `testHydrated`. Förvärmningen väntar nu på `networkidle` |
| F2 | chattestet ensamt | 26/27, bakåt-cache-testet: vyn var dold eftersom kontrollen fortfarande läste B:s historik. Testet väntar nu på B:s läsning och synlig vy |
| F3 | bakåt-cache-testerna | 2/2 |
| F4 | hela `test:browser` | 83/83 |
| R1 | 5× chattestet med samtidig `svelte-kit sync` | **5/5 röda** i förvärmningen. Orsak: `.svelte-kit/tsconfig.json`. Åtgärd: `watch.ignored` |
| R2 | 5× chattestet med sync | 5/5 gröna (27/27) |
| R2 | 5× hela `test:browser` | **3/5 röda**, alla i chattestets förvärmning (`page.goto` över 30 s under full last), 2/5 gröna (83/83). Åtgärd: `warmRoutes` |
| R3 | 5× chattestet med sync | 5/5 gröna (27/27, 87–94 s) |
| R3 | 5× hela `test:browser` | 5/5 gröna (83/83, 104–105 s) |
| R4 | slutlig kod: 5× chattestet med sync | 5/5 gröna (27/27, 88–96 s) |
| R4 | slutlig kod: 5× hela `test:browser` (befintlig parallellism) | 5/5 gröna (83/83, 108–115 s). Inga oväntade omladdningar. Sista skrivning i `.svelte-kit` 1,3–1,7 s efter start |
| | `npm run check`, `npm run build` (inkl. `test:unit`) | 0 fel; 3417 tester gröna, bygget klart |

### Mutationstester i en isolerad kopia (produktkoden ändrad bara där)

| Mutation | Resultat |
|---|---|
| M1: kontobyte och utloggning anropar inte `clearPrivateChatState` | 6 tester röda |
| M2: chatten kontrollerar inte sessionen efter att historiken lästs | **grönt med första versionen** (A:s historik syntes cirka 0,3 s innan B:s läsning skrev över den, och kontrollen i efterhand missade det). Efter `watchForText`: rött, "A:s historik fanns i sidan någon gång efter kontobytet" |
| M3: `clearAccountChatHistory` tar inte bort något | 5 tester röda |
| M4: gamla uppsättningen (repots `.svelte-kit`, HMR på) och samtidig sync | 4 tester röda, alla med "oväntad omladdning". Ett av dem fångades bara av vakten och hade annars varit falskt grönt |

### Kvarstående risker

- Testerna använder fejkad Supabase och fejkad historik-API. De verifierar
  klientens beteende, inte RLS eller den riktiga servern.
- Negativa observationsperioder (800–1000 ms) finns kvar efter observerbara
  händelser. Ett fel som visar sig först senare än så upptäcks inte.
- `warmRoutes` följer bara de förvärmda sidornas noder. Besöker ett nytt test en
  ny sida bör den läggas till i `WARM_ROUTES` och `optimizeEntries`.

## Regressionstester

- Vakten i punkt 3 gäller för alla tester i filen.
- Engångsverifiering i PR:en: kör chattestfilen med samtidig `svelte-kit sync` (skriptet
  nedan) minst 5 gånger. Ska vara grönt. Kör hela `test:browser` 5 gånger.
- Valfritt: ett litet test som startar två testservrar och bekräftar att den ena inte
  laddar om den andras sida.

## Underlag

Projektfiler: `/mnt/project-files/ci-chattester/` (rapport, CI-fellogg­sammanställning,
lokala diagnospatchar och skriptet för det kontrollerade försöket). Patcharna är
diagnosverktyg, inte en färdig rättning.
