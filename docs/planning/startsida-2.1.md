# Startsidan 2.1 – lokal visuell prototyp

**Status 2026-12-28:** prototyp på `design/startsida-2.1`, baserad på `origin/main` `caadcb1249c25f0d042e50b741618fe71957fae4`. Robban har granskat det visuella underlaget och godkänt PR, merge och manuell driftsättning efter grön CI. Produktionsverifiering återstår.

## Mandat och beslut

Produktspecifikationen `docs/MITTPSYKE-2027-PRODUKTSPECIFIKATION.md` §14 fryser större designändringar. Undantaget i §16 gäller Startsidan 2.0. Robban godkände därför uttryckligen i denna arbetsomgång ett **nytt, avgränsat undantag** för en lokal prototyp av den publika Startsidan 2.1 samt rättning av kalenderpåståendet på `/dagbok`. Detta är inget godkännande för commit, push, merge eller driftsättning.

PR #308 (`24792575`) beslutade att skriv- och chattknappen skulle vara likvärdiga. **Godkänt ersättningsbeslut för gäster:** skrivknappen är primär, ”Upptäck MittPsyke” är sekundär och chatten presenteras i den befintliga produktdemonstrationen. Inloggades hero från #309/#310 behåller två likvärdiga vägar och samma uppgifter om kontots lagring. #309 (`aa9da727`) och #310 (`0ab4f4ce`) är mergade i den använda `main`.

## Visuell riktning och genomförande

Konceptbilden `MittPsyke_ Ditt personliga reflektionsrum.png` användes för kompositionen: text till vänster, dagboksexempel som huvudmotiv, tydlig knapphierarki och fyra produktvärden direkt efter heron. Den exakta bildens textinnehåll från uppdraget används i den publika heron. Dagbokskortet är märkt ”Fiktivt exempel” och använder samma handskrivna exempeldata som Startsidan 2.0.

Följande avvikelser är avsiktliga och behöver Robbans visuella bedömning:

- **Ingen naturfotografi eller laptopbild.** En marinblå CSS-skymning och ett lätt dagbokskort ger atmosfär utan extra bildfil, överföring eller risk för svag textkontrast. Kortet antyder en skärm men reproducerar inte konceptbildens dator.
- **Befintlig Recursive-typografi och nuvarande logotyp/header används.** Konceptbildens stora seriftypsnitt och logotyp är inte införda eftersom uppdraget säger att projektets typografi och logotyp ska bevaras.
- **Kort text om lokal lagring står kvar vid skrivknappen.** Den är relevant när en gäst börjar skriva. Den längre, upprepade lagringstexten togs bort från den dekorativa heroförhandsvisningen; den finns fortfarande i produktdemonstrationen och dagboken.
- Fyra värden är i fyra kolumner på desktop, två på mobil. Den övriga sektionsordningen från 2.0, rekommendationer, sidfot och stödvägar är kvar.

Sekundärknappen går till `#upptack-mittpsyke` på samma startsida. Där visas Dagbok först på mobil; Chatt väljs frivilligt. Chattens synliga panel har fortfarande text om att det är AI, att svar kan bli fel, överföring till OpenAI, separat samtycke, gästhistorik och länk till integritetspolicyn före länken till `/chat`. Chatten i sig är oförändrad.

## Bilder för visuell granskning

Alla bilder är tagna från lokal utvecklingsserver med syntetiska Supabase-miljövärden. De visar ingen verklig användardata. Fullsidesskärmbilderna omfattar även den oförändrade nedre delen av Startsidan 2.0.

| Bredd | Fullsida | Uppmätt sidhöjd |
| --- | --- | ---: |
| 320 px | [Öppna bilden](startsida-2.1/gast-320.jpg) | 9 568 px |
| 390 px | [Öppna bilden](startsida-2.1/gast-390.jpg) | 8 495 px |
| 768 px | [Öppna bilden](startsida-2.1/gast-768.jpg) | 6 017 px |
| 1440 px | [Öppna bilden](startsida-2.1/gast-1440.jpg) | 5 898 px |

Närbild: [hero på desktop 1440 px](startsida-2.1/hero-1440.jpg).

![Startsidan 2.1, desktop 1440 px](startsida-2.1/gast-1440.jpg)

![Startsidan 2.1, mobil 390 px](startsida-2.1/gast-390.jpg)

