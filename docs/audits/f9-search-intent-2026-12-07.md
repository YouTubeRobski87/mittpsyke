# MittPsyke – F9 Sökintention, metadata och internlänkning

7 december 2026. Branch `codex/f9-search-intent` från `aab0fd0510380fbf419833b53a81d7f39e5a24d5`. PR #201 är mergad. GitHub CI på main är verifierad grön. F8:s publika månadsexempel, sitemap och berörda HTML-svar kontrollerades i produktion. Den separata ursprungliga F9-texten kunde inte lokaliseras. Granskningen följer den återgivna F9-beställningen och tidigare F1–F8-underlag. [CI på main](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47757482301)

## Inventering av alla adresser

[Inventering per URL, 270 rader](f9-sitemap-inventory-2026-12-07.csv). Raderna är en produktionsbaslinje före F9. Varje rad innehåller bedömd uppgift för besökaren, status, slutadress, H1, title, description, canonical, robots, Open Graph, inkommande och utgående innehållslänkar. Länklistan avser serverns HTML, räknar unika interna sökvägar och normaliserar procentkodning. Den särskiljer länkar i main från global navigation genom att redovisa båda. Fragment och sökparametrar grupperas på sökvägen, så skrivläget verifierades även separat i webbläsare. Frånvaro av en inkommande länk i denna graf betyder att ingen sådan länk hittades från de andra 269 adresserna, inom det provade HTML-underlaget. [Webbplatskarta](https://mittpsyke.se/sitemap.xml)

| Grupp | Antal |
| --- | ---: |
| Första nivån och startsidan | 51 |
| Under /blogg | 114 |
| Under /guider | 88 |
| Under /ovningar | 16 |
| Under /samtalsstod-utan-vantetid | 1 |
| **Totalt** | **270** |

- Samtliga 270 svarade direkt med HTTP 200 och hade exakt en självpekande canonical, en H1, en title, en description och en OG-bild. Ingen sitemap-URL hade noindex i svarshuvud eller HTML. Title och description var unika på exakt strängnivå. Crawl och canonical beskriver teknisk tillgänglighet. Faktisk indexering i Google bedöms separat.
- Guiden och artikelämnet Dagbok och reflektion delade H1 och OG-titel. Guiden får en egen titel och en tydlig uppgift kring reflektion över tid. Den länkar också till ämnessidan, som saknade inkommande länkar i det provade underlaget.
- Tio informations- och förtroendesidor delade sajtens generella OG-titel och OG-beskrivning. De har egna söktitlar och metabeskrivningar. Lämnas för separat delningsgranskning.
- Fem sidor saknade inkommande innehållslänk från en annan sitemap-adress. Bland dem saknade även artikelämnet Dagbok och reflektion, Premium och översikten Samtalsstöd utan väntetid inkommande HTML-länk när navigationen räknades in. F9 åtgärdar den första. Månadens ord och Tillgänglighet hade globala länkar. Ändringar av Premium och stödöversiktens placering kan bedömas separat.
- Återblick på /framsteg granskades utanför de 270. Routens noindex, nofollow och befintliga URL bevaras. Publika, indexerbara sidor förklarar vad besökaren kan göra och länkar till det fiktiva exemplet. Individuell Återblick förutsätter konto och sparade anteckningar. [Återblick](https://mittpsyke.se/framsteg)

## Search Console

Källa är ägarens historiska Google Search Console-export för webbsökning. Huvudperioden är 9 oktober–7 november 2026 och jämförelseperioden 11 september–8 oktober. Exporten har separata tabeller för sidor och sökfrågor. 252 av webbplatskartans adresser matchade en exakt sidrad. Råexporten, enskilda mätvärden och den fullständiga matchningen ligger i det lokala granskningsunderlaget.

Exporten gav stöd för att prioritera en tydlig skrivstart, anonyma utkast och en väg till praktiska skrivfrågor från dagboken. Artikeln med skrivfrågor hade många exponeringar och få klick i underlaget. Underlaget för en bred satsning på självinsikt var litet. F9 bygger därför vidare på befintligt innehåll om reflektion och mående.

En export med både sökfråga och landningssida behövs för att bedöma konkurrens mellan adresser. Överlappen nedan kommer från sidornas innehåll och uppgift. Trafikeffekten av F9 återstår att mäta efter en eventuell publicering.

## Avsedda ingångar och överlapp

| Uppgift | Föreslagen huvudingång | Överlapp och beslut |
| --- | --- | --- |
| Börja skriva dagbok online | /dagbok | /skriv är den avskalade skrivytan. /dagbok?action=new öppnar utkastet direkt. /anonym-dagbok-online förklarar den kontolösa starten. Alla behåller sin adress. |
| Förstå tjänstens digitala dagbok | /digital-dagbok-for-maende | Överlappade verktyget /dagbok i title och introduktion. Förtydligar nu lokalt utkast, kontosparande och återkommande teman. |
| Förstå anonymt skrivande | /anonym-dagbok-online för att börja, /guider/anonym-dagbok-online för att lära | /blogg/anonym-dagbok-online är den historiska F2-artikeln och får behålla sitt artikelperspektiv, sin canonical och sin indexeringsmöjlighet. |
| Hitta vad man kan skriva | /blogg/vad-ska-jag-skriva-i-dagbok | /blogg/skriva-kanslor-i-text-utan-att-fastna handlar om hur man skriver varsamt när känslorna tar plats. Reflektionsmallen är ett direkt övningssteg. Behåll skillnaderna. |
| Reflektera och jämföra egna anteckningar över tid | /guider/dagbok-och-reflektion | /blogg/amne/dagbok-och-reflektion listar artiklar. /blogg/guide-till-trygg-sjalvreflektion-hemma är en fördjupning om trygg självreflektion. /journalforing introducerar metoden. /humorsparning handlar om humör över tid. Ingen sammanslagning föreslås på nuvarande data. |
| Hitta Återblick eller se hur den fungerar | /framsteg som produktdestination, guiden som lärandeingång | Sökbara innehållssidor kan förklara hur man börjar och vad sparade anteckningar används till. F8:s fiktiva månadsexempel på startsidan består. |
| Söka stöd för oro och ångest | Befintliga guider, stödlandningar och övningar efter uppgift | Kvällsoro, kroppsliga symtom, AI-chatt och praktiska övningar har närliggande ordval. Bevaka fördelningen mellan URL:er innan en eventuell redaktionell omstrukturering. Vanliga vägar till stöd bevaras. |

## Ändringar i F9

- `src/routes/dagbok/+page.ts` och `+page.svelte`. Söktitel och beskrivning betonar skrivstart. En kontextlänk går till artikelns skrivfrågor. FAQ använder Återblick och behåller den befintliga skillnaden mellan lokalt utkast och valt sparande.
- `src/routes/digital-dagbok-for-maende/+page.svelte`. Landningen förklarar hur verktyget fungerar, med tydligare väg till guiden och det fiktiva exemplet på Återblick.
- `src/routes/guider/dagbok-och-reflektion/+page.svelte`. Guiden får praktiska frågor för att läsa tillbaka, egna sök- och delningsfält, samt länkar till reflektionsmallen och artikelämnet. Ett ospecificerat forskningspåstående om effekt och ett tvärsäkert påstående om hjärnan ersattes av konkreta skrivförslag. AI-reflektion är fortsatt separat och samtyckesstyrd.
- `src/content/articles/dagbok-och-reflektion/vad-ska-jag-skriva-i-dagbok.md`. Den avslutande länken går direkt till lokalt utkast och vidare till reflektionsguiden. En formulering om full anonymitet ersattes med ett konkret besked om den lokala skrivstarten. Artikelns frontmatter, publiceringsdatum, bild och canonical består.
- Övriga förändringar i branschen är de två rapporterna och URL-inventeringen. Routing, sitemapkod, robotsregler, analysmotor, AI, samtycke, databas, autentisering, världens ytor och bildoptimering ligger utanför diffen.

## Verifiering

- Lokal HTTP-genomgång efter sista textändringen kontrollerade samma 270 adresser, alla med status 200. Canonical, robots, OG-URL och OG-bild matchade produktion på alla adresser. Precis tre avsedda adresser fick ny title och description. Guiden fick en ny H1 och en verifierad länk till artikelämnet. Den historiska F2-adressen svarade direkt med egen canonical både före och efter.
- Chromium och Firefox kontrollerade åtta representativa adresser vardera vid 320, 390, 768, 1024 och 1920 px. Provet omfattade metadata, H1, overflow, tangentbordsfokus, navigationskedjan dagbok → skrivfrågor → guide → Återblick och att det lokala utkastet kunde ta emot syntetisk text. Externa anrop och skrivande nätverksanrop blockerades. /framsteg behöll noindex, nofollow efter navigation.
- Playwright WebKit på Windows klarade de åtta sidkontrollerna och hela klickkedjan dagbok → skrivfrågor → guide → Återblick mot den byggda Node-appen vid 390 och 1920 px. Provet omfattade också lokal skrivstart med syntetisk text. Det lokala HTTP-testet använde en proxy som tog bort CSP:s HTTPS-uppgradering ur loopbacksvaren. Produktionsheadern är oförändrad.
- De nya kontextlänkarna i dagboksvyerna är understrukna, med samma färger som omgivande text och befintlig tangentbordsfokus. Länknamn och mål är begripliga i sitt sammanhang. De tre sökingångarna har olika uppgifter och separata canonical. Inloggning och sparande följer befintliga vägar.
- npm run check gav noll fel och varningar. AI Evaluation Suite passerade 130 tester. De sex riktade testfilerna för sitemap, struktur, dataflöde, copy och artiklar gav 124 passerade tester. git diff --check passerade. Produktionskompileringen verifierades separat med npm --ignore-scripts run build.

## Förtesterna på Windows

| Förtest | Ren origin/main | F9 | Rotorsak och bedömning |
| --- | --- | --- | --- |
| tests/schema/schema-verification.test.ts, hela sviten vid import | SyntaxError före första testfallet | Samma SyntaxError | Den lokala Vite/Vitest-körningen laddar scripts/check-schema.mjs som omvandlad modul. Vite placerar genererade importanrop före shebang-raden. Den resulterande JavaScript-koden underkänns av Node vid hashbang. En fristående kontroll av den omvandlade texten reproducerade felet. Originalskriptet passerade node --check och den statiska schemakontrollen. Skript och test har identiska Git-blobbar. Befintligt lokalt verktygskedjefel. |
| sitemap.xml › bygger giltig XML med samtliga publika artiklar och utan legacy, privata sidor eller utkast | 5 256 ms, överskred gränsen 5 000 ms i hela sviten | 5 478 ms, samma timeout i hela sviten | Den första sitemapkörningen beräknar lastmod med synkrona git log-anrop för många filer. Ett isolerat mätprov gav 51 git log-anrop som tog 3,72 av totalt 3,76 sekunder i sitemap-handlern. Det gör testet känsligt för processkostnad och belastning. Isolerat passerade båda sitemaptesterna med 25 sekunders testgräns på båda revisionerna. F9:s isolerade prov passerade även med den ordinarie gränsen. Befintlig lokal tidskänslighet. |

Båda fulla lokala körningarna gav 3 284 passerade testfall, 8 överhoppade, ett timeoutat fall och en svit som avbröts vid import. Ingen testkod, testinställning eller CI-konfiguration ändrades. Linux-CI på den rena main-revisionen var grön.

## Git och granskningsdata

origin/main pekade fortfarande på samma utgångsrevision vid releasegranskningen. Den publika inventeringen innehåller webbplatsens synliga metadata, länkar och bedömd sökintention. Search Console-exporten och de exporterade mätvärdena behölls lokalt. Endast metod, slutsatser och täckning redovisas här.

## Uppföljning

Efter en separat publicering kan en export med både sökfråga och sida visa hur dagbokstermerna fördelas mellan verktyget, landningarna och artiklarna. Jämför lika långa perioder och ta med exponeringar, klick, CTR och position. Följ särskilt dagboksfrågor, digital dagbok och den gamla F2-adressen. Först när flera URL:er återkommande visas för samma sökfrågor och har samma besöksuppgift finns underlag för en eventuell separat sammanslagningsbedömning. Produktionsbaslinjen i denna rapport säger inget om F9:s framtida trafikutfall.

Merge och driftsättning hanteras efter slutgranskning.
