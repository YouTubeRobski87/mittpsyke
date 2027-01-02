# Genomförandeplan: tillgängligt sidhuvud vid textförstoring

Ärende: [#320](https://github.com/YouTubeRobski87/mittpsyke/issues/320), **P1**
Skriven: 2027-01-02
Status: **plan, inte påbörjad.** Implementationen kräver separat godkännande.

## Varför

Vid 200 % textförstoring växer sidhuvudet förbi skärmens kant på varje bredd som mätts, från 320 till 1280 px. Två följder är allvarliga nog att göra ärendet till P1:

- Vid 1280 px är **37 px** av Akut hjälp-knappen synlig före horisontell rullning, av knappens 241. Det är under kravet på 44 px.
- Vid 320 och 390 px ligger logotypen över knappens vänstra del. Ett tryck där går till `/` i stället för att öppna akuthjälpen.

Felet finns även i föregående driftsatta version `98f369c7`, med identiska mätvärden, så det är inte infört av PR #318.

## Utgångsläge, uppmätt

| Vy | Text | Dokument | Vy | Rullning | Akut hjälp synlig |
|---|---|---|---|---|---|
| 320 | 100 % | 321 | 321 | Nej | Hela |
| 320 | 200 % | 420 | 321 | 99 px | 175 px, vänstra 53 täckta |
| 390 | 200 % | 485 | 391 | 94 px | 175 px, vänstra delen täckt |
| 1280 | 100 % | 1265 | 1265 | Nej | 130 px |
| 1280 | 200 % | 1939 | 1265 | 674 px | **37 px** |

Vid 1280 px och 200 % text ligger samtliga 25 element som går utanför vyn i `header`. Mobilmenyns knapp ligger vid 320 px och 200 % text på x 333–401, alltså helt utanför vyns 321.

## Berörda filer

| Fil | Roll |
|---|---|
| `src/routes/+layout.svelte` | Sidhuvudet: `brand-wordmark`, navigationsraden, `resources-dropdown-menu`, `mobile-menu-anchor`, `mobile-menu-button`. Huvudkällan |
| `src/lib/components/AkutHjalpPanel.svelte` | `akut-button` och panelen den öppnar |
| `src/lib/components/AuthPageHeader.svelte`, `src/app.css` | `auth-hero`, den utloggade hjälten |
| `src/lib/components/CompanionAvatar.svelte` | `companion-avatar`, `companion-portrait-photo` |

## Acceptanskriterier

Varje kriterium är skrivet så att det går att mäta, och varje mätning hör ihop med ett test i avsnittet om regressionstester.

1. **Ingen horisontell dokumentrullning orsakad av sidhuvudet.** `document.documentElement.scrollWidth <= clientWidth + 1` i hela testmatrisen. Om rullning ändå uppstår ska inget av de element som orsakar den ligga i `header`.
2. **Akut hjälp helt synlig.** Knappens `getBoundingClientRect()` ligger i sin helhet innanför vyn: `left >= 0` och `right <= clientWidth`, utan horisontell rullning.
3. **Minst 44 × 44 px faktiskt användbar tryckyta.** Inte den nominella storleken: den yta som både är synlig före rullning och träffar knappen. Mäts genom att träffprova med `elementFromPoint` i ett rutnät över knappen och räkna den sammanhängande ytan där träffen blir knappen själv. Kravet är MittPsykes eget, strängare än WCAG 2.5.5 på nivå AA.
4. **Ingen del av knappen navigerar till startsidan.** Varje punkt i rutnätet över knappens synliga yta träffar knappen eller dess barn — aldrig ett element vars närmaste `a` har `href="/"`.
5. **Mobilmenyn och huvudnavigationen fullt åtkomliga.** Menyknappen ligger innanför vyn, går att öppna, och varje länk i den öppnade menyn är synlig och träffbar utan horisontell rullning.
6. **Både inloggat och utloggat tillstånd.** Sidhuvudet skiljer sig mellan lägena, så båda mäts.
7. **100 % och 200 % textstorlek vid 320, 390, 768, 1024, 1280 och 1440 px.**
8. **WCAG 1.4.10 verifieras separat med riktig 400 % webbläsarzoom.** Se metodavsnittet nedan — det är inte samma sak som att emulera en smal vy.
9. **Tangentbord.** Fokusordningen följer den visuella ordningen genom sidhuvudet, varje interaktivt element har synlig fokusmarkering, Escape stänger den öppnade menyn och panelen, och fokus återgår till det element som öppnade dem.
10. **Befintlig design bevaras** där den inte orsakar tillgänglighetsproblemet. Färger, typografi och formspråk ändras inte. Det som får ändras är layoutens beteende när utrymmet tar slut.

## Testmatris

Sex bredder × två textstorlekar × två inloggningstillstånd = **24 kombinationer**, var och en prövad mot kriterium 1–5.

| | 320 | 390 | 768 | 1024 | 1280 | 1440 |
|---|---|---|---|---|---|---|
| 100 %, utloggad | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 200 %, utloggad | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 100 %, inloggad | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 200 %, inloggad | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

200 % sätts som `document.documentElement.style.fontSize = '34px'`, eftersom appens rot är 17 px (`src/app.css:133`). Det emulerar textförstoring, inte sidzoom.

Därtill kriterium 9 på 320 och 1280 px i båda inloggningstillstånden, och kriterium 8 som eget prov.

## Metod: 1.4.4 och 1.4.10 är inte samma mätning

Det här är den punkt där det är lättast att lura sig själv, så den ska göras rätt från början.

**WCAG 1.4.4 Textstorlek** gäller när bara texten förstoras och vyn är oförändrad. Det är den mätning som redan är gjord, och den är underkänd. Den emuleras korrekt med `fontSize` på rotelementet.

**WCAG 1.4.10 Omflöde** gäller innehåll vid en bredd motsvarande 320 CSS-pixlar, vilket i praktiken nås genom att zooma en 1280 px-vy till 400 %. Här finns en fallgrop värd att skriva ner: **webbläsarzoom skalar hela layouten, så 400 % zoom på 1280 px ger en layoutvy på 320 CSS-pixlar.** Att emulera en 320 px bred vy med normal text ger därför samma layout — skillnaden ligger i rastrering och enhetspixelkvot, inte i vad CSS ser. Det betyder två saker:

1. Den automatiserade delen av 1.4.10 kan göras genom att emulera 320 px bredd vid normal textstorlek. Den mätningen är redan gjord och visar ingen horisontell rullning, vilket talar för att omflödet i sig fungerar.
2. Men det är en indikation, inte ett avslutat prov. **Kriterium 8 kräver en manuell kontroll i en riktig webbläsare på 1280 × 1024 med Ctrl + tills zoomen står på 400 %**, med ett protokoll som noterar horisontell rullning, avklippt innehåll och om Akut hjälp går att nå. Resultatet förs in i ärendet.

Skriv aldrig att 1.4.10 är uppfyllt på grundval av en `fontSize`-mätning. De två kriterierna kan falla var för sig.

## Regressionstester

Följer mönstret från `tests/runtime/period-summary-selection.browser.test.ts`: en isolerad fixtur byggd med Vite, serverad över lokal http, körd i headless Chromium, med appens egna typsnitt serverade ur bygget. Det sista är inte valfritt — utan dem mäter testet maskinens systemtypsnitt, och Windows och Linux ger olika svar. Den läxan är dyrköpt och står i `docs/qa/2027-01-02/aterblick-ai-urval-linux-ci-korrigering.md`.

| Test | Fil | Vad det låser |
|---|---|---|
| Sidhuvudets mått | `tests/runtime/header-reflow.browser.test.ts` (ny) | Kriterium 1, 2, 5 och 7 över hela matrisen |
| Akut hjälps tryckyta | samma fil | Kriterium 3 och 4, med rutnätsträffprovet |
| Tangentbord och fokus | samma fil | Kriterium 9 |
| Källkodslås | `src/routes/header-accessibility.test.ts` (ny) | Att lösningen inte tyst tas bort: de CSS-regler eller den struktur som bär fixen finns kvar |

Inga befintliga assertions får försvagas, inga tidsgränser höjas och ingen testkonfiguration ändras för att få grönt. Om ett prov faller ska orsaken mätas först.

Det inloggade tillståndet kräver en fixtur med mockad session. Det är samma behov som AB01–AB14 har, och bör lösas en gång för båda — se nästa avsnitt.

## Vad som krävs innan testerna kan skrivas

Det inloggade sidhuvudet går inte att pröva utan ett sätt att rendera appen i inloggat läge utan riktiga konton. Ett separat förslag på isolerad QA-miljö tas fram: syntetiska dagboksanteckningar, relevanta samtyckestillstånd och mockade AI-anrop. Den miljön behövs ändå för BOB:s AB01–AB14, som samtliga är blockerade i dag.

Om den miljön dröjer kan arbetet ändå påbörjas: det utloggade tillståndet täcker 12 av 24 kombinationer och innehåller båda de fynd som gjorde ärendet till P1.

## Ordning

1. Mät om utgångsläget över hela matrisen, inklusive 768, 1024 och 1440 px som ännu inte är mätta. Först då är problemets omfattning känd.
2. Kriterium 8 manuellt, med riktig zoom, för att avgöra 1.4.10.
3. Skriv testerna. De ska falla på utgångsläget — ett test som är grönt innan fixen mäter inte det man tror.
4. Åtgärda, minsta möjliga ändring per fynd.
5. Kör hela matrisen, `npm run check` och `npm run build`.
6. Rapport med mätvärden före och efter.

## Avgränsning

Orört: GA4, Pages CMS, AI-logik, endpoint, databas, samtyckeslogik och produktionsdata. Ingen ny funktionalitet, ingen omdesign utöver vad tillgängligheten kräver. `.period-summary` är inte berört.

Ingen implementation, merge eller deploy innan separat godkännande.