## Kompletterande P1-rättning

`/dagbok` påstod tidigare att användaren kunde ”Hitta med kalendern”. Den inloggade dagboken visar i dag daterade inlägg i en lista, nyaste först, med äldre inlägg som går att hämta. Texten är nu **”Se när du skrev”** och **”Sparade inlägg visas med datum, från nyaste till äldre.”** Ingen kalender har återinförts. Detta är den verifierade rättningen från `docs/planning/produktgranskning-2026-12-28.md`.

## Ändrade filer

| Fil | Ändring |
| --- | --- |
| `src/routes/+page.svelte` | Gästens hero och fyra värden; befintlig inloggad hero bevarad. |
| `src/lib/components/home/HomeProductDemo.svelte` | Ankarmål för sekundärknappen. |
| `src/lib/dataflow-copy.ts` | Kort, verifierad formulering om gästens lokala utkast återanvänds i heron. |
| `src/routes/dagbok/+page.svelte` | Kalenderlöftet ersatt med beskrivning av befintlig datumlista. |
| `src/routes/home-public-hero.test.ts`, `home-p2-structure.test.ts`, `home-signed-in-copy.test.ts`, `trust-pages.test.ts`, `src/routes/dagbok/public-copy.test.ts` | Riktade produkt-, data- och strukturkontroller uppdaterade och skärpta för nytt beslut. |
| `tests/runtime/diary-draft-protection.browser.test.ts` | Befintlig gästtest följer nya vägen via ”Upptäck MittPsyke” och kontroll av AI-information före chattlänken. |
| `scripts/check-schema.mjs` | Sökvägar normaliseras på Windows så SQL-testfixturer inte misstas för produktionsschema. Shebang tas bort; skriptet anropas med `node`. |
| `src/routes/dashboard/min-sida.test.ts` | Normaliserar radslut innan oförändrad textassertion. |
| `src/routes/sitemap.xml/sitemap.test.ts` | Ger XML-kontrollen samma realistiska tidsgräns som filens andra stora sitemaptest. |

## Verifiering

- Lokala Chromium-kontroller vid **320, 390, 768 och 1440 px**: HTTP 200, korrekt H1, ingen observerad JavaScript-exception eller horisontell överströmning. Herons skrivknapp öppnade `/dagbok?action=new` med skrivfält. Sekundärknappen satte korrekt ankare och produktdelen hamnade cirka 80 px under överkanten. Chattpanelen kunde väljas på mobil, innehöll OpenAI-information och en länk till `/chat`.
- Skrivknappen fick en synlig 2 px fokusring med tangentbordsfokus. Beräknad kontrast mellan knapptext `#0e1826` och knappbakgrund `#7db4e8` är cirka **8,1:1**. Färgernas övriga kontraster och skärmläsarupplevelsen behöver fortfarande manuell slutkontroll.
- `npm run check`: **0 fel, 0 varningar**.
- Sex riktade Vitest-filer efter ändring: **47 av 47 tester gröna**.
- `npm run test:unit`: **249 godkända testfiler, 2 överhoppade; 3 005 godkända tester, 18 överhoppade**. De tre tidigare felande filerna reproducerades först på ren `origin/main`, rättades sedan utan att assertions togs bort: Vites inläsning av schemaskriptets shebang, Windows-separatorer i schemasökvägar, Windows-radslut i en textassertion och en för kort sitemapgräns.
- `npm run build`: **godkänd**, inklusive full `prebuild`-svit och SvelteKit adapter-node.
- `tests/runtime/diary-draft-protection.browser.test.ts`: **7 av 7 godkända i lokal Chromium**. Fixturens temporära mapp lades på samma enhet som repot på Windows; annars genererade SvelteKit ogiltiga importsökvägar (`./E:/...`). Testet väntar på att den publika sidan har laddat klientresurserna innan det klickar på chattfliken och kräver sedan att panelen blir synlig. Samma beteendekontroller finns kvar.

## Nästa beslutspunkt

Robban har godkänt den visuella riktningen. Före merge krävs grön obligatorisk GitHub CI; efter manuell Render-driftsättning verifieras den faktiska gästsidan, dagbokslänken, upptäcktsankaret, chattens AI-information, inloggad hero och att akutstöd fungerar. Ingen databas, befintlig URL eller analyskonfiguration ändras i detta arbete.
