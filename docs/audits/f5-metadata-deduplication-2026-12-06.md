# MittPsyke F5 – entydiga metadata

**Kontroll 6 december 2026, svensk tid.** Baslinjen är senaste hämtade `origin/main`, `ac22d7cc9675d4ad55be872334d86e1d9a9d5fec`. Arbetet ligger på `codex/f5-metadata-deduplication` i en separat arbetskopia. Underlaget är F5 i den externa och interna verifieringen från 4 december. Mätningarna nedan använder lokala HTTP-svar från ren main och från ändringen. Ingen produktionsdistribution eller inloggning med verkligt konto ingick.

## Grundorsak och metadataägare

Rotlayouten behålls när SvelteKit byter sida. Dess `svelte:head` skrev grunduppsättningen samtidigt som sidans `svelte:head` eller delade SEO-komponent skrev sina specialiserade fält. SSR lade båda uppsättningarna i samma head. Serverhooken ersatte den första metabeskrivningen med en neutral nod för att bibehålla positionerna vid hydrering. Det gav en läsbar metabeskrivning i rå HTML men lämnade två renderande ägare och gällde bara serverns HTML-svar.

Det finns ingen underlayout med egna head-taggar. Rotlayouten hämtar siddata från `$app/state` och använder `canonicalUrl` för webbplatsens grundvärden. `SEO.svelte` använder samma befintliga URL-hjälpare och `canonicalRequestUrl` för paginerad canonical. Sidspecifika titlar, texter och JSON-LD ligger kvar där de redan skapades.

| Fält | Ägare före | Ägare efter |
| --- | --- | --- |
| HTML-title | Rotlayouten och i förekommande fall sidans head. Svelte renderar en titel, men på den inloggade Kvällstugan vann grundtiteln i SSR. | Sidan äger titeln där den deklarerar en. Rotlayouten ger titeln från siddata eller grundtiteln på övriga sidor. Felvyn äger sin befintliga titel. |
| Meta description | Rotlayouten och i förekommande fall sidans head. Serverhooken ersätter den första. | Sidans head när den deklarerar beskrivningen. Rotlayouten äger övriga, inklusive artikelvärden från load. |
| Canonical | Sidans befintliga `SEO.svelte` eller egna canonical-tagg. | Samma ägare och adresser, inklusive `/blogg?page=2`. |
| OG-titel, beskrivning, typ och URL | Rotlayout och sidspecifik head på de berörda mallarna. | Sidans head för fälten den deklarerar. Rotlayouten kompletterar. |
| Twitter-kort, titel och beskrivning | Rotlayout och sidspecifik head kunde överlappa. Chatten ärvde generisk titel och beskrivning. | Sidans head där den deklarerar fältet. `ChatPage` äger titel och beskrivning även för Twitter. |
| OG-sajtnamn och delningsbilder | Rotlayout. `/share` skrev dessutom en OG-bild med en adress som saknar fil i repot. | Rotlayouten använder artikelbild från siddata när den finns, annars `/og-image.png` för båda plattformarna, även på `/share`. |
| Robots | Rotlayout för privata/utility-sidor och `page.data.noindex`. Vissa sidor skrev samtidigt samma direktiv. | Sidans egna tagg har företräde där båda ägarna skrev samma direktiv. Övriga befintliga ägare och direktiv består. |
| JSON-LD | Rotlayoutens Organization och WebApplication samt sidspecifik data. Serverhooken normaliserar sajtadresser. | Samma ägare, data och normalisering. |

Rotlayouten använder aktuell route-ID för att rendera enbart de grundfält sidan behöver. Samma villkor körs i SSR och vid klientnavigering, även när parametrar byts inom en route. Befintliga komponenter och helpers används fortsatt. Serverhookens defensiva hantering finns kvar och behöver inte ingripa i de uppmätta sidorna efter ändringen.

## Före och efter i serverrenderad HTML

