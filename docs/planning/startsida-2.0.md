# Startsidan 2.0

Status: **implementerad som Draft PR, inte mergad eller driftsatt.** Skriven 2026-12-28.

## Beslut

- Robban godkände 2026-12-28 ett **avgränsat undantag från produktfrysningen** för den här
  redesignen. Undantaget gäller bara startsidan. Ingen merge eller driftsättning sker innan
  Robban har godkänt det.
- Det nya visuella konceptet behålls: färger, typografi, kort, sektioner och den responsiva
  layouten. Granskningens fynd åtgärdas inom konceptet. Sidan går inte tillbaka till den gamla
  startsidan.
- Felet att inloggade fick gästens texter rättas i en separat PR (#309) som 2.0 bygger på.

Underlag: granskningen av startsidan 2.0 (2026-12-28, P1-01–P1-04 och P2-01–P2-08) och
`docs/planning/startsida-produktpresentation.md`.

## Sidans ordning

1. **Hero:** etiketten "Ditt utrymme för reflektion", H1, ingress, två likvärdiga knappar
   ("Börja skriva" och "Chatta med AI"), en rad om var utkastet sparas och rutan
   "Så behandlas dina meddelanden". Från 900 px står en fiktiv bild av skrivytan till höger.
2. **Band:** "Du behöver inte prestera något här. Inget bryts om du är borta." och länken till
   Stödlinjer.se.
3. **Så ser MittPsyke ut** (`HomeProductDemo.svelte`): dagboken och chatten som fiktiva exempel.
   Under 900 px väljer växeln "Dagbok | Chatt" vilket som visas (Dagbok förvalt).
4. **Återblick** (`HomeRetrospectDemo.svelte`): fiktiv Återblick med produktens egna delar.
5. **Så enkelt kan du börja:** Skriv, Spara, Se tillbaka.
6. **Du väljer hur du vill använda MittPsyke:** Utan konto och Med konto som likvärdiga kolumner.
7. **När du behöver förstå mer:** tre guidekort och "Utforska alla guider".
8. **Trygghet och transparens:** avsändare, gränser och akutvägar.
9. **Börja med en mening** och därefter rekommendationerna.

## Åtgärdade granskningsfynd

| Fynd | Åtgärd |
| --- | --- |
| P1-01 Inloggade fick gästtexter | `signedIn` läses ur layoutens `authenticatedUser` (anonyma sessioner räknas som gäster). Inloggade får `dataflowCopy.savedDiary.storage` och `accountChat.storage` och "Till Min sida" i stället för "Skapa konto". Separat PR #309, och samma logik i 2.0:s nya delar. |
| P1-02 Återblick visade staplar och nyckeltal | `HomeRetrospectDemo` visar bara det Återblick visar: "Det som återkommer" och "Det som ofta fanns med under lättare dagar", med texterna från `$lib/progress-example` och "Visa underlaget" med citat. Inga staplar, poäng, "Sparade anteckningar" eller "Period". |
| P1-03 AI-informationen var borta från chattknappen och dold på mobil | Rutan "Så behandlas dina meddelanden" står i heron på alla skärmar, oberoende av växeln. Chattknappen har `aria-describedby="hero-chat-info"`. "Läs mer" står utanför beskrivningen. Chattexemplet har dessutom en egen fotnot om OpenAI, fel i svar och samtycke. |
| P1-04 Koden saknades | Koden ligger i Draft PR:en. |
| P2-01 Frysningen | Undantaget är dokumenterat här och i produktspecifikationen (§16). |
| P2-02 Knapparna | Båda knapparna har samma stil: fylld `--home-primary`, vit text (5,0:1), 50 px hög, med ikon. Ikonen skiljer dem åt, inte färgen. |
| P2-03 Upprepningar och längd | Ikonraden "Skriv · Samtala · Reflektera" och flödesraden är borttagna, eftersom "Så enkelt kan du börja" säger samma sak. Heronens dagboksbild visas bara från 900 px, så på mobil finns ett dagboksexempel. |
| P2-04 Dagboksexemplen | Båda exemplen följer gästens skrivyta (`GuestQuickEntry`): rubriken "Skriv av dig", "Lokalt utkast" och "Vill du ha hjälp att börja?" med samma startfraser. Dagbokens fråga ("En fråga att skriva utifrån") visas inte, eftersom den bara finns för inloggade. |
| P2-05 Trygghetstexten | Samma ordalydelse som tidigare: "inte vård, behandling, diagnos eller akuthjälp", avsändaren Robert Claesson, "Tankar på självmord: Mind Självmordslinjen 90101, dygnet runt", 1177 och Stödlinjer.se. |
| P2-06 Rubriker ur linje | Alla sektioner använder `.section-head` (centrerad). Den gamla tvåkolumnsregeln för `.narrow` är borttagen. |
| P2-07 Växelns tillgänglighet | Synlig etikett "Visa exempel:", `role="group"`, `aria-pressed`, `aria-controls`, fokusring och ingen animation. Panelen som inte är vald får `display: none` under 900 px, så att skärmläsare bara läser den valda. Attributet `hidden` går inte att använda, eftersom Tailwinds grundstil döljer `[hidden]` med `!important` i ett lager och det inte kan skrivas över från 900 px. |
| P2-08 Testerna | Testerna är uppdaterade till den nya strukturen. Påståendena om dataflöde, AI-information, 112/90101 och trygghetstext är kvar, och några har skärpts (till exempel att AI-informationen står i heron och att "Läs mer" inte ingår i knappens beskrivning). |

## Gränser och avvägningar

- På desktop finns dagboken två gånger: som bild i heron (dold för skärmläsare med
  `aria-hidden`) och i exemplet bredvid chatten. Det är kvar för att behålla heronens
  tvåkolumnslayout. På mobil visas den en gång.
- Balder nämns inte längre på startsidan (beslut 2026-12-27). `balder-copy.test.ts` vaktar det.
- `ProgressExamplePreview` är oförändrad och används fortfarande i Återblick för den som inte är
  inloggad. Startsidan använder den inte längre.
- Sidan är längre än före 2.0: cirka 5 700 px på 1440 och 7 900 px på 390, jämfört med 3 900 och
  4 700 px på `main`. Det är ungefär lika långt som Robbans skärmbilder av 2.0.
- Sidfotens länk "Chatta anonymt med AI" är oförändrad (layouten, utanför den här PR:en).

## Verifiering

| Kontroll | Resultat |
| --- | --- |
| `npm run check` | 0 fel, 0 varningar |
| `npm run build` (inkl. `test:unit`) | 249 testfiler, 3 005 tester gröna |
| `tests/runtime/diary-draft-protection.browser.test.ts` (Chromium) | 7 av 7 gröna |
| Hela `test:browser` | Körs i CI |
| Chromium mot `node build`, 320, 390, 768 och 1440 px | Ingen horisontell scroll, inga externa nätverksanrop, inga konsolfel |
| Växeln på 390 px | Dagbok förvald. Klick och tangentbord (Tab + mellanslag) byter till Chatt, `aria-pressed` följer med, fokusringen syns |
| Inloggad (lokal Supabase-attrapp) | Heron visar kontotexterna och inga gästlöften |
| Kontrast | Brödtext på kort 8,6:1, länkar på kort 8,1:1, vit text på knappen 5,0:1 (hover 6,1:1), guidekortens text 8,6–9,5:1, kortkant 1,8:1, vald växelknapps kant 6,6:1, fokusring mot bakgrunden 9,6:1 |
| Skärmläsare (VoiceOver/NVDA) | Ej testat |

## Skärmbilder

![Desktop 1440 px](startsida-2.0/efter-desktop-1440.jpg)

![Mobil 390 px](startsida-2.0/efter-mobil-390.jpg)

![Mobil 390 px med Chatt vald](startsida-2.0/efter-mobil-390-chattflik.jpg)

![Heron för inloggad, 1440 px](startsida-2.0/inloggad-hero-desktop-1440.jpg)

## Merge, driftsättning och verifiering i produktion (2026-12-28)

Robban godkände #309, #310 och designändringen som ett uttryckligt undantag från
produktfrysningen. Han känner till att dagboksexemplet visas två gånger på desktop.

| Steg | Resultat |
| --- | --- |
| #309 (gästtexter för inloggade) | Mergad, merge-commit `aa9da72` |
| #310 uppdaterad mot `main` | Merge-commit `a508f0c` på grenen |
| CI på `a508f0c` | Först rött: ett test i `diary-draft-protection.browser.test.ts` (hjälpsamt-val på `/dagbok`, utanför startsidan) fick tidsgräns. Samma fil 7 av 7 gröna lokalt på samma commit. Grönt efter en omkörning |
| Codex-granskning av #310 | Inga fynd |
| #310 (Startsidan 2.0) | Markerad Ready for review och mergad, merge-commit `0ab4f4c` |
| Render-driftsättning | `dep-dcp5453tqb8s739q0k80`, commit `0ab4f4c`, startad manuellt 12:12 UTC, live 12:14 UTC |

Verifiering mot https://www.mittpsyke.se/ i Chromium, utan inloggning, cookierutan
nekad, inga formulär skickade:

| Kontroll | Resultat |
| --- | --- |
| Version | 2.0 på 320, 390, 768 och 1440 px (rubriker i rätt ordning, "Så behandlas dina meddelanden" i heron) |
| Horisontell scroll | Ingen på någon bredd |
| Konsolfel och -varningar | Inga |
| Nätverksanrop till andra domäner | Inga (utan samtycke) |
| AI-information | Synlig i heron på alla bredder, oberoende av växeln |
| Växeln (390 px) | Dagbok förvald. Klick och tangentbord (11 Tab + mellanslag) byter till Chatt, `aria-pressed` följer med, fokusring `#7dd3fc` |
| Desktop 1440 px | Växeln dold, dagbok och chatt sida vid sida, dagboksbilden i heron synlig |
| Säkerhetstexter i HTML | 112, 1177, Mind Självmordslinjen 90101 och "Du chattar med en AI, inte en människa" finns |
| Cache | `cache-control: private, no-store` på `/` |
| Inloggat läge | Inte verifierat i produktion (kräver riktigt konto). Verifierat lokalt före merge |

![Produktion, heron på desktop 1440 px](startsida-2.0/prod-hero-desktop-1440.jpg)

![Produktion, mobil 390 px, första skärmen](startsida-2.0/prod-mobil-390-topp.jpg)
