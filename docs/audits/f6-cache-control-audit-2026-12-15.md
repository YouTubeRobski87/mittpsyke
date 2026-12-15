# F6.0 Cache-Control integritetsgranskning — 2026-12-15

## Sammanfattning

Hooks-lagret (`src/hooks.server.ts`) sätter `Cache-Control: private, no-store`
på varje svar som kan innehålla personlig data. Publika sidor utan
autentiseringscookies behåller sin befintliga cache-policy.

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
- `/spegelvattnet/` laddar personliga veckoreflektion (`weekly_reflections` med `user_id`)
- **Tillagt i denna granskning** — saknades i det ursprungliga regexet

### Mitt Hem (Dashboard/Kvällsstugan)
- `/dashboard/` matchar route-regexet
- Root `/` alltid markerad (växlar publik/privat)

### Kontobyte och utloggning
- Vid utloggning rensas Supabase-cookies → `set-cookie` i svaret → `no-store`
- Vid kontobyte sätts nya cookies → `set-cookie` → `no-store`
- Bakåtknappen: `no-store` förhindrar att webbläsaren visar cachade privata svar

### Gästsessioner
- Anonyma chattsamtycke: HMAC-cookie utan personlig identifiering
- Gästchatt: inget sparas serversidan, svar returneras med `conversationId: null`
- Cookie-kontrollen fångar inte `mittpsyke_chat_consent` (inte `sb-*`-prefix), men:
  - Gästsvaret innehåller inget personligt (bara AI-svar)
  - API-routen `/api/chat` matchar regexet oavsett

### Publika bloggsidor
- `/blogg`, `/chatta-anonymt`, `/guider`, etc. behåller publik cache utan auth-cookies
- Med auth-cookies → `private, no-store` (korrekt, layout-data innehåller session)

## Prestandapåverkan

| Scenario | Påverkan |
|---|---|
| Anonyma besökare på publika sidor | Ingen — befintlig cache bevaras |
| Inloggade på publika sidor | `no-store` — inga BFCache-träffar, men SvelteKit-navigation sker klientsidigt |
| Privata sidor | `no-store` — korrekt, hade inte cacheats effektivt ändå |
| API-endpoints | `no-store` — alla personliga, correct |

Enda merkostnaden: inloggade användare som besöker bloggsidor missar BFCache. Detta
är en konsekvens av att root layout alltid laddar sessionsdata. Avlastning kräver
arkitekturändringar utanför F6-scopet (t.ex. client-only auth för publika sidor).

## Kvarstående risker

1. **Schema-testfel** (`tests/schema/schema-verification.test.ts`) — förexisterande,
   `.mjs`-import i Vitest. Blockerar `npm run build` men inte CI om schemat exkluderas.
2. **Typfel i browser-tester** — 66 förexisterande typfel, alla i `tests/runtime/`.
3. **Dependabot-varningar** — 75 sårbarheter rapporterade av GitHub.
