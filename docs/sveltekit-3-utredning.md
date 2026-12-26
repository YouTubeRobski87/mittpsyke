# SvelteKit 3: utredning och kvarvarande hinder

**Status 2026-12-26:** pausad. PR #171 (Dependabot) mergas inte. Arbetet fortsätter tidigast efter produktfrysningen (2027-01-25), eller tidigare om nya säkerhetsfynd ändrar riskbedömningen.

## Varför uppgraderingen inte brådskar

`npm audit` rapporterar fyra sårbarheter i `@sveltejs/kit` 2.70.4 som bara rättas i 3.x. Ingen av dem går att utnyttja i MittPsyke i dag:

| Råd | Villkor | MittPsyke |
| --- | --- | --- |
| GHSA-pfhg-q3qv-9q6r (omdirigering) | `use:enhance` på rutter som tar emot sökvägar som börjar med `//`, t.ex. catch-all | Inga catch-all-rutter; `//login`, `//kontakt` och `//evil.example/login` ger 404 i produktionsbygget (provat) |
| GHSA-27mw-82g8-phjj (XSS) | Förrenderade sidor med `cache-control` från osäker källa | Inga förrenderade sidor |
| GHSA-3r8g-jcqq-3p5j (DoS) | Remote functions (`form`) | Inga remote functions (`$app/server` används inte) |
| GHSA-6cf5-gc4q-fm3x | Privata `query.batch` | Inga remote functions |

## Gjort på branchen `utredning/sveltekit-3`

- kit 3.7.0, adapter-node 6, vite-plugin-svelte 7, Vite 8, TypeScript 6, @tailwindcss/vite 4.3 (med `--legacy-peer-deps`).
- Konfigurationen flyttad från `svelte.config.js` till `sveltekit()` i `vite.config.ts`.
- `$app/environment` → `$app/env`, och `Handle` importeras från `@sveltejs/kit/hooks`.
- `$lib`-alias, eftersom kit 3 tog bort `$lib` till förmån för `#lib`.
- `cookie`-låsningen i `overrides` borttagen: kit 3 kräver `cookie ^2` och `@supabase/ssr` `^1`. Kaknamnstestet prövar dessutom RFC 6265, eftersom `cookie` 2 godtar kolon.
- Resultat: 2 899 av 2 922 enhetstester gröna.

## Kvarvarande hinder

1. **Miljövariabler (blockerande).** Med kit 3 svarar varje sida 500 i produktionsbygget, eftersom `$env/dynamic/public` inte längre ger några värden. Kit 3 kräver `src/env.ts` med `defineEnvVars` och import från `$app/env/public` och `$app/env/private`. Det gäller omkring 28 variabler.
2. **15 typfel:** `$app/stores` → `$app/state` i 7 filer, `goto({ noScroll })`, `navigation.delta` och `ReadonlyURLSearchParams` (3 filer).
3. **5 tester** (`healthz`, `registration-flow`): testservrarnas sätt att sätta miljövariabler, se punkt 1.
4. **Ej prövat:** webbläsartesterna, CSP-nonce-läget med kit 3 (#292), Render med Node ≥ 22.17 (projektet anger ingen Node-version), Capacitor-bygget.

## Uppskattning

1–2 dagar inklusive miljövariablerna, alla tester och en kontroll i en testmiljö före produktion.
