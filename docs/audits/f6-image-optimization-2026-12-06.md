# F6 – Bildoptimering och laddningsprestanda

## F6 mobilgranskning 2026-12-14

Bas `origin/main d07fa4bd` efter #222. Endast granskning på `codex/f6-audit`. Den tidigare bildinsatsen #199 finns kvar nedan. [Mätserie per vy, bredd och körning](f6-mobile-2026-12-14.csv).

**Beslut inför nästa etapp.** Kontrollera först cachegränsen för privata svar. Prioritera sedan följeslagarnas bildvarianter och typsnitten. Bloggens första kort är en tydlig LCP-kandidat. På artikeln om överstimulering är den stora bilden främst en kostnad i byte. Behåll text, URL och metadata.

### Vad vet vi om verkliga besök?

- [Search Console för domänen](https://search.google.com/search-console/core-web-vitals?resource_id=sc-domain%3Amittpsyke.se) uppdaterad 13 december visade otillräckligt användningsunderlag för mobil och dator under 90 dagar. [PageSpeed Insights för startsidan](https://pagespeed.web.dev/analysis/https-mittpsyke-se/nt1u8g3nip641mnou6psro?form_factor=mobile) saknade CrUX-data. Övriga URL:ers separata CrUX-täckning är okänd. Ingen separat CrUX-nyckel fanns och PSI-API gav 429. Orsaken till dataluckan är inte fastställd.
- Ingen uppmätt INP eller bedömning av godkända Core Web Vitals i fält. [Referensvärden för 75:e percentilen](https://web.dev/articles/vitals) är LCP ≤ 2 500 ms, INP ≤ 200 ms och CLS ≤ 0,1. Laboratoriemedianerna nedan kan inte avgöra utfallet.
- PSI:s enskilda labbtest 14 december cirka 13.15 svensk tid med Lighthouse 13.7, Moto G Power och långsam 4G gav 100 poäng, FCP 900 ms, LCP 1 900 ms, TBT 0 ms, CLS 0 och Speed Index 1 500 ms. Startsidan varierade även mellan egna körningar.
- [Render Metrics](https://dashboard.render.com/web/srv-d7vvhj3tqb8s73fndebg/metrics) cirka 12.45–13.15 svensk tid inklusive driftsättning visade 303 anrop, uppskattningsvis 4–50 ms p90 i diagrammets tidsintervall, låg CPU med kort topp runt 5 % och cirka 6–8 % minne per instans på 1 CPU och 2 GB. Avläsning på tjänstenivå. Varken databasens del, kostnad per SSR-vy eller webbläsarens TTFB kan utläsas här.

### Playwright mot produktion, endast publika gästsidor

Tre kalla körningar per vy vid 390 px. Medianer i ms utom enhetslösa CLS och angivna mängder. Alla tabeller är laboratoriemätningar.

| Vy | TTFB | FCP | LCP | CLS | BT* | KiB | JS KiB | Anrop | Heap MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Start | 129 | 932 | 932 | 0,000 | 196 | 952 | 98 | 70 | 3,6 |
| Anonym chatt, intro | 132 | 896 | 896 | 0,000 | 134 | 551 | 101 | 62 | 3,4 |
| Chatt, gäst | 133 | 812 | 812 | 0,001 | 190 | 524 | 143 | 63 | 3,9 |
| Dagbok, gäst | 130 | 836 | 836 | 0,030 | 150 | 615 | 97 | 67 | 3,5 |
| Skriv | 136 | 844 | 844 | 0,000 | 159 | 542 | 93 | 63 | 3,6 |
| Blogg | 160 | 920 | 2304 | 0,003 | 161 | 876 | 84 | 64 | 3,6 |
| Överstimulering | 132 | 932 | 932 | 0,027 | 155 | 1618 | 90 | 67 | 3,4 |
| Kvällsångest, artikel | 130 | 872 | 872 | 0,000 | 163 | 656 | 90 | 67 | 3,4 |
| Kvällsångest, guide | 128 | 936 | 936 | 0,002 | 219 | 744 | 150 | 69 | 3,9 |
| KBT | 132 | 852 | 852 | 0,000 | 165 | 666 | 141 | 68 | 3,7 |
| Depression | 130 | 908 | 908 | 0,014 | 166 | 665 | 141 | 68 | 3,7 |

### Lokal produktionsbuild, kall cache

Tolv observationer per vy, tre vid varje bredd. Sista fyra raderna har syntetisk inloggning. Lokala servervärden inkluderar emulerat nät och mockade databassvar.

| Vy | TTFB | FCP | LCP | CLS | BT* | KiB | JS KiB | Anrop | Heap MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Start | 102 | 640 | 644 | 0,000 | 152 | 979 | 100 | 69 | 3,6 |
| Anonym chatt, intro | 102 | 622 | 622 | 0,005 | 126 | 572 | 103 | 61 | 3,4 |
| Chatt, gäst | 103 | 606 | 606 | 0,001 | 147 | 496 | 104 | 61 | 3,4 |
| Dagbok, gäst | 102 | 590 | 590 | 0,027 | 112 | 564 | 98 | 65 | 3,5 |
| Skriv | 102 | 576 | 576 | 0,000 | 120 | 557 | 95 | 62 | 3,6 |
| Blogg | 102 | 534 | 2730 | 0,002 | 144 | 905 | 86 | 63 | 3,4 |
| Överstimulering | 102 | 598 | 598 | 0,021 | 141 | 1660 | 92 | 66 | 3,4 |
| Kvällsångest, artikel | 102 | 634 | 634 | 0,014 | 116 | 689 | 92 | 66 | 3,4 |
| Kvällsångest, guide | 102 | 602 | 602 | 0,013 | 140 | 775 | 151 | 68 | 3,9 |
| KBT | 102 | 614 | 614 | 0,003 | 121 | 690 | 143 | 67 | 3,6 |
| Depression | 102 | 632 | 632 | 0,006 | 135 | 689 | 143 | 67 | 3,7 |
| Mitt Hem | 102 | 576 | 596 | 0,002 | 150 | 1956 | 100 | 65 | 3,7 |
| Återblick | 102 | 616 | 2856 | 0,029 | 284 | 1783 | 152 | 80 | 5,7 |
| Kvällsstugan | 103 | 630 | 3016 | 0,000 | 178 | 1569 | 138 | 78 | 4,0 |
| Dagbok, konto | 111 | 658 | 2902 | 0,001 | 194 | 761 | 140 | 77 | 3,8 |

### Bredd, återbesök, klientnavigering och interaktion lokalt

Första fyra mätkolumnerna visar kall LCP i ms per bredd. Varm är andra dokumenthämtningen. SPA mäter från programmatisk länk på /kontakt till rätt sökväg och observerad data-smooth-scroll-markör, en approximation av navigering som kan föregå färdiga data och bilder. Samma dokument verifierades. Inga nya dokumentvärden för TTFB, FCP eller LCP vid SPA. Tryck är medianen av längsta Event Timing-händelsen per tryck och två bildrutor är tiden från pointerdown till andra requestAnimationFrame. Tre separata öppningar av menyn per vy, i stugan byte till verandan, efter laddning med 4× CPU-broms. Inget av dessa mått är INP.

| Vy | 320 | 375 | 390 | 430 | Varm ms | Varm KiB | SPA ms | SPA KiB | Tryck ms | Två bildrutor ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Start | 640 | 592 | 640 | 2804 | 388 | 0 | 238 | 2 | 56 | 53 |
| Anonym chatt, intro | 636 | 568 | 620 | 624 | 370 | 0 | 131 | 0 | 48 | 52 |
| Chatt, gäst | 604 | 620 | 636 | 584 | 386 | 2 | 235 | 3 | 48 | 49 |
| Dagbok, gäst | 584 | 588 | 596 | 612 | 368 | 0 | 200 | 2 | 64 | 43 |
| Skriv | 580 | 560 | 636 | 568 | 350 | 0 | 207 | 2 | 56 | 47 |
| Blogg | 2704 | 2732 | 2760 | 2728 | 264 | 0 | 249 | 9 | 64 | 49 |
| Överstimulering | 628 | 604 | 592 | 592 | 430 | 0 | 279 | 20 | 48 | 52 |
| Kvällsångest, artikel | 620 | 596 | 628 | 648 | 360 | 0 | 262 | 13 | 56 | 50 |
| Kvällsångest, guide | 580 | 604 | 620 | 604 | 392 | 0 | 140 | 0 | 56 | 50 |
| KBT | 608 | 604 | 644 | 632 | 392 | 0 | 139 | 0 | 56 | 56 |
| Depression | 652 | 636 | 628 | 616 | 408 | 0 | 129 | 0 | 56 | 51 |
| Mitt Hem | 564 | 580 | 592 | 2016 | 378 | 2 | 238 | 2 | 48 | 51 |
| Återblick | 2860 | 2864 | 2864 | 2836 | 478 | 49 | 300 | 17 | 64 | 54 |
| Kvällsstugan | 640 | 3016 | 3016 | 3828 | 424 | 30 | 263 | 2 | 56 | 59 |
| Dagbok, konto | 2904 | 2920 | 2880 | 2900 | 612 | 2 | 220 | 2 | 48 | 51 |

Ingen horisontell överbredd eller registrerat JS-sidfel i 540 lokala prov. Kall lokal CLS högst 0,066 avrundat. I 132 av 180 programmatiska sidbyten översteg skiftvärdet 0,1, högst 0,390. Samma median 0,289 på elva mål talar för att testa den gemensamma övergången från /kontakt med riktiga tryck och spåra skiftande element. Skriptets click() garanterar ingen nylig användarinteraktion. Värdet kan inkludera utgående sida och ska inte tillskrivas varje mål som ett fältfel.

### Lighthouse 13.8.0 mobil

Tre körningar per vy. Första elva mot produktion som gäst, sista fyra lokalt med syntetiskt konto. Simulerad mobilprofil, RTT 150 ms, 1 638,4 kbit/s och CPU-faktor 4. Medianer och LCP-spann i ms. Alla 45 nådde rätt URL utan rapporterade HTTP-fel i Lighthouse. Skillnader mot Playwright kan bero på nätprofil, viewport, simulering, LCP-element och mätfönster. På Mitt Hem växlade Playwright mellan bild, div och span. Kontrollera element i ny spårning före slutsats om orsaken till Lighthouse-tiden.

| Vy | Poäng | FCP | LCP | TBT | CLS | Speed Index | LCP min | LCP max |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Start | 95 | 977 | 2712 | 73 | 0,000 | 2316 | 1698 | 3351 |
| Anonym chatt, intro | 100 | 1006 | 1006 | 50 | 0,029 | 1790 | 968 | 1212 |
| Chatt, gäst | 100 | 1466 | 1466 | 18 | 0,000 | 1466 | 1342 | 1526 |
| Dagbok, gäst | 100 | 1189 | 1189 | 43 | 0,000 | 1378 | 1156 | 1192 |
| Skriv | 100 | 949 | 949 | 6 | 0,000 | 1319 | 948 | 950 |
| Blogg | 99 | 1242 | 2000 | 64 | 0,001 | 1926 | 1999 | 3126 |
| Överstimulering | 100 | 1326 | 1326 | 26 | 0,027 | 1471 | 1098 | 1369 |
| Kvällsångest, artikel | 100 | 1353 | 1353 | 55 | 0,026 | 2022 | 1095 | 2897 |
| Kvällsångest, guide | 100 | 1348 | 1348 | 47 | 0,002 | 1538 | 1314 | 1353 |
| KBT | 100 | 967 | 967 | 66 | 0,000 | 1634 | 954 | 1166 |
| Depression | 100 | 1210 | 1210 | 59 | 0,001 | 1887 | 1205 | 1240 |
| Mitt Hem | 76 | 904 | 6910 | 12 | 0,000 | 1714 | 6854 | 6921 |
| Återblick | 85 | 903 | 4358 | 51 | 0,000 | 1734 | 4358 | 4363 |
| Kvällsstugan | 83 | 903 | 4732 | 45 | 0,000 | 1317 | 4674 | 4734 |
| Dagbok, konto | 98 | 1929 | 1929 | 14 | 0,000 | 1940 | 1725 | 1940 |

### Metod och begränsningar

- Chromium 159.0.8154.58, Playwright och CDP i WSL, sv-SE, Stockholm, touch, DPR 2, höjd 800 px. CPU 4× långsammare, 100 ms extra latens, 4 Mbit/s ned och 1,2 upp. Tre parallella kontexter och delad dator ger variation. Ny kontext per vy, bredd och upprepning, återanvänd cache för varm laddning. Ingen fysisk äldre telefon.
- Lokalt isolerat SvelteKit-bygge från Git-arkiv med extern testkonfiguration utifrån tests/runtime/metadata-ownership.browser.test.ts. Syntetisk session, tom historik, inga hälsodata- eller AI-samtycken och inga AI-anrop. I Playwright för inloggad dagbok simulerades ett 403-svar för dagens fråga eftersom testservern saknade tjänstekonfiguration. Lighthouse täcker där bara första vyn. Historik med många poster, chatt under samtal och full analys behöver egna syntetiska försök. Inga användarkonton i produktion användes.
- Tredjepart begränsades i labbet, bland annat Ahrefs och Google Tag Manager. Samtyckta tredjepartsskripts merkostnad är okänd. Två publika artikelprov avslutades med väntande favicon. I stugan avbröts bear-sitting.png tre gånger kallt och tre varmt. Byte kan därför underskattas.
- PerformanceObserver registrerade senaste LCP-kandidat och största skiftfönster på upp till 5 s med högst 1 s mellan skift, utan nylig inmatning. Stickprov normalt cirka 1,1 s efter navigeringsmarkör, längre för produktion och tunga vyer. Sena skift kan saknas. BT* summerar tid över 50 ms per lång uppgift från FCP eller SPA-start till provslut. CSV-kolumnen tbt är detta närmevärde. Lighthouse-tabellen har separat TBT.
- CSV har tider i ms, mängder i byte och heap i MiB. CDP-kodade överföringar inklusive protokollkostnader där de rapporteras, JS för .js, requests inkluderar cacheträffar, wire kräver positiv överföring. heap är JSHeapUsedSize vid provslut och cpu är TaskDuration i ms. Varken GPU, batteri eller totalt processminne ingår. max anger längsta uppgift, r upprepning, w bredd, window mätfönster. Inga svarskroppar eller personuppgifter i bilagan.


### Flaskhalsar och berörda filer

**Bilder och typsnitt**

- Startsidan hämtade tio WOFF2, cirka 693 av 952 KiB i produktion. src/app.html förladdar RecursiveT-Regular och static/assets/recursive/fonts.css använder swap. Kartlägg använda vikter före ny förladdning. Stugmotivet på startsidan har redan 800 px WebP, eager och hög prioritet vid cirka 346 CSS-px.
- Mitt Hem hämtade lokalt cirka 1 524 KiB bilddata. bear.png är 1 482 005 byte, 926 px bred och visades runt 86 CSS-px med hög prioritet. bear-sitting.png är 770 330 byte vid cirka 62 px i stugan och 42 i Återblick. Även bear-standing.png på 766 295 byte kan laddas. Följ src/lib/components/home/SignedInHome.svelte, CompanionAvatar.svelte, src/lib/progressCompanion.ts och companionPoseManifest.ts. I stugan hämtades både interiör kring 159 KiB och lazy veranda kring 111 KiB före byte. Kontrollera avbrutna posbyten och upplevd väntan innan verandan senareläggs.
- På /blogg var första kortets bild LCP i alla tolv kalla lokala prov. WebP på cirka 117 KiB och 1 672 px visades kring 354 px med eager och automatisk prioritet. Överstimulering har PNG på 1 030 535 byte, 1 536 px vid cirka 356 px, men ett stycke var LCP i alla tolv lokala prov. Kvällsartikeln har redan en mindre JPEG på cirka 39 KiB. Återanvänd de sju WebP-bredderna 360–1 600 från ADHD-specialfallet i src/lib/components/ArticleImage.svelte. Granska även BlogArticle.svelte och src/routes/blogg/+page.svelte. Reservera proportioner, lazy-ladda nedanför första skärmen och testa hög prioritet enbart för verifierad LCP-bild.
- Inventering av static gav 228 WebP, 221 PNG, tre AVIF och 76 WOFF2. 13 grupper med samma hash motsvarar högst 16 485 940 extra byte på disk bland bilder och typsnitt. Exempel är morgon-fox-sjon.png. 112 stora filer över 500 000 byte saknade bokstavlig filnamnsträff i src. Dynamiska sökvägar och externa länkar måste följas innan något klassas som oanvänt. Inga filer togs bort. Jämför AVIF och WebP med identisk beskärning, avkodningstid och transparens på fysisk mobil.

**JavaScript, server och nät**

- Guiderna KBT och depression hämtade cirka 141 KiB JS i produktion mot 98 på startsidan. Lokalt cirka 473 KiB avkodad JS per guide. src/routes/guider/[pillar]/+page.ts och den underliggande [guide]/+page.ts importerar src/lib/seo-kit/content.ts. En byggd katalogchunk var 250 806 byte, 50 261 med Brotli. Detta är ett tak för just den filen före eventuell ny siddata. V8 såg 673 av 1 308 funktioner oanropade vid start, 652 av 1 330 på KBT och 914 av 2 043 i Återblick under ett tidigt prov runt 1,7 s. Det visar inte död kod. Profilera dynamisk import av icke-kritiska paneler efter SSR och undvik att fördröja samtyckeskontroller.
- Återblick hade högst lokalt BT* och uppgifter upp till 379 ms. Granska loadProgressData i src/routes/framsteg/+page.svelte samt parallell läsning av antal poster, följeslagare, aktivitet och påminnelser följt av synkronisering av världen och relationen i +page.server.ts. Mitt Hem och /api/layout-summary kontrollerar användare och dagboksantal i separata steg. Sammanfattningen hämtar även samtal och oläst. Mät verklig databaslatens separat före ändrad ordning. Behåll ägarskap och session per anrop.
- /chat gjorde två GET till /api/consent/chat-ai/anonymous i samtliga tre publika prov. Granska initial synk och auth-lyssnare i src/lib/components/ChatWindow.svelte kring rad 653–698 och 1015. Verifiera att anropen verkligen överlappar och har samma syfte. Dela endast identiska pågående läsningar inom samma session och version. Testa återkallelse, utloggning och gästbyte.
- Publika GET visade Brotli på HTML och JS. Hashad JS hade public, max-age=31536000, immutable. /blogg hade max-age=300, s-maxage=3600 och stale-while-revalidate=86400. De två björn-PNG:erna, överstimuleringsbilden, fonts.css och kontrollerad Regular WOFF2 saknade uttrycklig Cache-Control. Lång publik cache bör begränsas till versionssatta offentliga resurser.
- **Privata svar.** Lokala autentiserade GET gav 200 utan uttrycklig Cache-Control för /, /dashboard/kvallsstugan, /dagbok/checkin och /api/layout-summary. /framsteg gav 200 med private, no-store. /api/diary/insights och /api/diary/stats-timeline gav 403 med samma skydd. Gäst i produktion fick 303 för stugan och check-in. Det finns inget påvisat dataläckage i provet. Kontrollera src/hooks.server.ts och berörda routes för HTML, __data.json, API, fel och omdirigeringar. Verifiera också på driftsatt miljö med isolerade testkonton innan cache ändras.

**Världen och minne**

- src/lib/motionAwareness.svelte.ts, src/lib/components/world/AmbientWorld.svelte, WaterLayer, LeafLayer och CompanionVisitor samverkar med src/lib/worldScene.ts och world/ambientEvents.ts. Granska vatten, moln, måne och dygnstid, vegetation, väderpartiklar och djurbesök tillsammans med src/lib/components/CompanionPose.svelte kring rad 323–344 samt framsteg och dashboard/kvallsstugan i src/routes. Vinterprov täcker inte varje årstid, väder, pose eller besök.
- Synlig Återblick och stuga hade 24 respektive 9 aktiva animationer. Under fyra sekunder syntes noll DOM-mutationer i observerad scen och cirka 76 respektive 11 ms TaskDuration. I separat 390 × 440-prov låg scenerna helt utanför vyn vid y 444–647 respektive −611 till −404. Fortfarande rapporterades 24 och 9 aktiva animationer. Detta mäter tillstånd, inte faktisk GPU-belastning.
- Flikbyte i headless gav ingen tillförlitlig dold flik. Simulerat visibilitychange och dolt dokument under 63 s lämnade 6 respektive 1 animationer igång, bland annat ljus, trädkrona, andning och ringar. 140 anrop av 900 ms-timers per vy och två respektive en minutintervallkörning. Vid återkomst återgick antalen till 24 och 9. Minskad rörelse gav noll aktiva animationer men 8–10 timeranrop på fyra sekunder. Bekräfta i verklig bakgrund med webbläsarens egen strypning.
- Sju klientvarv Återblick → stugan → Mitt Hem med framtvingad skräpinsamling gav 4 746 → 5 496 KiB JS-heap, 1 466 → 1 496 noder och stabilt 64 lyssnare. Fem extra noder per varv motiverar 30–50 varv med heapjämförelse och kontroll av bortkopplade noder. Minnesläcka är inte fastställd. 61 av 61 befintliga tester för AmbientWorld, LeafLayer och worldScene passerade i isolerad kopia. Ingen fullständig testsvit eller typkontroll i denna dokumentationsetapp.

### Prioriterade separata PR-förslag

| Ordning | Ändring och förväntad nytta | Risk och godkännandekontroll |
| --- | --- | --- |
| 0 | Säkerställ private, no-store på personliga svar innan cachearbete. | Hög konsekvens vid fel. Prova gäst, konto A/B, återkallelse och bakåtnavigering. Behåll offentlig bloggcache där svaret är gemensamt. |
| 1 | Responsiva följeslagarbilder, först björnen. Störst identifierad minskningspotential i privata vyer. | Kontrollera skärpa, alfa, ögon, poser, rörelser och reservbild vid DPR 1–3. Jämför byte, avbrott och LCP. |
| 2 | Begränsa tidiga fontvikter och versionssätt publika filer. Lägre startkostnad på många sidor. | Testa åäö, zoom, radbrytning, vikt och CLS med tom och varm cache. |
| 3 | Responsiva bloggkort och artikelbilder. Mindre trafik och möjlig tidigare blogg-LCP. | Kontrollera bildval, mått, metadata, canonical och visuell likhet. Behåll etablerade URL:er. |
| 4 | Pausa endast osynliga effekter och onödiga timers. Lägre bakgrundsarbete. | Återuppta enligt verklig klocka utan ikappspelning. Testa dygnsskifte, årstider, djur, vatten, veranda och minskad rörelse. |
| 5 | Skicka bara aktuell guidedata och mät hydrering. | Jämför total JS plus HTML och siddata, JSON-LD, interna länkar, klientbyte och direktbesök. |
| 6 | Utred dubbla läsningar och SSR i separata ändringar per flöde. | Inga delade privata cacheposter. Verifiera samtycke, synkronisering och korrekt tomt eller felaktigt svar. |

Upprepa samma profiler före och efter varje förslag. Kontrollera särskilt fysisk Android, tangentbord och fokus, riktiga tryck från flera sidor, skiftkällor, längre chatt och syntetisk historik. Mät LCP-element, långa uppgifter, bildrutor och minnesstabilitet. Följ fältvärden när underlag finns. Ingen ny spårning krävs.

### Lokal uppföljning av F6.0 och F6.1 den 14 december

Två separata arbetskopior från d07fa4bd. Ingen produktionsverifiering av ändringarna. Båda klarade npm run check och Vite-bygge med isolerad testinloggning.

- F6.0 på codex/f6-private-cache. 57 riktade tester godkända. Nio lokala autentiserade GET gav private, no-store för startsida och siddata, stuga och siddata, dagboksincheckning, layout-summary, Återblick, blogg och bloggens siddata. Gästens två 303-svar skyddades och bloggens gästcache behölls. Även roten för gäster och samtliga API-rutter omfattas av no-store. Verifiera cachebeteende via proxy efter godkänd driftsättning.
- F6.1 på codex/f6-bear. 234 riktade tester godkända. 15 PNG-varianter på totalt 2 124 680 byte för porträtt och fyra poser. Originalen finns kvar. 30 Chromium-besök med syntetiskt konto och minskad rörelse, före och efter vid 320, 375, 390, 430 och 1 280 px, gav inga registrerade JS-fel. Jämförelsebygget med originalbilder hade F6.0:s första cacheändring. Vid 390 px och DPR 2 hämtades 167 482 mot tidigare 1 482 005 byte i Mitt Hem, 61 753 mot 770 330 i Återblick och 245 551 mot 770 330 i stugan. Endast bildens kodade storlek i dessa prov. Poser kan växla mellan besök. Kontrollera ögon, rörelse och skärpa manuellt på fysisk mobil före utrullning. Ny LCP-effekt ännu inte fastställd.

## Historisk granskning 2026-12-06

Granskning 2026-12-06. Branch `codex/f6-image-optimization` från `8c282d5d2f68ef265a3ae056cd2834b6c689e203`. [F5 #198](https://github.com/YouTubeRobski87/mittpsyke/pull/198) var mergad och [CI 47699335061](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47699335061) hade passerat på samma revision innan implementationen började.

## Bekräftat fynd och grundorsak

CMS-fältet `image` innehåller en originaladress som användes direkt både i bloggkortet och som artikelns huvudbild. Webbläsaren hämtade därför samma PNG på **1 913 110 byte**, 1 672 × 941 pixlar, oavsett bildruta eller pixeltäthet. Korten angav 400 × 220 i HTML, medan CSS satte 180 pixlars höjd och lät rutnätet bestämma bredden. I Chromium på aktuell main mätte ADHD-kortet 354 × 180, 348 × 180, 309 × 180 och 315 × 180 vid respektive 390, 768, 1024 och 1920 pixlars viewport. Både kort och huvudbild saknade responsiva kandidater. Kortets lazy loading kunde också tillämpas på den första bilden som faktiskt blev listans LCP.

## Inventering

- **CMS och Soro.** 105 bildfält i Markdown-katalogen pekade på 104 unika lokala uppladdningar. Samtliga öppnades för metadata med befintliga Sharp. 71 bildfält pekade på Soro-importens WebP-katalog. Även dessa bilder saknar breddvarianter i artikelvyerna. Exemplet `30-och-40-arsaldern.webp` är 1 536 × 1 024 och 103 308 byte.
- **Bloggindex.** Paginering och CSS-rutnät är gemensamma för CMS-artiklar och utvalda sidor. Före F6 användes originaladressen för varje kort oavsett bredd. Dekorativ tom alt-text är avsiktlig eftersom kortets rubrik ger länken dess namn.
- **Ämnessidor och relaterade artiklar.** Båda använder textlänkar i de berörda vyerna. Här finns inga artikelkortsbilder att konvertera.
- **Startsida.** Startsidan har inga artikelkortsbilder i de här renderingsvägarna. Scenbilderna och `CabinProof` använder redan WebP och storlekskandidater. Chromium mätte `CabinProof` som LCP vid båda testbredderna. Startsidans scener ligger utanför F6.
- **Befintliga verktyg.** Repo har Sharp och använder lokala filer med `srcset` i scenkomponenter. Artikelvyerna använde separata `img`-element. F6 använder samma princip med lokala filer och native bildval i en delad artikelkomponent.

### Tio största potentiella överföringar i artikelkatalogen

Rangordnat efter byte i originalet. Listan visar kostnad per resurs vid kall hämtning. Samtliga fick samma original i kort och huvudbild före F6. Vilka kort som hämtas vid sidstart beror på paginering, viewport och lazy loading.

| Original i `static/uploads/` | Bildmått | Byte |
| --- | ---: | ---: |
| `samsjuklighetsreformen.png` | 1536 × 1024 | 2 768 873 |
| `hogkanslig.png` | 1536 × 1024 | 2 333 537 |
| `man-och-kvinna.png` | 1536 × 1024 | 2 248 196 |
| `psykvarden-1.png` | 1536 × 1024 | 2 148 079 |
| `articles/vad-hander-i-hjarnan-nar-du-kanner-angest.png` | 1672 × 941 | 2 025 468 |
| `chatgpt-image-16-juli-2026-014047-2.png` | 1536 × 1024 | 1 924 679 |
| `ADHD-lakemedel-och-minskad-dodlighet.png` | 1672 × 941 | 1 913 110 |
| `empati-styrka-och-belastning.png` | 1536 × 1024 | 1 387 190 |
| `aterhamtning-efter-manga-intryck.png` | 1536 × 1024 | 1 307 722 |
| `introvert-eller-blyg.png` | 1536 × 1024 | 1 198 921 |

## Implementation och bildkvalitet

- `src/lib/components/ArticleImage.svelte` väljer responsiva kandidater för den utpekade originaladressen. `picture` använder WebP där det stöds. Originalets `img src` finns kvar som fallback och för direktlänkar. CMS, Open Graph, strukturerad data och canonical använder sina befintliga adresser. Okända bilder behåller sin fungerande källa.
- `src/routes/blogg/+page.svelte` använder eager loading för första kortbilden och för den optimerade bilden när den ligger i de tre första korten. Övriga kortbilder använder lazy loading. `sizes` följer CSS-rutnätet och stöder även `auto` för lazy laddade kandidater. Den dekorativa alt-texten och kortets höjd och beskärning bevaras.
- `src/routes/blogg/amne/[collection]/[slug]/+page.svelte` och `src/routes/blogg/[slug]/+page.svelte` använder samma komponent med eager loading för huvudbilden och `sizes` som följer artikelbredden. Originalets proportioner reserveras med `width` och `height` när det finns varianter. Komponentens bilder använder asynkron avkodning.
- `static/uploads/article-variants/adhd-lakemedel-och-minskad-dodlighet-*.webp` innehåller sju lokala varianter från samma källa. Sharp användes med breddstyrd skalning, WebP-kvalitet 88, effort 6 och smart subsampling.
- `src/lib/components/ArticleImage.test.ts` verifierar fallback, alt, attribut, filformat, dimensioner, alfakanal och besparingsgräns.
- Den levande världen, scenlager, animationer, startsidans grafik, CMS-innehåll, AI, databaskod och autentisering ligger utanför ändringarna. Inget nytt bildberoende.

AVIF provkodades i 768 pixlar med kvalitet 65 till 31 581 byte. Motsvarande WebP-prov blev 51 904 byte. WebP valdes eftersom formatet klarar målet med marginal och den visuella kontrollen kunde göras på en enda kandidatuppsättning.

| WebP-bredd | Höjd | Byte | Mindre än original |
| ---: | ---: | ---: | ---: |
| 360 | 203 | 18 932 | 99,0 % |
| 480 | 270 | 28 152 | 98,5 % |
| 640 | 360 | 41 154 | 97,8 % |
| 800 | 450 | 55 198 | 97,1 % |
| 1024 | 576 | 75 620 | 96,0 % |
| 1280 | 720 | 99 070 | 94,8 % |
| 1600 | 900 | 128 082 | 93,3 % |

Jag jämförde browserbilder av kort och artikel på 390 och 1920 px. Motiv, utsnitt, färgton och rundade hörn bevarades. På 1× är den finaste texten i motivet något mjukare i det minsta WebP-utförandet. Inga synliga blockartefakter eller färgskiftningar vid faktisk visningsstorlek. Originalet är opakt och varianterna behåller det. Kortets geometri är identisk. Artikelvarianten kan avrundas en pixel annorlunda i höjd när källmåtten avrundas.

## Mätning i Chromium

Labdata från lokala produktionsbyggen med Node-adaptern. Chrome 158.0.8127.108, 900 px höjd, kall webbläsarkontext per navigering, ingen nätverks- eller CPU-strypning, reducerad rörelse, externa anrop blockerade och samma lokala testmiljö för båda varianterna. LCP och CLS lästes med PerformanceObserver före scroll och tangentbordsinteraktion. Tabellen visar en körning per kombination. Små skillnader i LCP kan bero på mätvariation.

Total överföring är summan av bildresursernas HTTP-transferSize inklusive overhead vid sidstart. Antal avser samma resursurval. Kandidatkolumnen visar vald WebP-fil och dess svarsbody, kontrollerad även efter scroll till bilden. Före F6 var kandidaten alltid originalets PNG på 1 913 110 byte.

ADHD-kortet blev LCP vid 1024 px och laddas därför direkt när det ligger bland de tre första korten. Det första kortet var LCP vid övriga testbredder. På artikelsidan var ingressen LCP vid 390 px och bilden vid de bredare vyerna.

ADHD-kortets överförda bilddata minskade med 97,1–99,0 procent i testmatrisen. Hela bloggindexets bildöverföring minskade med 73,3–86,8 procent. Antalet bildanrop var detsamma. Tabellen visar före → efter för sidans överföring, bildanrop, LCP och CLS.

| Sida | Viewport / DPR | WebP / bildbyte | Bildöverföring, byte | Bildanrop | LCP, ms | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bloggindex | 390 / 1× | 360w / 18 932 | 2 182 601 → 288 423 | 6 → 6 | 264 → 212 | 0,0000 → 0,0003 |
| Bloggindex | 390 / 2× | 800w / 55 198 | 2 182 601 → 324 689 | 6 → 6 | 256 → 264 | 0,0003 → 0,0000 |
| Bloggindex | 768 / 1× | 360w / 18 932 | 2 421 399 → 527 221 | 11 → 11 | 212 → 204 | 0,0001 → 0,0001 |
| Bloggindex | 768 / 2× | 800w / 55 198 | 2 421 399 → 563 487 | 11 → 11 | 220 → 268 | 0,0001 → 0,0000 |
| Bloggindex | 1024 / 1× | 360w / 18 932 | 2 554 957 → 660 779 | 13 → 13 | 312 → 212 | 0,0000 → 0,0014 |
| Bloggindex | 1024 / 2× | 640w / 41 154 | 2 554 957 → 683 001 | 13 → 13 | 268 → 268 | 0,0014 → 0,0000 |
| Bloggindex | 1920 / 1× | 360w / 18 932 | 2 554 957 → 660 779 | 13 → 13 | 292 → 204 | 0,0004 → 0,0004 |
| Bloggindex | 1920 / 2× | 640w / 41 154 | 2 554 957 → 683 001 | 13 → 13 | 276 → 300 | 0,0003 → 0,0000 |
| ADHD-artikel | 390 / 1× | 360w / 18 932 | 1 913 939 → 19 761 | 2 → 2 | 272 → 260 | 0,0001 → 0,0001 |
| ADHD-artikel | 390 / 2× | 800w / 55 198 | 1 913 939 → 56 027 | 2 → 2 | 212 → 232 | 0,0001 → 0,0001 |
| ADHD-artikel | 768 / 1× | 800w / 55 198 | 1 913 939 → 56 027 | 2 → 2 | 220 → 196 | 0,0025 → 0,0025 |
| ADHD-artikel | 768 / 2× | 1600w / 128 082 | 1 913 939 → 128 911 | 2 → 2 | 272 → 196 | 0,0000 → 0,0025 |
| ADHD-artikel | 1024 / 1× | 800w / 55 198 | 1 913 939 → 56 027 | 2 → 2 | 212 → 224 | 0,0026 → 0,0026 |
| ADHD-artikel | 1024 / 2× | 1600w / 128 082 | 1 913 939 → 128 911 | 2 → 2 | 304 → 212 | 0,0000 → 0,0019 |
| ADHD-artikel | 1920 / 1× | 800w / 55 198 | 1 913 939 → 56 027 | 2 → 2 | 232 → 236 | 0,0008 → 0,0005 |
| ADHD-artikel | 1920 / 2× | 1600w / 128 082 | 1 913 939 → 128 911 | 2 → 2 | 228 → 212 | 0,0005 → 0,0005 |

| Kontrollyta, DPR 1× | Viewport | Bildöverföring, byte | Bildanrop | LCP, ms | CLS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Startsida | 390 | 130 197 → 130 197 | 3 → 3 | 572 → 568 | 0,0001 → 0,0001 |
| Startsida | 1920 | 202 709 → 202 709 | 3 → 3 | 240 → 284 | 0,0007 → 0,0007 |
| Medicin och hälsa | 390 | 529 → 529 | 1 → 1 | 164 → 164 | 0,0001 → 0,0001 |
| Medicin och hälsa | 1920 | 529 → 529 | 1 → 1 | 156 → 160 | 0,0004 → 0,0004 |
| Soro-artikel | 390 | 104 137 → 104 137 | 2 → 2 | 1 908 → 1 992 | 0,0970 → 0,0967 |
| Soro-artikel | 1920 | 104 137 → 104 137 | 2 → 2 | 216 → 200 | 0,0076 → 0,0074 |

Mätningen innehåller inga fältdata från CrUX eller verkliga besök. Den lokala Soro-kontrollen på mobil kan ha en sen LCP och mätbar layoutförskjutning redan före F6.

## Regression och verifiering

- Chromium verifierade renderad bild, hämtad kandidat, bevarad alt-text, kortets länk, Tab-fokus och horisontell layout. Originalets bildadress och samtliga sju nya kandidater svarade med HTTP 200 och rätt bildtyp.
- Jämförelse av lokala produktionsbyggen gav identisk sitemap med 270 unika URL:er och matchande canonical, titel, beskrivning, Open Graph och Twitter-metadata för 125 sidkontroller. 106 lokala bildadresser i baseline och 113 i F6 svarade med HTTP 200 och en bildtyp, inklusive Open Graph-adresserna.
- Riktade enhetstester för bildkomponenten, ADHD-routen, CMS-publicering, Soro och sitemap passerade (112 tester). Befintliga Chromium-tester för artikellayout, CMS-rendering och F5:s metadata passerade (43 tester).
- Typkontroll och `git diff --check` passerade. Vites produktionsbygge inklusive Node-adaptern passerade på både ren main och F6 med `npm --ignore-scripts run build`.
- Ordinarie `npm run build` stoppade i prebuild. Schemasviten gav `SyntaxError: Invalid or unexpected token` även på ren main med identiskt källträd. Ett sitemap-test nådde sin femsekundersgräns i den parallella helsviten och passerade isolerat på båda revisionerna. Inga ändringar gjordes i schema eller testkonfiguration.
- Den första granskningen levererades lokalt. Ingen merge eller driftsättning ingår i F6-granskningen.

## Kvarstående förbättringsmöjligheter

- Prioritera återstående stora PNG-filer i tabellen efter faktisk trafik och deras byte i kortlistan. Behåll originalens URL:er och granska varje motiv separat.
- Samla in dimensioner för fler befintliga CMS-bilder och kontrollera responsiva kandidater för de mest besökta Soro-artiklarna. Bilder i artikelbrödtext behöver egen inventering av dimensioner och layout.
- Aktivera en separat bedömning av verkliga Core Web Vitals efter en godkänd publicering. Lokala LCP- och CLS-värden beskriver endast testkörningen.

## Generera och underhåll bildvarianter

Gör detta när en lokal artikelbild är tillräckligt stor eller ofta hämtas i kort. Publicera CMS-artikeln med originalets URL även om varianterna kommer senare. Komponenten använder då originalet direkt i både kort och artikel.

Kör från reporoten med projektets Node-version och installerade beroenden. Exemplet nedan återskapar F6-filerna med befintliga Sharp.

```powershell
@'
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const source = 'static/uploads/ADHD-lakemedel-och-minskad-dodlighet.png';
const folder = 'static/uploads/article-variants';
const name = 'adhd-lakemedel-och-minskad-dodlighet';
const widths = [360, 480, 640, 800, 1024, 1280, 1600];

const metadata = await sharp(source).metadata();
console.log({ width: metadata.width, height: metadata.height, hasAlpha: metadata.hasAlpha });

await mkdir(folder, { recursive: true });
for (const width of widths) {
  const output = await sharp(source)
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 88, effort: 6, smartSubsample: true })
    .toFile(folder + '/' + name + '-' + width + '.webp');
  console.log(output.width, output.height, output.size);
}
'@ | node --input-type=module
```

- Välj bredder utifrån bildrutorna i kort och artikel vid olika pixeltäthet. Ta bort bredder över originalets mått och kontrollera att varje bredd i `srcset` stämmer med filens faktiska bredd. Kontrollera EXIF-orientering, färgprofil och alfa på nya original innan kodning.
- Registrera originalets exakta URL, faktiska dimensioner och variantbredder i `src/lib/components/ArticleImage.svelte`. Lägg till WebP-filerna och uppdatera bildtestet i samma ändring. Behåll originalfilen och dess URL i CMS och Open Graph.
- Använd ett nytt filprefix vid en motivändring eller om varianterna behöver ersättas efter publicering. Granska den nya uppsättningen i mobil och desktop, kör bildtestet och kontrollera att varje kandidat hamnar under `build/client/uploads/article-variants/` och att webbläsaren hämtar en kandidat per bild.

## Slutkontroll inför pull request

Alla sju WebP-filer i produktionspaketet matchade källfilerna med SHA-256 och upptar tillsammans 446 208 byte. Vid 16 kalla Chromium-navigeringar hämtades exakt en ADHD-bild per sida och ingen parallell PNG-fallback. Original, äldre adresser och lokala Open Graph-bilder svarade med HTTP 200. Ett enhetstest täcker en ny CMS-adress utan varianter. Produktionsbyggenas metadata och webbplatskartans 270 URL:er matchade ren main.
