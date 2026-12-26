# Akutstöd utan JavaScript och vid driftstörning (utredning 2026-12-26)

Status: utredning. Inga av förslagen nedan är genomförda. Ändringar i
akutflödet kräver Robbans godkännande och, där det anges, sakkunnig granskning
enligt `docs/ai/underlag-sakkunnig-granskning-krisflode.md`.

Ingen klinisk säkerhetsklassificering görs här. Det som beskrivs är teknisk
tillgänglighet för kontaktuppgifter, inte en bedömning av krisflödets kliniska
effekt.

## Nuläge (verifierat i koden)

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

## Förslag i prioritetsordning

1. Gör Akut hjälp till en länk med reservmål. Rendera knappen som
   `<a href="#akut-hjalp">` som JavaScript fångar upp och öppnar panelen med.
   Utan JavaScript leder länken till ett server-renderat avsnitt med
   `id="akut-hjalp"` som innehåller samma `CRISIS_CONTACTS` som tel-länkar.
   Påverkar inte utseendet med JavaScript aktivt. Kräver godkännande eftersom
   det rör akutflödet.
2. Statisk akutsida `/akut` som förrenderas (`export const prerender = true`),
   saknar beroende till Supabase och AI och listar `CRISIS_CONTACTS`.
   Den blir målet för punkt 1 och kan länkas från felsidan.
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
