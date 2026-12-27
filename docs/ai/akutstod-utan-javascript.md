# Akutstöd utan JavaScript och vid driftstörning (utredning 2026-12-26)

Status: förslag 1–3 i avsnittet "Ursprungliga förslag" är genomförda i PR #294
(se "Genomfört" nedan). Förslag 4–5 är utredda men inte genomförda: de kräver
konfiguration utanför repot och Robbans godkännande. Ändringar i akutflödet kräver
godkännande och sakkunnig granskning enligt
`docs/ai/underlag-sakkunnig-granskning-krisflode.md`.

Ingen klinisk säkerhetsklassificering görs här. Det som beskrivs är teknisk
tillgänglighet för kontaktuppgifter, inte en bedömning av krisflödets kliniska
effekt.

## Nuläge före ändringen (verifierat i koden)

| Yta | Utan JavaScript | Vid driftstörning (Render nere) |
| --- | --- | --- |
| Knappen Akut hjälp i sidhuvudet (`AkutHjalpPanel.svelte`) | Fungerar inte. Knappen är en `<button>` som öppnar panelen via Svelte-tillstånd | Inget visas |
| Sidfotens kolumn "Vid akut läge" (tel-länkar) | Fungerar, server-renderad | Inget visas |
| Sidfoten på `/chat*`, `/dashboard/*`, `/framsteg` | Döljs på dessa sidor | Inget visas |
| Samtyckesrutan i chatten | Server-renderad: 112, 90101, Bris 116 111 och 1177 (från #293). Visas bara innan samtycke har givits | Inget visas |
| Chattens akutpanel (vid akut nivå) | Kräver JavaScript | Inget visas |
| Krissvaret i chatten (servern) | Kräver JavaScript för att skicka meddelandet. Servern kör riskvakten före samtyckeskontrollen (`+server.ts`, riskvakt före 403), men chattens gränssnitt låter inte den som inte har samtyckt skicka något | Inget svar |
| Felsidan `+error.svelte` | Server-renderad: 112, 1177 och Stödlinjer.se, men inte 90101 eller Bris | Inget visas |
| Meddelandet när AI-budgeten är slut | Saknar Bris | Inget visas |

Slutsats: det enda som är oberoende av samtycke, AI och inloggning är sidhuvudets
Akut hjälp, och den kräver JavaScript (länkarna finns i HTML:en men i en stängd
`<dialog>`). Utan JavaScript når en besökare akutnumren bara via sidfoten, och
just de sidor där en person i kris troligast befinner sig (chatt, Min sida,
Framsteg) saknar sidfot. Vid driftstörning visas ingenting alls.

## Genomfört (sakerhet/akutstod-utan-js)

1. **Akut hjälp är en länk.** `AkutHjalpPanel.svelte` renderar `<a href="/akut">`.
   Med JavaScript fångas vanliga klick upp och panelen öppnas som förut. Utan
   JavaScript, eller med ctrl-, cmd- eller mittenklick, går länken till `/akut`.
   Utseendet är oförändrat. Länken finns i sidhuvudet på alla sidor, även
   chatten, Min sida och Framsteg.
2. **Statisk reservsida `/akut`** (`static/akut.html`). adapter-node serverar den
   som fil före SvelteKit, så den fungerar utan inloggning, samtycke, AI-budget,
   Supabase och JavaScript, även om SvelteKits sidrendering eller hooks fallerar.
   Inga skript, inga externa resurser och ingen spårning; en strikt CSP i
   `<meta>`. Hooks körs inte för statiska filer, så sidan saknar serverns
   säkerhetsrubriker (HSTS som webbläsaren redan sparat från andra sidor gäller ändå).
3. **Felsidor.** `src/error.html` (SvelteKits statiska reservsida, används när
   även felsidan fallerar) och `+error.svelte` visar samtliga kontaktvägar.
   Akutinfon på `+error.svelte` hade opacitet 0,5 och är nu 0,85.
4. Meddelandet när AI-budgeten är slut nämner Bris 116 111.
5. Testet `src/lib/static-akut.test.ts` kontrollerar att båda statiska sidorna
   innehåller alla `CRISIS_CONTACTS`, saknar skript och externa resurser, och att
   112 står först.

Verifierat lokalt med produktionsbygget och Supabase-adresser som inte går att
nå: `/akut` svarar 200, och klick på Akut hjälp utan JavaScript från `/`, `/chat`
och `/dashboard` leder till `/akut` med 112, 90101, 116 111 och 1177 synliga.
Med JavaScript öppnas panelen.

## Fullständigt Render-avbrott (utredning)

Verifierat 2026-12-26 via DNS: `mittpsyke.se` har namnservrar hos `rzone.de`
(Strato) och `www.mittpsyke.se` är en CNAME direkt till `mittpsyke.onrender.com`
med TTL 150 sekunder. Det finns ingen CDN eller proxy framför Render. Ligger
Render nere kan alltså ingenting serveras på `www.mittpsyke.se`, inte heller
`/akut`.

Alternativ, inget genomfört:

| Alternativ | Kostnad | Effekt | Nackdel |
| --- | --- | --- | --- |
| A. Manuell DNS-växling: lägg `akut.html` som startsida på befintlig hosting (t.ex. Simply-kontot där hjalplinjer.se och stodlinjer.se ligger) och peka om CNAME vid avbrott | Ingen ny tjänst | Akutsidan nås inom några minuter efter omställning (TTL 150 s) | Kräver manuell åtgärd och att TLS-certifikat för www.mittpsyke.se finns på reservhostingen |
| B. Länka till Hjälplinjer/Stödlinjer som reserv | Ingen | Oberoende sajt med stödlinjer på annan hosting | Hjälper inte den som går direkt till mittpsyke.se |
| C. CDN/proxy framför Render med anpassad felsida (t.ex. Cloudflare) | Gratisnivå finns, men ny extern tjänst och DNS-flytt | Felsida med akutnummer visas automatiskt | Ny tjänst och ny personuppgiftsbiträdesfråga; kräver godkännande |
| D. Extern övervakning som larmar | Gratisnivåer finns | Robban får veta att sajten ligger nere | Ny tjänst; visar inget för besökaren |

Rekommendation: A och D, i den ordningen. A behöver ingen ny tjänst om befintlig
hosting kan bära ett certifikat för `www.mittpsyke.se`; det behöver kontrolleras.
C ger bäst skydd men är en ny extern tjänst och kräver separat godkännande.

## Ursprungliga förslag (för spårbarhet)

1. Gör Akut hjälp till en länk med reservmål (genomfört, men med `/akut` som mål).
2. Statisk akutsida `/akut` (genomfört som statisk fil i stället för förrenderad
   rutt, eftersom förrendering kör rotlayoutens Supabase-anrop vid bygget).
3. Felsida med kontaktuppgifter. Repot saknar i dag `src/error.html`
   (SvelteKits statiska reservsida). En sådan bör innehålla 112, 90101, Bris 116 111 och 1177 som vanliga
   tel-länkar. Täcker fel inne i appen, men inte att hela Render-tjänsten är nere.
4. Reservsida utanför Render. Vid fullständigt avbrott krävs något som ligger
   framför eller bredvid Render: till exempel en anpassad felsida i CDN/DNS-
   leverantören, eller en statisk spegel av `/akut` på separat hosting som
   Hjälplinjer. Konfigureras utanför repot och kräver godkännande.
5. Övervakning. En extern tillgänglighetskontroll av `/akut` och startsidan som
   larmar Robban. Konfigureras utanför repot.

## Kontaktuppgifter som används

Kontrollerade mot officiella källor 2026-12-25 och 2026-12-26:

- 112 (SOS Alarm), akut fara.
- Mind Självmordslinjen 90101, dygnet runt.
- Bris 116 111, ring, sms, chatt och mejl via bris.se, öppet varje dag även på
  natten, kostnadsfritt och anonymt, för den som är under 18 år (bris.se,
  hämtad 2026-12-26).
- 1177, sjukvårdsrådgivning dygnet runt.

Uppgifterna bör kontrolleras på nytt minst var sjätte månad och före varje
sakkunnig granskning.
