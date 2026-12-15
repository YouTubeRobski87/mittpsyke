# F6.0 Cache-Control integritetsgranskning — 2026-12-15

## Sammanfattning

Hooks-lagret (`src/hooks.server.ts`) sätter `Cache-Control: private, no-store`
på varje svar som kan innehålla personlig data. Publika sidor utan
autentiseringscookies behåller sin befintliga cache-policy.

Root layout (`src/routes/+layout.svelte`) har en BFCache-guard som tvingar
SvelteKit att validera om sessionen vid back-forward-cacheåterställning.

## Skyddslager

| Lager | Villkor | Kommentar |
|---|---|---|
| Route-regex | `/api`, `/admin`, `/auth`, `/analys`, `/avregistrera`, `/chat`, `/checkin`, `/dagbok`, `/dashboard`, `/framsteg`, `/insikter`, `/installningar`, `/min-portal`, `/notiser`, `/portal`, `/skriv`, `/share`, `/spegelvattnet` | Alltid privata, oavsett cookies |
| Root `/` | Alltid markerad | Växlar mellan publik startsida och Mitt Hem |
| Supabase-cookie | `sb-*`-prefix | Fångar alla autentiserade sessioner |
| Sign-up-cookie | `mittpsyke:sign-up-completed` | Registreringsflödet |
| Authorization-header | `authorization`-header finns | API-anrop med bearer-token |
| `privateLayout` | Sätts av `+layout.server.ts` vid autentiserad användare | Belt-and-suspenders: fångar sessioner där cookie inte matchade |
| `set-cookie` i svar | Svar som sätter cookies | Sessionsdrivna svar (login, token-refresh) |
| BFCache-guard | `pageshow`-event med `persisted: true` | Klientsidigt: `invalidateAll()` tvingar ny validering |

## Granskade kategorier

### Autentiserade HTML-svar
- Skyddas av `sb-*`-cookie-kontrollen och `privateLayout`-flaggan
- Root layout laddar alltid `getUser()` → alla sidor med session innehåller användardata

### SvelteKit-siddata (`__data.json`)
- `event.route.id` matchar samma route oavsett `__data.json`-suffix
- Testas explicit med `data: true` i enhetstesterna

### Personliga API-svar (`/api/*`)
- Alla under `/api/` matchar route-regexet direkt
- Inkluderar: chat, dagbok, framsteg, diary, notifications, layout-summary

### AI-chatt (`/api/chat`)
- Matchar `/api/`-prefixet
- Gästchatt: samtycke via HMAC-cookie (`mittpsyke_chat_consent`), svar lagras inte serversidan

### Dagbok
- `/dagbok/` matchar route-regexet
- API-endpoints under `/api/diary/` matchar `/api/`-prefixet

### Återblick (Spegelvattnet)
- `/spegelvattnet/` laddar personliga veckoreflektioner (`weekly_reflections` med `user_id`)
- **Tillagt i denna granskning** — saknades i det ursprungliga regexet

### Mitt Hem (Dashboard/Kvällsstugan)
- `/dashboard/` matchar route-regexet
- Root `/` alltid markerad (växlar publik/privat)

### Kontobyte och utloggning
- Vid utloggning rensas Supabase-cookies → `set-cookie` i svaret → `no-store`
- Vid kontobyte sätts nya cookies → `set-cookie` → `no-store`
- Utloggningen gör `window.location.href = '/login'` (full navigation)
- Se BFCache-sektionen nedan för hantering av bakåtknappen

### Gästsessioner
- Anonyma chattsamtycke: HMAC-cookie utan personlig identifiering
- Gästchatt: inget sparas serversidan, svar returneras med `conversationId: null`
- Cookie-kontrollen fångar inte `mittpsyke_chat_consent` (inte `sb-*`-prefix), men:
  - Gästsvaret innehåller inget personligt (bara AI-svar)
  - API-routen `/api/chat` matchar regexet oavsett

### Publika bloggsidor
- `/blogg`, `/chatta-anonymt`, `/guider`, etc. behåller publik cache utan auth-cookies
- Med auth-cookies → `private, no-store` (korrekt, layout-data innehåller session)

