# MittPsyke – F4, redaktionellt källstöd och trovärdighet

Granskning den 4 december 2026 mot `origin/main` vid `fa4f1ceecd27fee81587397d3e810462e0f5bb09`. Utgångspunkt är fynd F4 i den lokala verifieringen `external-seo-verification-2026-12-04.md` av Interwebsite Sweden AB:s granskning den 3 december.

## Före och efter

| Sida | Före | Efter |
| --- | --- | --- |
| `/guider/depression` | Allmänna medicinska beskrivningar utan namngivna sakunderlag. | 1177 och Socialstyrelsen länkas vid avsnitten de stödjer. Dagbok, AI-chatt, samtal med en människa och professionell vård har olika roller. |
| `/guider/depression/nedstamdhet` | En kort beskrivning och fyra frågor. Språkfel gjorde svaren svårare att läsa och diagnosfrågan lät tvärsäker. | Fyra korta avsnitt om upplevelser, vårdbedömning, hjälp i vardagen och vart läsaren kan vända sig. De fyra frågornas ämnen, befintliga källor och fyra relaterade guider finns kvar. Samma FAQ-data används i brödtext och strukturerade data. |
| ADHD-artikeln | ScienceAlert var enda referens. Inledningen tillskrev ADHD en förkortad livslängd och en rubrik pekade ut utebliven diagnos och behandling som förklaring. Procentsiffror kunde läsas som absoluta risker. | De två faktiska översikterna länkas i text och källista tillsammans med ScienceAlert. Relativa hazardkvoter och osäkerhet redovisas. Tre observationsstudier låg till grund för läkemedelsresultatet. Texten ger inga individuella läkemedelsråd. |
| Om MittPsyke och Redaktionell metod | Om-sidan sade att externa källor anges i varje guide. Metodsidan redovisade att det saknas klinisk redaktion. | Om-sidan anger var de källor som används redovisas. Metodsidan skiljer källkontroll, uppdateringsdatum och medicinsk sakkunniggranskning. De tre F4-sidorna visar ”Ej medicinskt faktagranskad”. |

## Källor och påståenden