75 lokala GET-förfrågningar jämfördes. 64 gav 200, tio gav samma omdirigeringsstatus och mål i båda arbetskopiorna och en kontrolladress gav 404. Samtliga 64 lyckade svar hade en HTML-title, en meta description och en förekomst av varje uppmätt socialt fält efter ändringen. Titel, description, canonical och JSON-LD hade identiska värden på de jämförda gästadresserna. Den inloggade Kvällstugan får nu sidans befintliga titel även i serversvaret. Canonical hade en förekomst där den fanns i baslinjen.

| Route eller mall | Fält med förändrat antal | Före → efter per fält |
| --- | --- | --- |
| `/guider`, `/guider/angest`, `/guider/angest/angest-pa-kvallen`, övriga routes som använder `SeoHead` såsom stödlandningar, `/ovningar` och `/ovningar/body-scan` | `og:title`, `og:description`, `og:type`, `og:url`, `twitter:card`, `twitter:title`, `twitter:description` | 2 → 1 |
| `/chat`, `/chat/angest` | `og:title`, `og:description`, `og:type` | 2 → 1 |
| `/chat`, `/chat/angest` | `twitter:title`, `twitter:description` | 1 → 1, nu med samma sidspecifika värden som OG |
| `/blogg`, `/blogg?page=2` | `og:type` | 2 → 1 |
| `/4-7-8-andning-ovning`, `/andningsovningar-mot-angest`, `/anonym-dagbok-online`, `/digital-dagbok-for-maende`, `/exponering-ovningar-mot-angest`, `/guider/anonym-dagbok-online`, `/guider/dagbok-och-reflektion`, `/hjalp-vid-angest-online`, `/humorsparning`, `/journalforing`, `/samtalsstod-utan-vantetid/samtalsstod-vid-trauma` | `og:title`, `og:description`, `og:type`, `twitter:card` | 2 → 1 |
| `/qr`, `/tiktok` | `og:title`, `og:description`, `og:url` | 2 → 1 |
| `/share` | `og:title`, `og:description`, `og:type`, `og:url`, `og:image`, `twitter:card`, `twitter:title`, `twitter:description` | 2 → 1 |
| `/dashboard/kvallsstugan` med syntetisk inloggning | HTML-title | 1 → 1, nu sidans befintliga ”Kvällstugan – MittPsyke” i både SSR och klient |
| `/login`, `/register`, `/framsteg`, den inloggade dagboken och Kvällstugan | Identiskt `noindex, nofollow` från två ägare | 2 → 1 enligt head-mallarna. SSR-stickprovet utan konto verifierade `/login`, `/register` och `/framsteg`. |
| Sidor med egen metabeskrivning, däribland `/kontakt`, guiderna, chatten, bloggindex och flertalet landningar | Meta description och neutral platshållare | Description 1 → 1 i serverns HTML och platshållare 1 → 0. |

Start, publika dagboksverktyg utan egen social head, migrerade artiklar som `/blogg/anonym-dagbok-online` och befintliga artiklar som `/blogg/amne/medicin-och-halsa/adhd-lakemedel-och-dodlighet` ingick som kontroller. Artikelbilderna var desamma för OG, Twitter och BlogPosting. Båda artikelbilderna och grundbilden gav 200 från den byggda appen. Den gamla extrabilden på `/share` gav 404. Berörda route-ID:n finns i `src/lib/seo-head-ownership.ts`. Direkta kontroller omfattade även länkar vars omdirigering gör att deras sidmall inte renderas.

## Webbplatskartan

`/sitemap.xml` gav lokalt HTTP 200 och `application/xml; charset=utf-8` på båda revisionerna. Råsvaret var identiskt med 43 612 byte och SHA-256 `d0448893ce9ded6984a5b5c7160f0bd604a1784f13e49ad47e736950401b6e17`. Det innehöll 270 unika adresser. Sitemaptestet verifierade att samtliga publicerade lokala artiklar ingår, att gamla redirectkällor och privata routes utelämnas och att sitemapens `fetch` aldrig anropas. Stickprov över HTTP bevarade omdirigeringar för bland annat den äldre dagboksartikeln `/blogg/att-skriva-av-sig-anonymt-online`, `/angst` och `/dashboard`.

