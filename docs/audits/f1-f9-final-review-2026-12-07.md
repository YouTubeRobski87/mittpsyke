# MittPsyke – Slutrapport för F1–F9

## Uppföljning 14 december 2026

Utgångspunkt är origin/main 87ed6ff0. Avsnitten från 7 december nedan är historik. Status i tabellen avser tidigare leveranser. Länkarna går till godkänd CI efter merge. Produktionskontrollen gäller synliga svar från mittpsyke.se, inte exakt driftsatt commit, Googles index eller resultat för inloggade konton.

| Fynd | Implementerat och mergat | Produktionsbevis och återstående kontroll |
| --- | --- | --- |
| F1 Sitemap | [#195](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47248403422) | Katalogen och 270 URL:er fungerar publikt. Kontrollera indexering i Search Console. |
| F2 Dagboksadress | #195 | /blogg/anonym-dagbok-online ger 200 med egen canonical. Artikeln, guiden och skrivstarten har olika uppgifter. |
| F3 Integritet | [#196](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47290268068) | Publik skrivstart skiljer lokal text från AI. Ingen ny granskning av leverantörernas behandling. |
| F4 Källstöd | [#197](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47299285511) | Depressionsguider och ADHD-artikel nåbara. Källornas medicinska innehåll har inte omprövats. |
| F5 Metadata | [#198](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47699335061) | Den tidigare dubblettfixen syns publikt. Kompletteringen beskrivs nedan. |
| F6 Bilder | [#199](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47710799047) | Publika bildvarianter finns. Kontrollera fältdata separat. |
| F7 Lagring och samtycke | [#200](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47719951829), [#203](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47826395296), [#220](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/49172929223) | Två skyddade API:er nekar åtkomst. Återkallelse, cookies hos tredje part och produktionsbehörigheter är inte verifierade av detta prov. |
| F8 Upplevelse | [#201](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47757482301) | Tidigare driftsättning ägarbekräftad. Se F8 för AI-märkning, Återblick, berättelser, stödvägar och tillgänglighet. |
| F9 Intention | [#202](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47768261792), [#205](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/48257263746) | Dagbokens nya titel och länken till ämnessidan finns publikt. Återanvänd insatserna om sorg, gränser och empati i [Organic Growth](organic-growth-v1-1.md). Ingen verifierad trafikeffekt. |

### F1 och Soro

Publika GET utan inloggning gav 200 för robots.txt och sitemap.xml. Alla 270 unika sitemap-adresser gav direkt 200, en självpekande canonical, en title, en description och en uppsättning OG- och Twitter-fält. Inget noindex i HTML och ingen X-Robots-Tag i separata HEAD-svar. /guider/ gav 308 till /guider. Kampanjparametern på /chatta-anonymt föll bort i canonical, medan /blogg?page=2 behöll sin sidparameter.

[Soro-manifestet](soro-migration-manifest-2026-12-04.json) omfattar 94 poster, varav 72 publicerade, 21 omdirigerade och en arkiverad. För de 24 källsökvägar utanför kartan gav 21 en 301 direkt till en 200-adress i kartan. Tre varianter gav 200 med normaliserad canonical, nämligen /blogg/Digital-aterhamtning, /blogg/Samtalsst%C3%B6d-vid-oro och /blogg/%2Fblogg%2Fskriva-dagbok-online-sortera-tankar. Utred behovet av 301 mot historiska klick och inlänkar innan någon adress ändras.

Länkgrafen använder alla interna a-href i SSR inklusive global navigation, avkodade sökvägar utan fragment, frågeparametrar och självlänkar. Inga 4xx eller 5xx i de prövade målen. /guider/stress-utmattning och /sa-arbetar-vi-med-innehall går via ett hopp till /guider/stress respektive /redaktionell-metod. /skriv, /ai-samtalsstod-online, /premium och /samtalsstod-utan-vantetid saknade inkommande länkar från de övriga 269 sidorna. Kontrollera avsedd publik roll före nya länkar. JS-knappar, externa länkar och länkar från andra källor ingår inte.

Privata prov utan session gav 303 till inloggning för /analys, /dagbok/checkin och /dashboard/kvallsstugan. /dashboard går via Kvällsstugan till inloggning. /login, /framsteg, /dashboard/installningar och /chat har noindex. /api/diary/insights och /api/diary/stats-timeline gav 403 och private, no-store. Inga personliga data användes. Noindex ersätter inte åtkomstkontroll.

### F9 och sökintention

Antal stödguider under respektive /guider-nav i kartan är ångest 15, depression 5, stress 12, trauma 5, sömnproblem 6, självkänsla 10, panikattack 5, ensamhet 4, övertänkande 5 och KBT 5. Alla 72 hade länkar i båda riktningar mellan nav och undersida. Överstimulering har en etablerad artikel i Oro och stress med fem inkommande länkar i grafen. Artikeln länkar till två stressguider. Ingen av stressguiderna länkar tillbaka direkt. Pröva en kontextuell returlänk från guiden om mental överbelastning före ett nytt nav.

1. Jämför sökfrågor för /guider/sovproblem/kan-inte-sova-stress och /guider/sovproblem/stress-och-somn. Skilj hjälp i kväll från långsiktig förståelse. Kontrollera även paret orkar-ingenting under ensamhet och varfor-orkar-jag-ingenting under stress samt kvällsångest och praktisk kvällsoro. Liknande rubriker bevisar inte kannibalisering.
2. Av KBT-, depressions- och sömnguiderna hade bara /guider/sovproblem/svart-att-somna-angest en direktlänk till en enskild övning. Undersök en relevant frivillig övning från KBT-tekniker hemma och en lågtröskelväg från små steg vid nedstämdhet. Bevara källor, gränser mot vård och stödvägar.
3. Följ ägarens Search Console-baslinje 5–11 december mot föregående sju dagar. Klick 187 → 206, exponeringar 18 500 → 17 200, CTR 1,0 → 1,2 procent, position 13,7 → 15,1. Oktober 693 och november 824 klick. Följ särskilt /chatta-anonymt, överstimulering, kvällsångest, grounding och brist på ork. Jämför 28 dagar mot föregående 28 och följ upp efter 90 dagar per fråga, sida och enhet. Kontrollera Google-vald canonical, indexerade respektive uteslutna adresser och sitemapfel. Ingen direkt GSC-verifiering eller belagd orsak till svängningarna. Avvikande Supermetrics-resultat får inte användas för prioritering innan de har verifierats mot Search Console.

### F1/F9 efter F5 – lokalt förslag 14 december

Basen är 04144644. Antalen ovan avser inventeringen före dessa ändringar. De sex nya länkarna finns i serverns HTML på fem sidor. Inga länkar i huvudmenyn, befintliga vägar till dagboken eller länkar till övningsbiblioteket har bytts ut.

| Läsarens uppgift | Ny väg |
| --- | --- |
| Prova en skrivfråga från /guider/dagbok-och-reflektion | /skriv med lokal skrivyta för gäster. Inloggade kommer till /dagbok/checkin#skriv-sjalv. Ingen fråga eller egen text skickas med i länken. |
| Förstå vad AI-stöd kan erbjuda under väntan på vård | /psykiskt-stod-online länkar till /samtalsstod-utan-vantetid i resurslistan. Länktexten namnger AI. Målet beskriver tillgänglighet och gränser mot vården. Behåll sidan som information innan läsaren väljer om hen vill chatta. |
| Pröva en tanke från /guider/kbt/kbt-tekniker-hemma | /ovningar/tankefallor-kartlaggning |
| Skriva ner det som kan vänta till i morgon från /guider/sovproblem/kan-inte-sova-stress | /ovningar/dagens-avslut-reflektion. Behåll /guider/sovproblem/stress-och-somn för fördjupning. |
| Välja ett litet steg från /guider/depression/sma-steg-vid-nedstamdhet | /skriv för fri text eller /ovningar/daglig-reflektionsmall för den som vill ha en fråga. |

#### Fem ingångar inom nedstämdhet

| Sida | Huvuduppgift och bedömning |
| --- | --- |
| /depression | Söka samtalsstöd vid depression. Behåll vägen vidare till guiderna. |
| /guider/depression | Hitta rätt fördjupning utifrån läsarens situation. Behåll som nav. |
| /guider/depression/nedstamdhet | Förstå skillnaden mellan nedstämdhet och depression. Behåll källor och vårdhänvisningar. |
| /guider/depression/nedstamdhet-och-relationer | Hitta ord för hur kontakt och närhet påverkas. Behåll den särskilda relationsfrågan. |
| /guider/depression/trotthet-och-meningsloshet | Känna igen brist på ork och hitta vidare till små steg. Den länken finns redan. |

Kontrollera även /nedstamdhet och /hjalp-vid-depression-online vid jämförelse av samtalsingångarna. Uppgifterna ovan bygger på sidornas innehåll. Verifiera i Search Console vilka sidor som visas för samma sökfråga, per enhet över två jämförbara 28-dagarsperioder. Kontrollera klick, exponeringar, CTR och position innan ändringar av titlar, adresser eller sammanslagningar. Ingen verifierad kannibalisering. Supermetrics har inte använts. Behåll överstimuleringsartikeln oförändrad och vänta med /premium tills tjänsten lanserats.

Lokalt prov med syntetisk inloggning i testmiljön och gästläge för länkarna. Alla sex länkar förekom en gång per källsida i HTML. Målen svarade med direkt 200 och egen canonical. Chromium visade synligt tangentbordsfokus och ingen horisontell överströmning vid 360 och 1280 pixlar. Befintliga tester täcker omdirigering för inloggade och lokal skrivyta för gäster. Produktionskontroll återstår efter eventuell publicering.

npm run check gav noll fel och varningar. Samtliga 52 riktade tester passerade. I Windows stoppades förtesterna till bygget av CRLF i scripts/check-schema.mjs och en tidsgräns i sitemap-testet. Sitemap-testet passerade vid riktad körning. I en separat Linux-kopia med LF i kontrollskriptet passerade npm run build med 3 402 godkända och 10 överhoppade tester. Inga testgränser ändrades.

### AI-synlighet och redaktionell transparens

Interwebsites originalrapport kunde inte identifieras. Ägarens återgivning i [F8](f8-user-experience-2026-12-07.md) och tidigare granskningar är sekundärunderlag. Inga externa AI-poäng har antagits. I lokal SSR på 270 adresser fanns 270 Organization, 270 WebApplication, 158 BreadcrumbList, 107 BlogPosting, en Article och 87 FAQPage. Ingen WebSite på toppnivå. JSON-LD gick att tolka. Kontrollera eventuell WebSite på startsidan i separat uppgift. Artikelprov visar MittPsyke-redaktionen med länk till redaktionell metod. Behåll synliga svar, namngiven avsändare och kontrollerbara källor. [Google om artikeldata](https://developers.google.com/search/docs/appearance/structured-data/article) och [ändringslogg om borttagna FAQ-resultat](https://developers.google.com/search/updates).

[robots.txt](https://mittpsyke.se/robots.txt) tillåter generellt crawl. [llms.txt](https://mittpsyke.se/llms.txt) svarar 200 med sju länkar men använder äldre namnet Framsteg. [Google](https://developers.google.com/search/docs/appearance/ai-features) kräver ingen sådan fil för AI-sök. [OpenAI](https://developers.openai.com/api/docs/bots/) skiljer OAI-SearchBot för sök från GPTBot för modellträning. [Google-Extended](https://developers.google.com/crawling/docs/google-extended) styr viss Gemini-användning separat från Google Search. Ta separat ställning till träningsåtkomst. Varken filen eller strukturerade data garanterar citering eller placering.


Samtliga 107 BlogPosting har författare och publiceringsdatum. På /nar-familjen-ar-i-kris finns i stället Article med utgivare och ändringsdatum. Fastställ verklig författare och ursprungligt publiceringsdatum redaktionellt innan komplettering.

### GEO etapp 1 – 14 december

Utgångspunkt origin/main 7bf4ecc. Branchen codex/geo-llms fanns inte på GitHub, och de 39 lokala ändringarna som statusunderlaget nämner finns bara i ägarens arbetskopia. Inget av det har lästs eller ändrats här.

- **llms.txt:** raden för Så fungerar MittPsyke säger nu Återblick i stället för Framsteg. Adressen /framsteg ändras inte och länkas inte från filen. De sju länkarna går till publika sidor på apex-domänen och gav 200 i produktion. Avgränsningen (inte vård, 112, 90101, 1177, stodlinjer.se) är oförändrad.
- **Strukturerade data:** layoutens två fristående block är ersatta av ett @graph (src/lib/site-structured-data.ts) med `https://mittpsyke.se/#organization` och `#webapp` på alla sidor och `#website` bara på startsidan. WebSite har endast name, url, inLanguage och publisher. Organization.url är `https://mittpsyke.se/`, samma som startsidans canonical. WebApplication fick publisher och priceCurrency SEK (tjänsten är gratis, /premium tar ingen betalning). Ingen SearchAction, potentialAction eller alternateName. WebApplication.url står kvar utan snedstreck.
- **Produktbeslut:** applicationCategory är fortsatt HealthApplication trots att beskrivningen säger "Inte vård". Alternativ, till exempel LifestyleApplication, är ett beslut för ägaren.
- **Oförändrat:** lokal SSR från ren main och förslaget jämfördes för alla 270 sitemap-adresser. Sitemap och robots.txt var identiska, alla canonical lika och sidhuvudet i övrigt lika utom JSON-LD. Klientnavigering i Chromium mellan /, /om-mittpsyke och /blogg gav WebSite bara på startsidan och inga hydreringsvarningar.

#### F5 – social standardtitel (bara rapporterat)

I produktion 14 december hade ingen av de 270 sitemap-adresserna og:title eller twitter:title "MittPsyke – Psykiskt stöd online" och inga dubbla metadatafält (title, description, canonical, og:*, twitter:*, robots). Standardtexten finns däremot på sidor som saknas i sitemap. Indexerbara (inget noindex): /sa-fungerar-mittpsyke, /kontakt, /kontakt-och-villkor, /cookies-och-leverantorer, /avregistrera, /anonyma-berattelser/dela, /akademin och /dataintrang (de två sista även utan canonical). Med noindex: /login, /register, /aterstall-losenord, /checkin, /dagars-avtryck/checkin, /dashboard/installningar, /framsteg och /sok. /editor och /dev/varldsstadier svarar 200 utan noindex och utan sitemap. Att /sa-fungerar-mittpsyke saknas i sitemap trots att llms.txt länkar dit bör utredas i en egen PR. I src/lib/data/seo-support-pages.ts har tre länkar till /framsteg fortfarande etiketten Framsteg.

### F5 – komplettering av delningsfält

De tidigare dubbla taggarna kunde inte reproduceras. Sidhuvudet i rotlayouten hämtade däremot sociala standardtexter när sidor hade egna söktexter i Svelte utan motsvarande siddata. Tio informationssidor fick generiska OG- och Twitter-texter. Elva landningar hade egen OG-text men ärvde generisk Twitter-titel. Åtta av dessa ärvde även beskrivningen. Den nya komponenten SocialText delar befintliga texter mellan plattformarna. Tre befintliga specifika Twitter-beskrivningar kommer fortsatt från siddata. seo-head-ownership.ts håller layoutens reservfält separata. Inga nya externa anrop.

På /skriv lade både +page.js och layouten till varumärket. Titeln ”Skriv lokalt eller chatta med AI | MittPsyke | MittPsyke” slutar nu med en enda ”| MittPsyke” i HTML, OG och Twitter. Det är den enda ändrade söktiteln.

| Fält i lokalt SSR-prov | Unika värden före | Efter | Ändrade URL:er |
| --- | ---: | ---: | ---: |
| title | 270 | 270 | 1 |
| description | 270 | 270 | 0 |
| og:title | 261 | 270 | 11 |
| og:description | 261 | 270 | 10 |
| twitter:title | 250 | 270 | 22 |
| twitter:description | 253 | 270 | 18 |

Lokala SSR-svar från ren main och förslaget jämfördes för samtliga 270 sökvägar med syntetisk auth. Produktionsvärdena för ovanstående fält matchade baslinjen. Samtliga lokala svar gav 200. Canonical, robots, JSON-LD, korttyp och bilder förblev oförändrade. Inga ändringar i CMS, innehåll, interna länkar, spårning, samtycke, produktfunktioner eller databas. Chromium jämförde SSR och klientnavigering på de berörda sidorna, dynamiska mallar och syntetiska privata vyer. Statiska dagboksguider saknar uttryckligt robots-fält både före och efter, dynamiska guider behåller index, follow.

Slutprov lokalt i Linux med syntetisk testmiljö. 68 riktade tester godkända, npm run check utan fel eller varningar, utökat Chromium-prov godkänt och npm run build godkänt med 3 396 passerade enhetstester. Tio databasberoende exporttester överhoppade. Första basbygget stoppades av det tidigare kända CRLF-felet i scripts/check-schema.mjs. LF användes enbart i Linux-kopian. GitHub CI och drift för detta förslag återstår.

### F6 – mobilgranskning 2026-12-14

[Resultat, mätmetod och PR-plan](f6-image-optimization-2026-12-06.md) på d07fa4bd omfattar 540 lokala Playwright-prov, 33 publika produktionsprov och 45 Lighthouse-körningar. Search Console och PSI gav otillräckligt fältunderlag. Störst bildkostnad i Mitt Hem, stor fontandel på startsidan och kvarvarande timers vid simulerad dold vy. Verifiera privata cachehuvuden före optimering. Endast dokumentation.

### F6 – kontroll utan kodändring

I produktions-HTML hade 120 av 120 img-element alt-attribut. Textens relevans behöver fortfarande bedömas per motiv. 13 hade lazy loading, en hög hämtningsprioritet och en låg. Sex hade både bredd och höjd angivna på img-elementet. Även picture/source används för WebP. Se [F6](f6-image-optimization-2026-12-06.md) för AVIF-provet och de sju WebP-varianterna. /blogg skickade max-age 300, s-maxage 3600 och stale-while-revalidate 86400. Layouten laddar Supabase dynamiskt. Mät nyttan av övrig JavaScript per route innan uppdelning.

Lokalt labb med Chromium, 390 × 844, DPR 1, reducerad rörelse, ny kontext, bara lokal trafik och ingen strypning. En mätning två sekunder efter laddning per sida i produktionsbygget före suffixrättelsen på /skriv. JavaScript uppskattat via resursnamn med .js. Inga resultat för verkliga besökare eller tillförlitligt INP i detta prov.

| Sida | LCP ms | CLS | JS byte | Bildbyte |
| --- | ---: | ---: | ---: | ---: |
| /blogg | 292 | 0,00022 | 87 206 | 287 894 |
| ADHD-artikeln om läkemedel och dödlighet | 228 | 0 | 93 151 | 19 232 |
| /anonym-dagbok-online | 180 | 0 | 88 452 | 0 |
| /guider/kbt | 200 | 0 | 145 167 | 0 |

Efter granskning och eventuell release, verifiera de 22 delningskorten live. Prioritera sedan F1:s länkvägar, F9:s frågepar och F6 utifrån mobil och dator i Core Web Vitals. Följ 75:e percentilen för LCP, INP och CLS. Fältdata, bildmotiv och körning på fysisk mobil återstår.

## Historisk granskning 7 december

7 december 2026. F1–F8 finns i den verifierade main-revisionen `aab0fd0510380fbf419833b53a81d7f39e5a24d5`. F9 ligger i arbetsytan på `codex/f9-search-intent` för slutgranskning. Den här rapporten sammanfattar leveranserna och deras verifieringsgränser. [Senaste gröna main-CI i granskningen](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47757482301)

## Implementerat per fynd

| Fynd | Leverans |
| --- | --- |
| F1 Webbplatskarta | Sitemap gick från 503 när den externa Soro-listan ändrade format till en lokalt katalogdriven karta. F9 verifierade 270 direkta HTTP 200-svar, självpekande canonical och frånvaro av noindex på sitemap-adresserna. [Soro-migreringen](soro-migration-review-2026-12-04.md) · [Publik sitemap](https://mittpsyke.se/sitemap.xml) |
| F2 Historisk dagboksadress | /blogg/anonym-dagbok-online återställdes som separat artikel med egen canonical. Soro-manifestet redovisar 94 poster, varav 72 på historiska canonical-adresser. F9 verifierade den gamla dagboksadressens 200 och canonical utan att slå ihop den med skrivlandningen eller guiden. [Migreringsmanifest](soro-migration-manifest-2026-12-04.json) · [Historisk dagboksartikel](https://mittpsyke.se/blogg/anonym-dagbok-online) |
| F3 Integritetsinformation | Publik copy skiljer lokalt dagboksskrivande, AI-chatt och valt sparande på konto. F9:s skrivstart och länktexter följer samma uppdelning. [F3-rapport](f3-privacy-consistency-2026-12-04.md) |
| F4 Redaktionellt källstöd | Depressionsguider och ADHD-läkemedelsartikeln fick precisare copy och verifierade källhänvisningar. F9 ändrar inga av de berörda medicinska texterna. [F4-rapport](f4-editorial-source-quality-2026-12-04.md) |
| F5 Metadata | Delade och lokala metadataägare samordnades. F9 verifierade enkla canonical, title, description och OG-bild på hela webbplatskartan samt genom webbläsarprov i de ändrade vyerna. [F5-rapport](f5-metadata-deduplication-2026-12-06.md) |
| F6 Bildoptimering | Responsiva artikelbilder minskar överföringen och bevarar äldre bildadresser. F9:s kodändringar berör ingen bildhantering. ADHD-artikelns route och delningsbildfält ingår i webbläsarprovet. [F6-rapport](f6-image-optimization-2026-12-06.md) |
| F7 och F7A Integritet i drift | Integritetsgranskningen följdes av aktuell serverbaserad kontroll av hälsosamtycke i chatten och tillåtelselistor för QR-analys. F7A:s riktade tvåfliksprov och publik produktionskontroll återges i F8-rapporten. Inloggat produktionsprov med behörigt syntetiskt konto och externa leverantörers inställningar ligger kvar som tidigare kontrollpunkter. F9 gör inga ändringar i dessa flöden. [PR #200](https://github.com/YouTubeRobski87/mittpsyke/pull/200) · [F8:s verifiering av F7A](f8-user-experience-2026-12-07.md#utgångsläge-och-f7a) |
| F8 Användarupplevelse | AI-märkning före chattlänkar, Återblicksbenämning, tydligare berättelseflöde, profiltooltip och fiktivt månadsexempel på startsidan. F8 är mergad och driftsatt enligt ägarens verifiering. F9 lämnar startsidans exempel och den levande världen orörda. [F8-rapport](f8-user-experience-2026-12-07.md) · [PR #201](https://github.com/YouTubeRobski87/mittpsyke/pull/201) |
| F9 Sökintention | Samtliga 270 adresser inventerades och jämfördes med en verklig historisk Search Console-export. Förbättringarna förtydligar dagbok, Återblick och reflektion över tid genom riktad text, internlänkar och metadata. [F9-rapport](f9-search-intent-2026-12-07.md) · [Inventering](f9-sitemap-inventory-2026-12-07.csv) |

Sitemap, routing, den levande världen, databehandling, samtycke, analysmotor och bildoptimering har ingen F9-diff. Förändringen avser fem källfiler för publikt innehåll samt granskningsunderlaget. Den verkliga trafikeffekten och eventuell konkurrens mellan URL:er behöver följas upp med sökfråga och landningssida i samma dataset när det finns tillgängligt.

## Verifierat i produktion

- Alla 270 sitemap-adresser svarade direkt med HTTP 200, hade en självpekande canonical och saknade noindex. Den historiska F2-adressen ingick i provet.
- F8:s publika månadsexempel kunde läsas i HTML. Produktionen visade även det publika F7A-beteende för QR och analys som dokumenteras i F8-rapporten.
- F9:s kod och ändrade texter har verifierats lokalt. Produktionsprovet i F9 är baslinjen från före F9.

## Återstående manuella kontroller

- Om produktion ska verifieras vidare för F7A, prova återkallelse efter inloggning med ett behörigt syntetiskt konto. Bekräfta de kvarvarande leverantörsinställningarna enligt F7A:s ägarchecklista.
- Efter godkänd publicering av F9, kontrollera de berörda ingångarna, sitemap och delningsfält i produktion. Följ sedan organisk trafik med ett aktuellt Search Console-underlag där sökfråga och landningssida kan jämföras.
- Slutgranska PR:n före merge eller driftsättning.
