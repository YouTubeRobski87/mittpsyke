# F6 – Bildoptimering och laddningsprestanda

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