## Regressionstester och verifiering

- Ägarskapstestet granskar varje sidmall och de delade SEO-komponenternas faktiska head-block. Chromiumtestet kontrollerar antal och likhet mellan serverrenderad head och klientens DOM. Det väljer ytterligare guide- och övningsparametrar ur aktuell sitemap. Oförändrad `performance.timeOrigin` verifierar att länkbytena skedde utan omladdning.
- Chromiumtestet passerade med startsida, guideöversikt, ämnes- och fördjupningsguider, övningar, bloggindex, migrerad artikel, befintlig ämnesartikel, publika dagbokssidor, kontaktsida, chatt och login. Med syntetisk inloggning täckte det dagboken, kontoinställningarna och Kvällstugan. Det provade publik → noindex och noindex → publik i samma dokument. De publika sidorna hade sina egna robots-värden efter varje byte.
- Samma regressionstest på ren main gav rött på `/guider` med två `og:title` när exakt en förväntades. Ett separat SSR-stickprov på ren main bekräftade grundtiteln och två `noindex, nofollow` på den inloggade Kvällstugan. Den första versionen av testet fångade även serverns platshållare för den dubbelt renderade beskrivningen.
- Riktad enhetssvit gav 166 passerade tester, inklusive SEO, artiklar, chatt, omdirigeringar, sitemap och ägarskap. Efter den sista titeljusteringen kördes ägarskapstestet och Chromiumregressionen tillsammans och passerade.
- Riktad CMS-verifiering omfattade sanerat artikel- och landningsinnehåll från serverload, SSR och hydrering. Ett separat Chromium-stickprov på den byggda appen bekräftade samma metadata före och efter gästnavigering, inklusive chatt → guide och login → startsida.
- `npm run check` och `git diff --check` passerade. `npm run build` stoppades av det befintliga `SyntaxError: Invalid or unexpected token` i `tests/schema/schema-verification.test.ts`, även på ren main med samma Node- och npm-miljö. Förtestet hade 3 273 passerade tester och 8 hoppade över på F5, jämfört med 3 272 passerade och 8 hoppade över på ren main. Direkt Vite-bygge med lokal testkonfiguration gick igenom efter den sista titeljusteringen.
- Hela webbläsarsviten hade varierande fel i befintliga dagboks- och chattsessionstester på såväl ren main som F5 under bred körning. De separata F5-, CMS- och SEO-verifieringarna redovisas ovan.

## Ändrade filer

- `src/routes/+layout.svelte` – renderar route-beroende standardfält.
- `src/lib/seo-head-ownership.ts` – anger vilka befintliga sidmallar som äger vilka fält.
- `src/lib/components/ChatPage.svelte` – återanvänder sidans titel och beskrivning för Twitter.
- `src/routes/share/+page.svelte` – använder rotlayoutens befintliga delningsbild.
- `src/lib/seo-head-ownership.test.ts` – granskar ägarskap mot varje sidas head och de delade SEO-komponenterna.
- `tests/runtime/metadata-ownership.browser.test.ts` – HTTP- och Chromiumregression för sidhuvudet.
- `docs/audits/f5-metadata-deduplication-2026-12-06.md` – denna rapport.

## Kvarstående risker

Nya sidor med lokala head-taggar behöver ange sitt ägarskap. Enhetstestet fångar nya överlapp från direkta head-block och de delade komponenter som används i dag. Ytterligare delade head-komponenter behöver ingå i samma kontroll. Privat verifiering använder ett syntetiskt konto och lokala svar. Search Console och delningsplattformarnas externa cachar ingick inte i den lokala kontrollen.