| Källa | Stöd i texten |
| --- | --- |
| [1177 – Nedstämdhet](https://www.1177.se/liv--halsa/psykisk-halsa/nedstamdhet/) | Nedstämdhet hos vuxna kan yttra sig som trötthet, låg energi eller irritabilitet. Sidan ger också exempel på rutiner, rörelse och kontakt med någon i vardagen. |
| [1177 – Depression](https://www.1177.se/sjukdomar--besvar/psykiska-sjukdomar-och-besvar/depression/depression/) | Svårighetsgrad, varaktighet och påverkan på vardagen kan motivera bedömning. Förlorad lust och ihållande besvär är skäl att kontakta vården. Två veckor används som vägledning för att söka bedömning, inte som diagnos eller väntetid. |
| [1177 – Söka vård för psykiska besvär](https://www.1177.se/liv--halsa/psykisk-halsa/att-soka-stod-och-hjalp/soka-psykiatrisk-vard/) | Vårdcentral och 1177 vid behov av vård eller rådgivning. Psykiatrisk akutmottagning eller 112 vid en akut, outhärdlig situation eller självmordsplaner. |
| [Socialstyrelsen – Nationella riktlinjer för depression och ångestsyndrom](https://www.socialstyrelsen.se/kunskapsstod-och-regler/regler-och-riktlinjer/nationella-riktlinjer/riktlinjer-och-utvarderingar/depression-och-angest/) | Psykologisk behandling och läkemedel är exempel på alternativ i vården vid depression. |
| [Socialstyrelsen – Psykisk hälsa och suicidprevention](https://www.socialstyrelsen.se/kunskapsstod-och-regler/omraden/psykisk-ohalsa/) och [Folkhälsomyndigheten – Om psykisk hälsa](https://www.folkhalsomyndigheten.se/vara-amnesomraden/psykisk-halsa/om-psykisk-halsa/) | Befintliga fördjupningslänkar om psykisk hälsa. De är märkta som bakgrund och används inte som underlag för diagnostiska eller akuta vårdråd. |
| [Stödlinjer.se](https://stodlinjer.se/) | Väg till samtalsstöd från en människa för den som vill prata med någon. |
| [Lucy Corrigan, Lauren Heywood, Gavin R. Stewart, Elizabeth O’Nions, Henry Shelford, Joshua Stott och Amber John (2026), JAMA Network Open](https://pmc.ncbi.nlm.nih.gov/articles/PMC13681224/), DOI `10.1001/jamanetworkopen.2026.39448` | Hela översikten omfattade 19 studier och 15 920 970 deltagare. Rapporterade HR med 95 % KI var 1,71 (1,31–2,24) för dödlighet oavsett orsak, 1,89 (1,21–2,95) för självmord, 1,55 (1,22–2,00) för skador och 1,27 (1,16–1,38) för naturliga orsaker. Läkemedelsanalysen omfattade tre observationsstudier och gav HR 0,75 (0,64–0,87). Variation och kvarstående skillnader mellan grupperna begränsar tolkningen. |
| [Ferrán Catalá-López, Brian Hutton, Matthew J. Page, Jane A. Driver, Manuel Ridao, Adolfo Alonso-Arroyo, Alfonso Valencia, Diego Macías Saint-Gerons och Rafael Tabarés-Seisdedos (2022), JAMA Pediatrics](https://pmc.ncbi.nlm.nih.gov/articles/PMC8845021/), DOI `10.1001/jamapediatrics.2021.6401` | Den tidigare översikten fann högre total dödlighet och dödlighet av yttre orsaker bland personer med ADHD. Utfallet för naturliga orsaker var osäkert, RR 1,62 (95 % KI 0,89–2,96). Publiceringsåret är 2022 även om DOI innehåller 2021. |
| [Jess Cockerill (20 oktober 2026), ScienceAlert](https://www.sciencealert.com/adhd-drugs-may-reduce-the-risk-of-early-death-major-study-finds) | Populärvetenskaplig källa till den svenska bearbetningen. Peter Dockrills faktagranskning och redigering gällde ScienceAlerts egen publicering. |

Båda tidskrifternas originalartiklar kontrollerades mot fulltext och bibliografiska poster. Artikelsidan länkar till fulltextkopiorna i PubMed Central. De gav HTTP 200 och innehöll respektive DOI vid kontrollen. Tidskrifternas egna adresser avvisade den direkta automatiska HTTP-kontrollen. Offentliga vård- och stödlänkar samt ScienceAlert gav HTTP 200.

## Slutkontroll inför PR

- Corrigans översikt omfattade studier i olika åldrar och med olika definitioner av ADHD. Urvalet inkluderade bland annat diagnos, självrapport, skattade drag och i en studie genetisk benägenhet. De 15 920 970 deltagarna gäller hela översikten. Läkemedelsresultatet gäller tre observationsstudier av personer med ADHD och kan påverkas av skillnader i till exempel vårdtillgång, svårighetsgrad och samsjuklighet.
- Catalá-López med flera granskade både ADHD och autism. Hela översikten omfattade 27 studier och 642 260 personer. ADHD-resultatet för total dödlighet byggde på åtta studier med 396 488 deltagare (RR 2,13, 95 % KI 1,13–4,02) och bedömdes ha låg tillförlitlighet av författarna. Sambandet för naturliga orsaker var osäkert. Översikterna använder olika effektmått och ska inte läsas som en jämförelse av hur dödligheten förändrats över tid.
- Akuttexten och FAQ:n anger 112 vid akut fara och omedelbar kontakt med psykiatrisk akutmottagning eller 112 vid allvarliga självmordstankar, självmordsplaner eller en outhärdlig situation. 1177 anges för vägledning när det inte är akut. Det följer de två officiella sidornas råd. [1177 om självmordstankar](https://www.1177.se/sjukdomar--besvar/psykiska-sjukdomar-och-besvar/sjalvmordstankar/till-dig-som-har-sjalvmordstankar/) · [1177 om att söka psykiatrisk vård](https://www.1177.se/liv--halsa/psykisk-halsa/att-soka-stod-och-hjalp/soka-psykiatrisk-vard/)

## Filer

- Guideinnehåll i `src/lib/seo-kit/content.ts` och forskningsartikel i `src/content/articles/medicin-och-halsa/adhd-lakemedel-och-dodlighet.md`.
- Granskningsstatus via `src/lib/components/ContentTrustBlock.svelte`, `src/lib/components/SeoPillarLanding.svelte`, `src/routes/guider/[pillar]/[guide]/+page.svelte`, `src/lib/server/article-content.ts` och `src/routes/blogg/amne/[collection]/[slug]/+page.svelte`. Övriga sidor behåller sin befintliga visning.
- Transparens i `src/routes/om-mittpsyke/+page.svelte` och `src/routes/redaktionell-metod/+page.svelte`.
- Tester i `src/lib/seo-kit/content.test.ts`, `src/lib/ymyl-signals.test.ts` och `src/routes/blogg/amne/[collection]/[slug]/adhd-article-route.test.ts`.

## Verifiering

- 52 riktade tester passerade i sex filer. `npm run check` gav noll fel och varningar. `npm run check:schema` och `git diff --check` passerade.
- Ordinarie `npm run build` stoppade i prebuild med `SyntaxError: Invalid or unexpected token` i schematestets import. 3 272 enhetstester passerade och 8 var villkorligt överhoppade. Samma importfel fanns i den föregående lokala granskningen av ren kod. [GitHub CI för aktuell main](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47290268068) är grön. Bygg- och testscripten ändrades inte.
- Av de befintliga interna adresser som kontrollerades i produktion svarade samtliga 17 med HTTP 200 efter eventuella omdirigeringar.
- Produktionskompileringen slutfördes med `npm run build --ignore-scripts`. I den lokala Node-produktionsservern gav de tre sidorna HTTP 200 och en H1 vardera. Vid 390 och 1 024 px kontrollerades serverrenderad text, källänkar, befintliga relevanta interna länkar och granskningsmärkning med JavaScript avstängt. Nedstämdhetsguidens fyra synliga frågor och svar matchade FAQ-schemat. Sidtitlar, beskrivningar, Open Graph, Twitter-fält och canonical matchade den publika baslinjen på de tre adresserna. Ingen horisontell överbredd syntes i kontrollen.

## Sakkunniggranskning som återstår

De vårdnära passagerna om symtom, tidsförlopp, vårdnivå och kriterier för akut hjälp behöver en mänsklig specialistgranskning för att kunna få medicinsk granskningsstatus. ADHD-artikelns tolkning av hazardkvoter, skillnader mellan översikterna och slutsatser om läkemedel behöver motsvarande granskning av en medicinsk sakkunnig med epidemiologisk kompetens. Datumen avser redaktionell uppdatering. Inget medicinskt granskningsdatum eller namn på en medicinsk granskare har lagts till.

URL-strukturen, metadataägandet, bildfilerna, AI, databasen och autentiseringen ligger utanför ändringen. F5–F9 hanteras separat.