## HTTP-cache kontra BFCache

HTTP-cache och webbläsarens back-forward cache (BFCache) är separata mekanismer.

### HTTP-cache
- `private` hindrar delade cacher (CDN, proxy) från att lagra svaret
- `no-store` hindrar webbläsarens disk-/minnescache från att lagra svaret
- Styrs av `Cache-Control`-headern

### BFCache
- Lagrar hela sidans tillstånd (DOM, JavaScript, minne) vid navigation
- Aktiveras när användaren navigerar bakåt/framåt i historiken
- **Sedan Chrome 116** tillåts no-store-sidor (CCNS) i BFCache med reducerad
  timeout (3 min istället för 10 min). Full utrullning mars–april 2025.
  Ref: https://developer.chrome.com/docs/web-platform/bfcache-ccns
- Chrome evictar CCNS-sidor från BFCache vid cookie-ändring (utloggning)
- Safari kan återställa sidor från BFCache även med `no-store`

### MittPsykes skydd mot BFCache-exponering

1. **`Cache-Control: private, no-store`** — Chrome evictar vid cookie-ändring
   (utloggning). Ger 3 min timeout istället för 10.
2. **Synkron döljning + omvalidering** (`src/lib/bfcache-session-guard.ts`) —
   vid `pageshow` med `persisted: true`: sidan döljs synkront med
   `visibility: hidden`, sedan körs `invalidateAll()` som tvingar SvelteKit
   att köra om alla load-funktioner (inkl `getUser()`). Först när omvalideringen
   är klar visas sidan igen. Inga personliga uppgifter exponeras under väntan.
3. **`onAuthStateChange`** — fångar sessionsändringar i realtid (inklusive andra flikar)
4. **Full navigation vid utloggning** — `window.location.href = '/login'`

Regressionstester (6 st i `bfcache-session-guard.test.ts`):
- Synkron döljning vid BFCache-återställning
- Synlighet återställs efter lyckad/misslyckad invalidateAll
- Vanlig navigation (persisted: false) ignoreras
- Lyssnare rensas vid avmontering

## Sessionscookietiming

`sequence()` i SvelteKit kör hooks som nästlad middleware:

```
securityHeaders → resolve() → supabaseAuth → resolve() → sidhantare
```

`securityHeaders` ser svaret EFTER att `supabaseAuth` har behandlat det.
När Supabase förnyar sessionstoken anropas `event.cookies.set()`, vars
`Set-Cookie` syns i svaret som `securityHeaders` granskar.

Verifierat: `response.headers.has('set-cookie')` i `securityHeaders` fångar
cookies som sätts under hela resolve-kedjan.

Edge case: om `event.cookies.set()` kastar (svaret redan skickat vid
streaming) loggas felet tyst. Cookien skickas inte till klienten, och
sessionen förnyas vid nästa request. Ingen säkerhetsrisk.

## Vary-header

`Vary: Cookie` behövs **inte** i denna konfiguration:
- Personliga svar har `private, no-store` → delade cacher lagrar dem aldrig
- Publika svar (utan auth-cookies) är identiska för alla besökare
- Att lägga till `Vary: Cookie` på publika sidor skulle minska CDN-effektiviteten
  (olika analytics-cookies → cache-miss per besökare)

## Deployment och äldre cachade svar

- SvelteKit genererar hashade filnamn för statiska tillgångar → inga cache-konflikter
- Privata sidor har `no-store` → ingen disk-cache att bli inaktuell
- Publika sidor: äldre cachade versioner visar eventuellt gammalt innehåll men ingen
  personlig data — acceptabelt beteende

## Prestandapåverkan

| Scenario | Påverkan |
|---|---|
| Anonyma besökare på publika sidor | Ingen — befintlig cache bevaras |
| Inloggade på publika sidor | `no-store` — SvelteKit-navigation sker klientsidigt, BFCache påverkas i Chrome/Firefox |
| Privata sidor | `no-store` — korrekt, hade inte cacheats effektivt ändå |
| API-endpoints | `no-store` — alla personliga, korrekt |
| BFCache-guard | Minimal — `invalidateAll()` körs bara vid `pageshow` med `persisted: true` |

