# Förslag: visa mer av produkten på startsidan

Status: **genomförs i startsidan 2.0** (undantag från frysningen, beslut 2026-12-28), se
`docs/planning/startsida-2.0.md`. Där står också var 2.0 avviker från planen nedan.

Skrivet 2026-12-27. Beslut av Robban 2026-12-27 kl 21:05, se nedan.

## Beslut 2026-12-27

- **Mobil:** växeln "Dagbok | Chatt" används, med Dagbok som standard. Växeln ska gå att
  använda med tangentbord och skärmläsare.
- **Balder:** raden om Balder tas bort från startsidan. Balder finns kvar i Återblick.
- **Återblick:** det befintliga fiktiva exemplet (`ProgressExamplePreview`) behålls.
- **Gästläge och konto** presenteras som likvärdiga val.
- **Prioritet:** en kompakt, lugn och tydlig produktpresentation.
- Ingen implementation förrän Robban godkänt den separat.

## Syfte

Besökaren ska förstå vad MittPsyke är utan att behöva registrera sig eller prova allt
först: hur dagboken ser ut, vad Återblick visar, vilken ton chatten har och vad ett konto
ändrar. Allt ska visa produkten som den faktiskt fungerar i dag.

## Skiss

![Skiss på desktop, 1440 px](startsida-produktpresentation/forslag-desktop.jpg)

![Skiss på mobil, 390 px](startsida-produktpresentation/forslag-mobil.jpg)

Skissen är en fristående HTML-sida med startsidans egna färgtokens, typsnitt (Recursive),
rundningar och innehållsbredd (`--home-content-max`). Återblick-delen är en skärmbild av den
befintliga komponenten i produktion.

## Placering och sidans längd

Mellan heron och "Guider när du behöver ord":

| Nu | Förslag |
| --- | --- |
| Återblick-exemplet (`ProgressExamplePreview`) | A. Dagbok och chatt sida vid sida (ny) |
| "Så fungerar dagboken" (tre steg) | B. Återblick-exemplet (befintligt, oförändrat) |
| "Med konto" (`journey-promise`) | C. Utan konto och med konto (ersätter "Med konto") |

Två sektioner ersätts och en tillkommer, så antalet sektioner blir detsamma. De tre stegen
i "Så fungerar dagboken" finns redan som raden "Skriv → spara det du vill → se vad som
återkommer" i heron och visas nu i stället.

Uppskattad längd (mätt i produktion och i skissen):

| | Nu (de berörda sektionerna) | Förslag | Skillnad |
| --- | --- | --- | --- |
| Desktop 1440 px | cirka 885 px | cirka 1 160 px | +275 px (sidan totalt 3 667 px) |
| Mobil 390 px | cirka 860 px | cirka 2 100 px om båda exemplen visas | För mycket |

På mobil används därför en växel "Dagbok | Chatt" (beslut 2026-12-27) som visar ett
exempel i taget, med Dagbok förvalt, och chattexemplet kortas till två repliker. Det ger
cirka +500 px på mobil. Från 900 px visas båda exemplen sida vid sida och växeln döljs.

Krav på växeln:

- Två knappar i en grupp med en synlig etikett, till exempel "Visa exempel:". Den valda
  knappen har `aria-pressed="true"`, och panelen den styr anges med `aria-controls`.
- Fungerar med Tab, Enter och mellanslag. Fokusringen är synlig och följer startsidans stil.
- Panelen som inte visas döljs helt (`hidden`), så att skärmläsare bara läser det valda
  exemplet. Vid byte flyttas inte fokus, och inget läses upp automatiskt.
- Ingen animation som kräver rörelse. Inga nätverksanrop.

## A. Dagboken (fiktivt exempel)

- Ser ut som gästens skrivyta på `/skriv`: samma textfält, samma ram och samma ton
  ("Skriv av dig. En mening räcker.").
- Påhittad text: "Det var mycket i huvudet i dag. Promenaden efter jobbet gav lite
  utrymme att tänka."
- Statusrad med den riktiga regeln: "Utan konto stannar utkastet i den här webbläsaren."
  (förkortad från `dataflowCopy.anonymousDiary`).
- Ingen spara-knapp för gäster, eftersom gäster inte kan spara inlägg på servern. I
  stället: "Med konto kan du spara inlägget och läsa det igen senare." och länken
  "Börja skriva" (samma mål som herons knapp).
- Statiskt, inget skrivande på låtsas. Om en skrivanimation läggs till ska den respektera
  `prefers-reduced-motion`.

## B. Återblick (befintligt fiktivt exempel)

- Återanvänd `ProgressExamplePreview` oförändrad. Den följer redan den riktiga analysens
  trösklar (minst 3 förekomster under minst 2 veckor), är märkt "Fiktivt exempel" och
  använder ett observerande språk utan tolkningar.
