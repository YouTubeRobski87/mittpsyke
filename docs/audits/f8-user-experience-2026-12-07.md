# F8 – Användarupplevelse, tydlighet och förtroende

Granskning 7 december 2026 på codex/f8-user-experience från 7c7a1533c30a6a939d0438c39de95ac64b0777aa. Den separata Interwebsites-rapporten kunde inte lokaliseras i arbetsytan, tillgängliga bilagor eller hämtade filer. Klassningen nedan följer därför samtliga punkter i F8-beställningen. Ordalydelsen och eventuella ytterligare fynd i originalrapporten är obekräftade.

## Utgångsläge och F7A

PR #200 var mergad, och ordinarie CI var grön på merge-revisionen. Före F8-ändringarna kontrollerades publika produktionssvar i Chromium från rena sessioner. Utan analyssamtycke, efter nej och efter återkallelse laddades inga analysskript. Med samtycke försvann den syntetiska QR-markören ur GA-kön och Ahrefs laddades inte på QR-sidan. Detta bekräftar att ändrat F7A-beteende syns i produktion. Extern analysleverans stoppades med lokala svar och blockering. Det skyddade kontosamtyckets publika GET svarade 401 utan session.

Inloggad återkallelse mot verklig produktion kräver ett behörigt syntetiskt produktionskonto. Ingen sådan session användes. Det riktade tvåflikstestet kördes på senaste main med mockad Auth och AI och passerade. Ingen produktionsdata eller driftkonfiguration ändrades. [PR #200](https://github.com/YouTubeRobski87/mittpsyke/pull/200) · [CI för merge-revisionen](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47719951829)

## Inventering och klassning

| Område i F8 | Status vid granskningen | Bevis och beslut |
| --- | --- | --- |
| AI-chatten före första meddelandet | Redan åtgärdat | Startsidan har AI-märkt chattväg. Chattens samtyckesdialog anger syfte, överföring till OpenAI, samtycke och vårdgräns. Om MittPsyke och Ansvarsfull AI ger fördjupning. Behåller befintliga komponenter och F7A:s grindar. |
| AI i dagbok, Dagens fråga, Återblick och inloggade insikter | Delvis redan åtgärdat, en verifierad brist | Dagens fråga, AI-reflektionen och vald halvårsanalys har separata samtyckes- eller förhandsgranskningsytor. Länken från dagboken till sammanhängande text namngav inte AI. Den anger nu att texten är ett aktivt val, tillsammans med den vanliga vägen till Återblick. Kvällsincheckningens sparande och dess återkoppling behöver ingen ny AI-varning. |
| Navigation, startsida, dagbok och hjälpsidor | Verifierad brist | Samma adress /framsteg kallades Återblick för gäster men Framsteg i kontonavigation, sidtitel, dagbok och hjälpcopy. Återblick är befintlig publik benämning, och den används nu även efter inloggning. |
| Mitt Hem, Min plats, Mina insikter, Min utveckling och Kvällstugan | Redan åtgärdat och en avgränsad förbättring | Flikarnas egna namn och världens etablerade namn är åtskilda och bevaras. Enstaka korslänkar och hänvisningar till Återblick använder den gemensamma benämningen. Historiska URL:er och flikparametrar används fortfarande. |
| Berättelsens anonymitet och AI-moderering | Redan åtgärdat | Kontolös inlämning, IP-hash, OpenAI och ett obligatoriskt separat val stod redan i formuläret. Modererings- och lagringslogik bevarad. |
| Berättelsens status, publicering och borttagning | Verifierad brist | Den befintliga bekräftelsen skilde inskickat från publicerat, men före formuläret saknades en konkret kontaktväg för borttagning och tydlig uppgift om vad som visas. Texten förklarar nu redaktionens beslut, frivilliga fält och vilka identifierande uppgifter som bör undvikas. Bekräftelsen exponeras i en statusregion. |
| Stöd och kommersiella resurser | Redan åtgärdat på granskade vägar | Startsidan och sidfoten har direkta vägar till stöd. Förtroendetexten beskriver relationen till Stödlinjer.se och rekommendationskomponenten skiljer resurstyper. Ingen kommersiell passage krävs för stöd. Externa stödlänkar behålls. [Stödlinjer.se](https://stodlinjer.se/) · [1177](https://www.1177.se/) |
| Mobilnavigation, chatt och första upplevelsen | Redan åtgärdat i provet | Mobilmenyn visar chatt vid 320, 375, 390 och 430 px. Startsidan erbjuder både skrivstart utan konto och AI-chatt. Kontot visar nästa steg från dagbok till Återblick. Hjälp nås från startsidan och global sidfot. Inga nya registreringsuppmaningar infördes. |
| Horisontell overflow | Verifierad brist | Inloggad desktop hade 15–33 px extra bredd i provet. Profilens tooltip stack ut åt höger även när den var osynlig. Den högerjusteras nu inom headern. |
| Tillgänglighet och teman | Förbättringsmöjlighet och begränsad verifiering | Formulärfältets identifieringsråd har programmatisk koppling till fältet. Inskickat resultat har en tillgänglig statusregion. OS-preferenser för ljust och mörkt provades. Nuvarande app renderar mörkt tema i båda lägena. Något separat ljust produkttema ingick inte i de verifierade ytorna. |

## Avstämning mot hela F8-beställningen

Interwebsites fem punkter som ägaren återgav används som kompletterande underlag. Tabellen redovisar varje avsnitt i beställningen.

| Punkt | Resultat |
| --- | --- |
| 1. Utgångsläge | PR #200, grön main-CI och publikt F7A-beteende verifierades före implementation. Det skyddade produktionsflödet provades till 401 utan session. Återkallelse efter inloggning verifierades med två flikar och mockad AI på main. Den inloggade produktionskontrollen återstår. |
| 2. AI före användning | Åtgärdat för direkta chattlänkar i global navigation, Mitt Hem, sidfot, hjälpsidor och stödlandningar. De namnger AI före klick. Dagbokens överlämning beskriver den valfria AI-texten i Återblick. Chattens samtyckesyta anger syfte, vårdgräns, OpenAI och aktivt samtycke före meddelanden. Befintliga förhandsgranskningar och samtyckesgrindar behålls. |
| 3. Terminologi | Återblick används i navigation, sidfot, startsidor, Mitt Hem, dagbok, Kvällstugans hänvisning, hjälpsidor, interna länkar och den inloggade sidtiteln. Min plats, Mina insikter och Min utveckling är etablerade fliknamn. De och /framsteg-adresserna bevaras. Kvarvarande Framsteg i källan är bland annat kodnamn och kommentarer. |
| 4. Anonyma berättelser | Introduktion och formulär förklarar kontolös inlämning, IP-hash, vilken text som granskas av OpenAI, aktivt godkännande, redaktionellt beslut, vilka uppgifter som kan visas och vad som bör undvikas. Kontaktvägen för borttagning är synlig före inskick. En statusregion skiljer mottaget bidrag från publicerad berättelse. |
| 5. Externa resurser | Startsidan och sidfoten erbjuder direkt väg till Stödlinjer.se, och akut hjälp och vårdråd har egna länkar. Stödlinjer.se är märkt som extern stödresurs med samma avsändare. Samarbete och rekommenderad webbutik har egna etiketter. Att gå vidare till mänskligt stöd ligger i linje med syftet och kräver ingen kommersiell passage. Ingen omplacering behövdes. |
| 6. Mobil och tillgänglighet | Sju bredder, klickyta för mobilmeny, läsbarhet och overflow granskades. Profiltooltipens överhäng åtgärdades. Tangentbord, synligt fokus, samtycke och formulärstatus provades. Chromium fick även ett separat prov av tillgänglighetsträdet. Ljus och mörk OS-preferens gav samma mörka yta. Ingen fysisk skärmläsare användes. |
| 7. Första upplevelsen | Ren gäst och lokalt syntetiskt konto användes. Publik startsida och Om MittPsyke beskriver tjänsten. Gästen kan skriva lokalt och öppna AI-chatten. Kontodelen förklarar vad sparande tillför. Dagboken och Återblick visar vägen till reflektion över tid. Stöd nås från startsida och sidfot. Inga nya registreringsuppmaningar eller engagemangskrav tillkom. |
| 8. Skyddade ytor | Diffen innehåller inga ändringar i scenkomponenter, illustrationer, följeslagarbeteenden, scenlager, tillväxt, bildoptimering, samtyckeslogik eller analysmotor. Kvällsincheckningen har en ändrad hänvisningstext. |
| 9. Arbetsordning | Klassningen ovan styrde avgränsningen. Direkta chattlänkar, Återblicksnamnet, berättelseinformationen och profiltooltipen åtgärdades. Månadsexemplet uppdaterades enligt den kompletterande beställningen. |
| 10. Verifiering | Se Chromium-matrisen, webbläsarflödena, skärmbilderna och testresultaten nedan. Canonical, Open Graph och webbplatskartan kontrollerades. |
| 11. Leverans | Rapport och kod hör till codex/f8-user-experience. F9 och Dependabot ingår inte. Draft-PR och ordinarie CI är beställda. Merge och driftsättning kräver slutgranskning. |

## Ändrade ytor och filer

- Global navigation, sidfot och profiltooltip i src/routes/+layout.svelte, samt PortalSubnav. Direkta chattlänkar får AI-etikett även i temavägar, dagbokshänvisningar, felvyn och den delade stödlandningskonfigurationen.
- Synlig titel, överrubrik och fliketikett för Återblick i src/routes/framsteg/+page.svelte och ProgressTabs. Begriplighetskortets text följer samma namn.
- Dagbokens överlämning och bekräftelselänkar i src/routes/dagbok/checkin/+page.svelte. Övriga benämningar i SignedInHome, EveningCheckinFlow, Om MittPsyke och två redaktionella länkar till samma adress.
- Introduktion och formulärtext i src/routes/anonyma-berattelser/+page.svelte och dela/+page.svelte. Samma formulärfält, samtyckeskrav, validering och API.
- Riktade käll- och renderingsregressioner för benämningar, navigationsordning, berättelseformuläret och länkarna mellan ytorna.
- Skyddade scenkomponenter, illustrationer, tillväxtsystem, AI-routes, analyslogik, F6:s bildfiler och F7A:s samtyckeskontroller har ingen diff. F9 och beroenden ligger utanför.

## Chromium och bilder

Testmatrisen använder ren gästsession och ett lokalt syntetiskt konto. Sju bredder, 320, 375, 390, 430, 768, 1024 och 1920 px. Nio sidvyer per bredd sammantaget, före och efter. Inga modell-, e-post- eller produktionsskrivningar. Berättelseflödet provades från formulär till lokalt simulerad bekräftelse med markerat samtycke. Vid tangentbordstest fick nästa fält synlig fokus. Via Chromiums tillgänglighetsträd verifierades namngiven mobilmeny, formulärets kontrollnamn och status för inskick. En fysisk skärmläsare användes inte.

Före- och efterbilder finns lokalt i den länkade arbetsytan för Om MittPsyke, berättelseformuläret och inloggad Återblick vid 390 och 1920 px.

| Vy | 390 px | 1920 px |
| --- | --- | --- |
| Om MittPsyke | [Före](../../.svelte-kit/f8/evidence/before-about-390.png) · [Efter](../../.svelte-kit/f8/evidence/after-about-390.png) | [Före](../../.svelte-kit/f8/evidence/before-about-1920.png) · [Efter](../../.svelte-kit/f8/evidence/after-about-1920.png) |
| Berättelseformuläret | [Före](../../.svelte-kit/f8/evidence/before-story-390.png) · [Efter](../../.svelte-kit/f8/evidence/after-story-390.png) | [Före](../../.svelte-kit/f8/evidence/before-story-1920.png) · [Efter](../../.svelte-kit/f8/evidence/after-story-1920.png) |
| Inloggad Återblick | [Före](../../.svelte-kit/f8/evidence/before-progress-390.png) · [Efter](../../.svelte-kit/f8/evidence/after-progress-390.png) | [Före](../../.svelte-kit/f8/evidence/before-progress-1920.png) · [Efter](../../.svelte-kit/f8/evidence/after-progress-1920.png) |

## Utökad webbläsarverifiering inför PR

Chromium och Firefox klarade 16 flödesprov vardera vid 320, 390, 768 och 1920 px. Provet omfattade:

- Mobilmenyn öppnades med tangentbord. Länken till AI-chatten visades före klick. Startsidan visade skrivstart utan konto och stödvägar till Stödlinjer.se, 1177 och 112 utanför rekommendationskorten.
- Gästdagboken öppnades och tog emot syntetisk utkasttext. Kontodagboken och kontots Återblick laddades. Gästens Återblick provades med piltangenter mellan flikarna. Den inloggade sidtiteln verifierades separat. Chromium har även det riktade fliktestet för den gemensamma flikkomponenten.
- Gästens och det syntetiska kontots chattsamtycke visade OpenAI före meddelanden. Godkännandeknappen var inaktiv utan uttryckligt val och inget modellanrop gick iväg. F7A:s riktade tvåflikstest verifierade återkallelse med mockad AI.
- Berättelseformuläret hade synlig kontaktväg för borttagning och synlig tangentbordsfokus. Utan samtycke förblev antalet skrivförsök noll. Det lokalt mockade inskicket gav tillgänglig status. Inga produktionsdata, analysanrop eller leverantörsanrop användes.
- Ljus och mörk OS-preferens provades i båda motorerna. De granskade formulärvyerna renderade appens mörka färgschema i båda fallen.

WebKit klarade åtta motsvarande grundprov vid 390 och 1920 px. WebKit uppgraderade först Vites lokala modulanrop till HTTPS på grund av den befintliga CSP-headern och kunde då inte hydrera. En proxy i testmiljön tog endast bort direktivet upgrade-insecure-requests för den lokala HTTP-anslutningen. Applikationens CSP är oförändrad. Testet avser Playwright WebKit på Windows.

## Månadsexempel på startsidan

På den publika startsidan har det tidigare löptextprovet ersatts med det beställda månadsexemplet. En etikett och en ingress anger att hela exemplet är fiktivt. Sömn och promenader får egna kort med måne och blad från det befintliga ikonsystemet. Dag 6 och Dag 23 visas som blockcitat. Promenadkortet förklarar vad siffrorna visar och att siffrorna inte visar orsak. Avslutningen beskriver hur egna sparade anteckningar kan hjälpa läsaren att upptäcka mönster.

Ändringen finns i src/lib/components/progress/ProgressExamplePreview.svelte, src/lib/progress-example.ts och src/lib/progress-example.test.ts. Startsidan använder samma komponent och palett. Den faktiska analysmotorn, databehandlingen och gästexemplet på /framsteg behåller sitt beteende.

Chromium och Firefox kontrollerades vid 320, 375, 390, 430, 768, 1024 och 1920 px. Provet verifierade rubriknivåer, båda citaten, kortens placering och att vyn ryms utan horisontell skroll. Bilderna visar exempelblocket, med navigationshuvudet dolt vid själva bildtagningen.

| Webbläsare | 390 px | 1920 px |
| --- | --- | --- |
| Chromium | [Före](../../.svelte-kit/f8/evidence/before-home-example-chromium-390.png) · [Efter](../../.svelte-kit/f8/evidence/after-home-example-chromium-390.png) | [Före](../../.svelte-kit/f8/evidence/before-home-example-chromium-1920.png) · [Efter](../../.svelte-kit/f8/evidence/after-home-example-chromium-1920.png) |
| Firefox | [Före](../../.svelte-kit/f8/evidence/before-home-example-firefox-390.png) · [Efter](../../.svelte-kit/f8/evidence/after-home-example-firefox-390.png) | [Före](../../.svelte-kit/f8/evidence/before-home-example-firefox-1920.png) · [Efter](../../.svelte-kit/f8/evidence/after-home-example-firefox-1920.png) |

## Verifiering

- Chromium gav HTTP 200 för 63 av 63 sidvyer per fas. Åtta inloggade desktopvyer hade horisontell overflow före ändringen och noll efter. Berättelseformuläret blockerade inskick utan samtycke, och det simulerade svaret blev synligt i statusregionen. Hjälptexten hade kontrast 7,13:1 i båda provade OS-lägena.
- 143 riktade tester passerade för F8. Efter uppdateringen av månadsexemplet passerade även samtliga 58 tester i de tre riktade Återblickssviterna. Den sista lokala körningen för länktexter, navigation, chatt och månadsexempel passerade 82 riktade tester. AI Evaluation Suite passerade 130 tester. Tre separata Chromium-regressioner för metadata, Återblicksflikar och artikellayout passerade. F7A:s två riktade webbläsarregressioner passerade på main.
- Canonical, beskrivningar och Open Graph-bilder matchade utgångsläget i matrisen. Den inloggade titeln för /framsteg ändrades till Återblick. Den publika webbplatskartan hade 270 adresser, och sitemaptestet passerade isolerat på F8 och på main.
- npm run check gav noll fel och noll varningar efter månadsexemplet. git diff --check passerade.
- Ordinarie npm run build stoppade lokalt i prebuild. Schemasviten gav ett syntaxfel som också reproducerades på samma källträd som origin/main. Sitemaptestet överskred fem sekunder under hela sviten och passerade isolerat med 25 sekunders testgräns. Produktionskompileringen med npm --ignore-scripts run build passerade efter månadsexemplet. Inga testinställningar ändrades.

- Den första GitHub CI-körningen fångade en kvarvarande förväntan på den gamla rubriken i home-p2-structure.test.ts. Det exakta rubrikvärdet uppdaterades till den godkända texten, med samma kontroll av sidans sektionsordning. [Första CI-körningen](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47756186639)

## Kvarstående kontrollpunkter

- Stäm av mot originalrapportens F8-del när den finns tillgänglig. Inventeringen ovan täcker de bifogade kraven.
- Prova F7A:s inloggade återkallelse i produktion först när ett behörigt syntetiskt konto har avsatts. Den lokala tvåfliksregressionen verifierar beteendet utan verkliga användaruppgifter.
- Genomför en manuell testomgång med skärmläsare och personer som inte tidigare använt MittPsyke om en bredare tillgänglighets- eller begriplighetsbedömning ska göras. F8-provet verifierar gränssnittets beteende och tillgänglighetsträd.
- Bedöm större ändringar separat. F8 omfattar inga nya flöden för moderation, ärendeuppföljning eller självbetjäning för borttagning.

Ingen merge eller driftsättning ingår i leveransen.