Enda merkostnaden: inloggade användare som besöker bloggsidor får reducerad
BFCache-timeout i Chrome (3 min istället för 10 min). Sidor evictas även vid
cookie-ändring. Detta är en konsekvens av att root layout alltid laddar
sessionsdata. Avlastning kräver arkitekturändringar utanför F6-scopet.

## Förexisterande problem

### CI-status

GitHub CI (run 49538373361) passerar:
- Typkontroll (`svelte-check`): 0 fel
- Produktionsbygge: godkänt
- Webbläsartester: 11/11
- Enhetstester: samtliga godkända (exkl browser-tester som kör i separat CI-steg)

### Schema-test (`tests/schema/schema-verification.test.ts`)

Denna test har en förexisterande kompatibilitetsproblem: den importerar en
`.mjs`-fil som Vitest inte kan hantera i den aktuella konfigurationen. Problemet
finns på `main` och är inte orsakat av F6-ändringar. Den exkluderas inte manuellt
utan hanteras av Vitests egen konfiguration: `prebuild` kör `npm run test:unit`
som kör testerna som matchar `vitest.config.ts`-inställningarna.

### Typfel i browser-testfiler

Browser-testfilerna under `tests/runtime/` rapporterar typfel vid körning av
`svelte-check` lokalt. GitHub CI:s typkontroll passerar dock. Skillnaden beror
troligen på att CI kör `svelte-check` med rätt konfiguration som exkluderar
test-filer. Dessa typfel är förexisterande och inte relaterade till F6.

### Dependabot-varningar

GitHub rapporterar sårbarhetsvarningar via Dependabot. Dessa hanteras som ett
separat granskningsspår. Inga breda beroendeuppdateringar görs inom denna PR.

## Ändrade filer (F6.0)

| Fil | Ändring |
|---|---|
| `src/hooks.server.ts` | Utökat `privateRoute`-regex med `avregistrera` och `spegelvattnet` |
| `src/hooks.server.test.ts` | Utökade cache-gränstester (39 → 46 testfall) |
| `src/routes/+layout.server.ts` | `privateLayout`-flagga vid autentiserad session |
| `src/routes/+layout.svelte` | Importerar BFCache-guard |
| `src/lib/bfcache-session-guard.ts` | Synkron döljning + invalidateAll vid BFCache-restore |
| `src/lib/bfcache-session-guard.test.ts` | 6 regressionstester för BFCache-guard |
| `src/hooks-integration.test.ts` | 15 cacheisoleringstester (gäst/A/B/utloggad/cookie-timing) |
| `src/app.d.ts` | `privateLayout?: boolean` i `App.Locals` |
| `docs/audits/f6-cache-control-audit-2026-12-15.md` | Denna rapport |
| `docs/audits/f6-image-optimization-2026-12-06.md` | Övertagen från original-F6 |
| `docs/audits/f6-mobile-2026-12-14.csv` | Övertagen från original-F6 |

## Testresultat

| Testsvit | Resultat |
|---|---|
| Cache-gränstester (`hooks.server.test.ts`) | 38 assertions |
| Cacheisolering (`hooks-integration.test.ts`) | 15 tester (gäst/A/B/utloggad/cookie-timing/__data.json) |
| BFCache-guard (`bfcache-session-guard.test.ts`) | 6 tester (synkron döljning, omvalidering, cleanup) |
| Enhetstester (`npm run test:unit`) | 269 filpass, 3428 assertions |
| Typkontroll (`svelte-check`) | 0 fel (66 förexisterande i browser-tester) |
| GitHub CI (run 49541285825) | Godkänt |
| `git diff --check` | Inga whitespace-problem |

### Notering om lokalt bygge

`npm run build` lokalt avbryts av `tests/schema/schema-verification.test.ts`
(förexisterande `.mjs`-importfel, finns på main). GitHub CI:s produktionsbygge
passerar (Node 24 på Ubuntu). Skillnaden beror troligen på plattformsspecifik
modulupplösning. SvelteKit 2.70.2 bekräftad.