- Inga nya teman, rubriker eller "tankar att reflektera över" som produkten inte visar.

## C. Samtalsstöd med AI (fiktivt samtal)

- Samma ram som chatten, med den riktiga raden "Du chattar med en AI, inte en människa."
- Påhittat samtal med den ton som AI-instruktionerna redan har: bekräftande, en öppen
  fråga, inga råd om behandling och inga löften.
  - Exempelperson: "Jag känner mig stressad fast jag inte har så mycket att göra."
  - AI: "Det kan vara förvirrande när stressen inte har en tydlig orsak. När brukar du märka
    den mest?"
  - Exempelperson: "Mest på kvällen, när det blir tyst."
  - AI: "Är det något särskilt du brukar tänka på då, eller känns det mer som en allmän oro?"
- Märkt "Fiktivt samtal". Texten skrivs för hand och kommer inte från något AI-anrop.
- Fotnot: "Svaren skapas av AI och kan bli fel. Det är ett stöd för reflektion, inte vård.
  Innan du chattar ber vi om ditt samtycke." och länken "Chatta med AI".
- Exemplet behöver granskas mot `src/lib/ai/` så att tonen motsvarar det chatten faktiskt
  svarar. Inga ändringar i AI-reglerna.

## D. Utan konto och med konto (ersätter "Med konto")

| Utan konto | Med konto |
| --- | --- |
| Skriv ett dagboksutkast. Det stannar i den här webbläsaren och skickas inte till MittPsyke. | Spara de dagboksinlägg du vill behålla och läs dem igen. |
| Chatta med AI. Samtalet sparas inte och försvinner när du laddar om sidan. | Se teman som återkommer i Återblick. Ett tema visas när det funnits i minst 3 anteckningar under minst 2 olika veckor, och bara om du har gett ditt samtycke. |
| Läs guider, artiklar och övningar. | Min sida samlar dina val: skriva, samtala eller se tillbaka. |
| | Radera inlägg eller hela kontot när du vill. |

- Formuleringarna bygger på `dataflowCopy` och befintliga texter på `/skriv` och startsidan.
- Avslutas med textlänken "Skapa konto" och "Du kan börja utan konto och skapa ett senare."
  Ingen knapp, ingen bock- eller kryssjämförelse som får gästläget att se sämre ut, och inga
  formuleringar som "missa inte".
- Balder-raden i dagens "Med konto" tas bort från startsidan (beslut 2026-12-27). Balder
  finns kvar i Återblick.
- Gästläget och kontot ska se likvärdiga ut: två kolumner med samma utseende och vikt,
  samma typ av punktlista, och ingen kolumn markerad som rekommenderad.

## Krav som förslaget följer

- **Verklighetstroget:** bara befintliga funktioner och befintliga regler. Inget som
  produkten inte gör (inga "tankar att reflektera över", ingen spara-knapp för gäster).
- **Fiktivt och märkt:** alla exempel märks "Fiktivt exempel" eller "Fiktivt samtal", och
  inga riktiga användaruppgifter används.
- **Inga medicinska löften:** fotnoterna säger "inte vård" och att AI kan bli fel.
- **Ingen press:** kontot erbjuds som en textlänk. Gästläget beskrivs som ett fullgott val.
- **Samma container:** allt ligger i `.home-inner` med `--home-content-max` och sektionernas
  vanliga padding (samma som efter #303).
- **Inga nätverksanrop:** exemplen är statisk markup. Inga anrop till OpenAI, Supabase eller
  analys, och inga externa bilder eller typsnitt.
- **Tillgänglighet:** exemplen är vanlig text (inte bilder), chattens repliker märks för
  skärmläsare ("Exempelperson:", "AI:"), och mobilväxeln är knappar med `aria-pressed`.

## Om förslaget godkänns

1. Nya komponenter: `HomeProductDemo.svelte` (A, med mobilväxeln och Dagbok förvalt) och
   `HomeAccountComparison.svelte` (D). Exempeltexterna samlas i `src/lib/home-demo.ts`.
2. `ProgressExamplePreview` flyttas, men ändras inte.
3. Tester: växeln (förval, `aria-pressed`, `hidden`, tangentbord), märkningen "Fiktivt" på alla exempel, att Balder-raden är borta från startsidan, att komponenterna inte gör några anrop
   (`fetch` används inte), jämförelsens påståenden stämmer med `dataflowCopy`, och
   sektionerna använder den gemensamma containern.
4. Visa skärmbilder före och efter på desktop och mobil innan merge.

## Öppna frågor

Inga. Frågorna om mobilvyn och Balder besvarades 2026-12-27 (se Beslut).
