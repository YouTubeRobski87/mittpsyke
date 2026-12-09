# MittPsyke – Organic Growth V1.1

9 december 2026. Redaktionell ändring för granskning före publicering. Arbetskopian utgår från `origin/main` på `9430ae66`. V1.1 granskades i en separat arbetskopia.

## Ändrade artiklar och motivering

| Befintlig canonical | Ändring |
| --- | --- |
| [Vad säger man till någon i sorg?](https://mittpsyke.se/blogg/vad-sager-man-i-sorg) | Börjar med fyra färdiga formuleringar för samtal, sms, en bekant och en senare uppföljning. Ett praktiskt erbjudande ger mottagaren utrymme att tacka nej. Länkar vidare till empati för läsaren som vill stötta och till 1177 för den som själv sörjer. Stödlinjers fördjupning och artikelns befintliga frågor finns kvar. |
| [Sätta gränser i vardagen](https://mittpsyke.se/blogg/satta-granser) | Börjar med en fras för att be om betänketid, följd av exempel för ett nej, jobbet, en relation och upprepade frågor. Kommunikationsövningen finns nära fraserna. Två artiklar fördjupar situationer med skuld och svårigheten att säga nej. Den allmänna chattuppmaningen i brödtexten togs bort. |
| [Empati och egna gränser](https://mittpsyke.se/blogg/amne/oro-och-stress/empati-styrka-och-belastning) | Börjar med ett samtal med en vän, en möjlig formulering för att sätta en vänlig gräns och en fråga för egen reflektion. Länkar därifrån till gränssättningsartikeln. Artikelns länkar om dåligt samvete och återhämtning finns kvar. |

Gränssättningsartikelns inledning innehöll ett belägg som angav tidskriftsartikeln 113312. Den publikationen gäller posttraumatisk stress bland vårdpersonal under coronavirusutbrott. Den felkopplade referensen ströks med inledningen. Hänvisningen om jag-budskap korrigerades till rätt författare, år och publikation, och texten anger att deltagarna bedömde tänkta situationer. Breda påståenden om behandlingsutfall och en orelaterad arbetsmiljöreferens togs bort. För referenslänkar som blev kvar används läsbara länktexter. Övriga befintliga referenser har inte genomgått en fullständig litteraturgranskning. [Posten för artikel 113312](https://pubmed.ncbi.nlm.nih.gov/32717711/) · [Studien om jag-budskap](https://pmc.ncbi.nlm.nih.gov/articles/PMC5961625/) · [Översikten om assertiv kommunikation](https://onlinelibrary.wiley.com/doi/10.1111/cpsp.12216)

## Innehållskälla och metadata

Sorg och gränssättning är migrerade CMS-artiklar. De har `preserveBlogUrl: true` och den vanliga inläggrouten hämtar dem från den lokala Markdown-katalogen via `getPublishedArticles()`. Empati är en ämnesartikel som hämtas via `getPublishedArticle()` i ämnesrouten. Den lokala katalogen är den källa som de tre publicerade adressernas routekod läser. Den tidigare externa CMS-källan behöver ingen uppdatering.

Artikelns `title` i frontmatter driver både H1 och `BlogPosting.headline`. HTML-titeln lägger dessutom till det befintliga suffixet ` | MittPsyke`. Samma nya grundtitel används alltså i dessa fält. Detta avviker från planens alternativ med en separat, kortare H1 för empati och en bibehållen H1 för sorg. Det kräver ingen routeändring. Exakta grundtitlar, beskrivningar och brödtextändringar finns i diffen sist i rapporten.

Canonical, URL, bilder, byline, redaktionella uppgifter och publiceringsdatum behåller sina befintliga värden. Även empatiartikelns befintliga uppdateringsdatum ligger kvar. Brödtexten innehåller exempel på formuleringar för läsaren. De är inte citat från användare eller löften om ett visst mående.

## GSC-baslinje före publicering

Underlag från Organic Growth V1, uttaget **9 december 2026**, med de senaste verifierade sidraderna i planen från **1–6 december 2026**. Källa är egendomen `sc-domain:mittpsyke.se`, söktyp Webb, alla länder och enheter, med slutliga data begärda. Detta är en sexdagars förpubliceringsbaslinje. Det går inte att använda den som en fullständig 28- eller 90-dagarsperiod. [Search Console](https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Amittpsyke.se)

| Artikel | Klick | Exponeringar | CTR | Genomsnittlig position |
| --- | ---: | ---: | ---: | ---: |
| Sorg | 9 | 1 083 | 0,83 % | 7,89 |
| Gränssättning | 2 | 387 | 0,52 % | 7,22 |
| Empati | 0 | 237 | 0,00 % | 7,21 |

I fråga × sida-urvalet gav ”vad skriver man till någon i sorg” **1 klick, 14 exponeringar, 7,14 % CTR och position 9,14** för sorgartikeln. Inriktningen för gränssättning och empati bygger på sidnivådata och redaktionell bedömning. En verifierad motsvarande fråga × sida-rad finns inte i planens redovisning för dem. Enhetsfördelning och frågemix kan skifta, och GSC kan dölja frågor med liten volym.

### Uppföljning efter 28 och 90 dagar

1. Vid godkänd publicering, registrera den faktiska tidpunkten och versionen samt verifiera de tre publika adresserna. Låt dag 1 vara första hela dagen efter publiceringen enligt GSC:s datumgräns.
2. För varje exakt canonical, exportera klick, exponeringar, CTR och genomsnittlig position för 28 respektive 90 hela dagar från dag 1. Vänta in slutliga data. Jämför varje fönster med lika många hela dagar före publiceringsdagen. Hämta de längre föreperioderna från GSC när de går att verifiera. Markera en period som saknad om exporten är ofullständig.
3. Använd samma egendom, söktyp och filter. Redovisa varje URL för sig. Granska mobil och desktop samt tillgängliga fråga × sida-rader separat när volymen räcker. Anteckna om Google visar en annan titel, om extern efterfrågan förändras eller om andra ändringar överlappar mätperioden.
4. Redovisa observerade förändringar. Särskilt efter 28 dagar kan ett fåtal klick ge stor förändring i CTR. Inte heller ett 90-dagars före/efter-utfall isolerar artikeländringens effekt.

## Teknisk verifiering

| Kontroll | Resultat |
| --- | --- |
| Innehåll och lokala routes | 136 riktade tester godkända i 9 testfiler. Dessa omfattar artikelkatalogen, legacy-routen, artiklarnas nästa steg och ämnesroutes. |
| Chrome och SSR | HTTP 200 för alla tre. Chrome vid 320, 390 och 1440 px samt 390 px med JavaScript avstängt. Varje sida gav en HTML-title, en H1, en description, en självpekande canonical och en `BlogPosting` med rätt rubrik, befintligt publiceringsdatum och MittPsyke som avsändare. Ingen `noindex` och ingen horisontell overflow. Testet kontrollerade att det praktiska exemplet kommer tidigt i brödtexten. Anonyma lokala anrop, med externa nätverksanrop blockerade i webbläsaren. |
| Länkar | Alla fem interna länkdestinationer som ändrades eller lades till gav direkt HTTP 200 lokalt. Länken till 1177 om egen sorg, den bevarade Stödlinjer-länken och den korrigerade PeerJ-källan kontrollerades också. |
| `npm run check` och `git diff --check` | Godkända. Typkontrollen gav 0 fel och 0 varningar. |
| `npm run build` | Windows-körningen stoppades i `prebuild`. Schemasviten gav `SyntaxError: Invalid or unexpected token` i checkouten med CRLF i det befintliga shebang-skriptet. Sitemaptestet överskred samtidigt sin tidsgräns på 5 sekunder. Vid separat körning gick båda sitemaptesterna igenom och schemafelet återkom. Ingen ändring av testerna eller tidsgränsen. |

Fortsatt verifiering efter godkännande omfattar ordinarie CI, faktisk publicerad HTML och hur Google visar träffarna. Diffen avgränsas till tre artikelkällor och denna rapport. Ingen commit, push eller publicering gjordes.

## Releasegranskning

### Redaktionellt och källor

Sorgartikelns nya text ger användbara exempel för olika relationer och ett praktiskt erbjudande som mottagaren kan ta ställning till. Hänvisningen om egen sorg leder till 1177. Gränssättningsartikelns exempel täcker betänketid, vardag, arbete, nära relationer och upprepade frågor. Övningen ligger där den kan hjälpa läsaren att formulera ett svar. Empatiartikelns öppning beskriver en vardagssituation och ger läsaren en fråga för egen reflektion. Samtliga ändrade formuleringar granskades. Granskningen fann inga nya medicinska påståenden eller löften om behandlingsutfall. Sedan tidigare finns mer allmänna formuleringar och andra äldre referenser som den här granskningen inte har faktagranskat på nytt. [1177 om sorg](https://www.1177.se/liv--halsa/psykisk-halsa/sorg-nar-nagon-har-dott/)

Källan i gränssättningsartikeln är Shane L. Rogers, Jill Howieson och Casey Neame, 2018, *PeerJ* 6:e4831, DOI `10.7717/peerj.4831`. I studiens metod skattade deltagarna sannolikheten för att en mottagare skulle gå i försvar i hypotetiska situationer. Skattningen var lägre för öppningar i jag-form. Under slutgranskningen preciserades meningen så att den återger den uppmätta variabeln. Referensen länkar till tidskriftens fulltext i PubMed Central, som gav HTTP 200 vid kontroll. Tidskriftens direkta artikeladress gav HTTP 403 vid kontrollen. [Originalartikeln, metod och resultat](https://pmc.ncbi.nlm.nih.gov/articles/PMC5961625/)

- **Före slutgranskningen:** ”I en studie där deltagarna bedömde tänkta konfliktsamtal upplevdes formuleringar i jag-form som mindre fientliga än formuleringar i du-form (Rogers et al., 2018).”
- **Efter slutgranskningen:** ”I en studie om tänkta konfliktsamtal bedömde deltagarna att öppningar i jag-form var mindre benägna att få mottagaren att gå i försvar än öppningar i du-form (Rogers et al., 2018).”

### CMS, SEO och F1–F9

Den byggda versionen visar de tre ändrade texterna från rätt Markdown-poster genom de befintliga routes som används i produktion. De tre nya HTML-titlarna och de tre metabeskrivningarna är unika även när de jämförs med hela sitemapen. Samtliga fem nya eller ändrade länkar i artiklarnas brödtext leder direkt till HTTP 200. Destinationerna framgår av diffen.

Sitemapen i den byggda versionen innehåller exakt samma 270 adresser som F9-inventeringen, inklusive den historiska dagboksartikeln. Alla svarade direkt med HTTP 200 och hade en title, en description, en självpekande canonical och inget `noindex` i robots-metadatan. Den fullständiga ändringslistan omfattar tre artikelkällor och denna rapport. Därmed är kod och källor för F1–F9 i övrigt oförändrade, inklusive dagbok, metadataägare, bildhantering, samtycke, julvärld och navigation. Driftprov med privata konton ingick inte.

### Ordinarie Linux-bygge

Ubuntu 24.04 under WSL2 användes eftersom Docker Desktop från julreleasen saknades. En separat Linux-checkout med LF utgick från samma verifierade `origin/main` på `9430ae66` och fick exakt artikelpatchen. Node var v24.22.3 som vid julreleasen. `npm ci`, `npm run check` och ordinarie `npm run build` kördes med projektets låsfil och byggkommandon. Inga testfiler, testfilter, tidsgränser eller byggskript ändrades.

| Kontroll | Resultat |
| --- | --- |
| `npm run check` | Godkänd. 0 fel och 0 varningar. |
| `npm run build` | Godkänd. `prebuild`: 262 testfiler godkända, 1 hoppad enligt befintligt villkor. 3 329 tester godkända, 8 hoppade för att isolerad exporttestdatabas saknades. Schema 18/18 och sitemap 2/2. Vite och Node-adaptern slutförde bygget. |
| `npm run check:schema` och `npm run ai:eval` | Statisk schemakontroll godkänd. AI-utvärdering 130/130. |
| Riktade artikelprov i Chrome | Godkända vid 320, 390 och 1440 px, samt med JavaScript avstängt vid 390 px. |
| Ordinarie webbläsarsvit i Windows | 64/70 godkända. Sex timeoutfel: en chattutloggning, ett samtyckesprov för Återblick och fyra dagboksprov som väntade på startknappen. |
| Ordinarie webbläsarsvit i Linux | Godkänd med Chrome 159.0.8154.58. 70/70 i 11 testfiler. Alla sex som fick timeout i Windows gick igenom i ordinarie Linux-körning. |
| Kontroll av lokalt byggd version | 270/270 direkta HTTP 200, exakt F9-adressuppsättning och unika titlar och beskrivningar för de tre artiklarna. |
| `git diff --check` | Godkänd. |

**GO för release efter godkännande.** Det ordinarie bygget och samtliga webbläsarprov är gröna i Linux. Det tidigare Windows-felet i schemasviten och Windows-testernas timeoutfel blockerar inte Linux-bygget. Produktions-HTML och vilka utdrag Google väljer kan verifieras först efter en godkänd publicering. Inget har committats, pushats eller publicerats.

## Exakt före och efter

Minus visar texten i `9430ae66` och plus visar V1.1 efter releasegranskningen. Diffen omfattar de tre artikelkällorna.

```diff
diff --git a/src/content/articles/oro-och-stress/empati-styrka-och-belastning.md b/src/content/articles/oro-och-stress/empati-styrka-och-belastning.md
index b64d337e..2b421997 100644
--- a/src/content/articles/oro-och-stress/empati-styrka-och-belastning.md
+++ b/src/content/articles/oro-och-stress/empati-styrka-och-belastning.md
@@ -3,3 +3,2 @@ type: article
-title: Empati – när omtanke blir en styrka och en belastning
-description: Empati hjälper oss att förstå andra, men stark medkänsla kan
-  också bli utmattande. Läs hur du kan bry dig utan att bära allt själv.
+title: Empati och egna gränser – när omtanke om andra tar kraft
+description: Läs om empati, medkänsla och hur du kan visa omtanke när din egen ork är begränsad.
@@ -27 +26 @@ draft: false
-# Empati – när omtanke blir en styrka och en belastning
+# Empati och egna gränser – när omtanke om andra tar kraft
@@ -29 +28,3 @@ draft: false
-Att en vän gråter i telefonen och du känner en klump i magen, som om det var din egen sorg. Att en kollega har en tung dag och du bär med dig stämningen resten av dagen. Många känner igen den här typen av upplevelser. Det är empati i praktiken – förmågan att känna med andra – och den kan vara både en gåva och en tung börda att bära.
+Du kan lyssna när en vän har det svårt och samtidigt säga hur mycket du orkar just nu. Om en vän ringer sent kan du till exempel säga ”Jag vill höra hur du har det. Jag kan prata en liten stund nu, eller ringa i morgon när jag har mer tid.”
+
+Om du märker att du fortsätter tänka på samtalet efteråt, prova att fråga dig ”Vad kan jag hjälpa till med, och vad behöver jag själv just nu?” Vill du ha fler ord att börja med finns exempel på [hur du kan sätta gränser i vardagen](/blogg/satta-granser).
@@ -74 +75 @@ Det betyder inte att personen ska sluta bry sig om sina vänner. Det kan snarare
-En av de mest hjälpsamma sakerna man kan göra för någon i kris är att bara lyssna, utan att direkt försöka fixa problemet. De flesta som berättar om något svårt vill i första hand bli hörda, inte nödvändigtvis få en lösning på plats.
+En av de mest hjälpsamma sakerna man kan göra för någon i kris är att bara lyssna, utan att direkt försöka fixa problemet. Om du är osäker på vad personen behöver kan du fråga.
diff --git a/src/content/articles/oro-och-stress/vad-sager-man-i-sorg.md b/src/content/articles/oro-och-stress/vad-sager-man-i-sorg.md
index 2534de24..605f09fc 100644
--- a/src/content/articles/oro-och-stress/vad-sager-man-i-sorg.md
+++ b/src/content/articles/oro-och-stress/vad-sager-man-i-sorg.md
@@ -3,2 +3,2 @@ type: article
-title: "Vad säger man till någon i sorg efter dödsfall?"
-description: "Osäker på vad du ska säga till någon som sörjer? Här är enkla, äkta ord och exempel som hjälper – och det du helst undviker att säga"
+title: "Vad säger man till någon i sorg? Exempel på ord och sms"
+description: "Hitta exempel på vad du kan säga eller skriva när någon sörjer, och förslag på hur du kan höra av dig igen."
@@ -13 +13 @@ draft: false
-Det viktigaste är inte att hitta de perfekta orden, utan att visa att du finns kvar. Korta, ärliga meningar som "Jag är så ledsen för din skull" eller "Jag tänker på dig" räcker nästan alltid längre än långa, välslipade försök. Var varm, var närvarande, och håll det enkelt.
+När någon har förlorat en närstående kan du börja med några enkla ord. Välj en formulering som passar er relation.
@@ -15 +15,4 @@ Det viktigaste är inte att hitta de perfekta orden, utan att visa att du finns
-Många känner sig handfallna inför någon som mist en närstående. Man är rädd att säga fel, låta tom eller råka göra sorgen tyngre, och då blir det lätt att man drar sig undan i stället. Den rädslan är vanlig och fullt förståelig. Men sorg behöver sällan lösas med kloka ord. Den behöver oftare bara få sällskap.
+- **När ni ses:** ”Jag är så ledsen för din skull. Jag finns här om du vill prata.”
+- **I ett sms:** ”Jag tänker på dig. Du behöver inte svara. Jag ville bara att du skulle veta att jag finns här.”
+- **Till en kollega eller bekant:** ”Jag beklagar din förlust. Jag tänker på dig och din familj.”
+- **När du hör av dig lite senare:** ”Jag tänkte på dig i dag. Vill du att jag hör av mig igen i veckan?”
@@ -17 +20 @@ Många känner sig handfallna inför någon som mist en närstående. Man är r
-## Vad säger man till någon i sorg efter ett dödsfall?
+Om du vill erbjuda hjälp kan du föreslå något du har möjlighet att göra. ”Jag ska handla i morgon. Vill du att jag tar med något till dig?” ger personen en konkret fråga att ta ställning till.
@@ -19,3 +22 @@ Många känner sig handfallna inför någon som mist en närstående. Man är r
-Börja med något tydligt och mänskligt. "Jag är så ledsen för din skull", "Jag tänker på dig", eller "Jag vet inte riktigt vad jag ska säga, men jag finns här" fungerar nästan alltid. Styrkan i dem är att de inte försöker styra känslan åt något håll. De lämnar plats åt den som sörjer att känna precis det den känner.
-
-Var inte rädd för att vara enkel. Det är en spridd missuppfattning att svåra stunder kräver djupa ord. I praktiken landar det avskalade ofta bäst. Ett kort sms kan kännas mer äkta än ett långt stycke där varje mening är genomtänkt.
+## Om du kände personen som har dött
@@ -31 +32 @@ Det som oftast hjälper är att bekräfta det som hänt utan att släta över de
-Var gärna konkret. "Jag kommer förbi med mat i morgon" är lättare att ta emot än "Hör av dig om du behöver något". Den senare är snäll, men den lägger ansvaret på någon som redan är trött, chockad eller överväldigad. Ett färdigt erbjudande sänker tröskeln att tacka ja.
+Var gärna konkret. "Vill du att jag lämnar mat vid dörren i morgon?" är lättare att ta emot än "Hör av dig om du behöver något". Den senare är snäll, men den lägger ansvaret på någon som redan är trött, chockad eller överväldigad. Ett färdigt erbjudande sänker tröskeln att tacka ja.
@@ -113 +114 @@ Många som sörjer försöker dessutom fungera utåt. De jobbar, svarar och bär
-Behöver du själv samla tankarna först kan det hjälpa att skriva ett utkast. Kort, enkelt och utan krav. Det behöver inte bli perfekt för att vara värdefullt. Ofta räcker det att den andra märker en enda sak: du försvann inte när det blev svårt.
+Behöver du samla tankarna först kan du skriva ett kort utkast. Du kan också läsa om [att lyssna utan att ta över ansvaret](/blogg/amne/oro-och-stress/empati-styrka-och-belastning). Om du själv har förlorat någon finns information och stöd i [1177:s text om sorg när någon har dött](https://www.1177.se/liv--halsa/psykisk-halsa/sorg-nar-nagon-har-dott/).
diff --git a/src/content/articles/sjalvkansla-och-sjalvbild/satta-granser.md b/src/content/articles/sjalvkansla-och-sjalvbild/satta-granser.md
index 99c6a80c..53d22227 100644
--- a/src/content/articles/sjalvkansla-och-sjalvbild/satta-granser.md
+++ b/src/content/articles/sjalvkansla-och-sjalvbild/satta-granser.md
@@ -3,2 +3,2 @@ type: article
-title: "Sätta gränser - så gör du utan skuld"
-description: "Att sätta gränser kan kännas svårt. Här får du lugna, tydliga sätt att säga nej, skydda din energi och minska skuld i vardagen."
+title: "Sätta gränser i vardagen – exempel på hur du kan säga nej"
+description: "Exempel på hur du kan tacka nej, be om tid och säga vad du behöver i en relation eller på jobbet."
@@ -13 +13,8 @@ draft: false
-Att sätta gränser är en grundläggande färdighet för psykiskt välbefinnande och hälsosamma relationer. Forskning visar att personer som upprätthåller sunda emotionella gränser har bättre förmåga att reglera sina känslor och reagera lugnare i stressiga situationer (Lucas \& Stone, 2020). Trots detta upplever en stor del av befolkningen svårigheter med gränssättning. En undersökning från Thriving Center of Psychology visade att 72 procent av deltagarna hade problem med att sätta hälsosamma gränser, ofta på grund av skuldkänslor eller upplevda förpliktelser (Lukin Center for Psychotherapy, refererad i Rtor.org, 2025). Denna artikel ger dig evidensbaserade verktyg för att kommunicera dina gränser på ett respektfullt och tydligt sätt.
+När du får en fråga och behöver tid kan du säga ”Jag behöver tänka på det och återkommer.” Om du redan vet vad du vill kan du säga det i en kort mening. Här är några exempel.
+
+- **Tacka nej:** ”Tack för att du frågade. Jag kan inte den här helgen.”
+- **På jobbet:** ”Jag kan ta den uppgiften. Vad ska jag prioritera om för att hinna?”
+- **I en nära relation:** ”Jag vill prata om det här. Jag behöver en paus och kan fortsätta om en halvtimme.”
+- **Om någon frågar igen:** ”Jag hör att det är viktigt för dig. Mitt svar är fortfarande nej.”
+
+Om orden är svåra att hitta kan du prova [övningen i icke-våldsam kommunikation](/ovningar/icke-valdsam-kommunikation) med en vardagssituation. Börja gärna med frågan ”Vad vill jag kunna säga i en mening?”
@@ -19 +26 @@ Gränser handlar i grunden om självomhändertagande och personligt ansvar. En g
-Forskning inom interpersonell kommunikation har identifierat att assertiv kommunikation, det vill säga förmågan att uttrycka sig tydligt och direkt samtidigt som man respekterar både sina egna och andras rättigheter, är kopplad till förbättrade relationer, minskad arbetsrelaterad stress och utbrändhet samt förbättrade symtom på ångest och depression (Speed et al., 2018; Rakos, 1991; Suzuki et al., 2009). Assertivitet innebär att hitta balansen mellan passivitet, där vi sätter andras behov före våra egna, och aggressivitet, där vi kör över andras behov för att tillgodose våra egna.
+Assertiv kommunikation innebär att uttrycka sig tydligt och direkt med respekt för både egna och andras behov (Speed et al., 2018; Rakos, 1991). Assertivitet innebär att hitta balansen mellan passivitet, där vi sätter andras behov före våra egna, och aggressivitet, där vi kör över andras behov för att tillgodose våra egna.
@@ -25 +32 @@ En av de vanligaste anledningarna till att människor undviker att sätta gräns
-Personer som växer upp i familjesystem där deras identitet definieras av hur väl de möter andras behov kan uppleva att varje handling av självprioritering känns som ett svek (Lukin, 2025). Detta mönster kan göra gränssättning extra svårt, då det aktiverar djupt rotade känslor av skuld och skam. Att förstå att dessa känslor ofta är inlärda reaktioner snarare än tecken på att man gör något fel är ett första steg mot att kunna sätta gränser utan att översvämmas av obehag. Om du vill ha en mer konkret steg-för-steg-guide med fokus på just skuld, läs Hur sätter man gränser utan att få dåligt samvete?.
+Personer som växer upp i familjesystem där deras identitet definieras av hur väl de möter andras behov kan uppleva att varje handling av självprioritering känns som ett svek (Lukin, 2025). Detta mönster kan göra gränssättning extra svårt, då det aktiverar djupt rotade känslor av skuld och skam. Att förstå att dessa känslor ofta är inlärda reaktioner snarare än tecken på att man gör något fel är ett första steg mot att kunna sätta gränser utan att översvämmas av obehag. Om du vill ha en mer konkret steg-för-steg-guide med fokus på just skuld, läs om [att sätta gränser när du får dåligt samvete](/blogg/amne/oro-och-stress/satta-granser-utan-daligt-samvete).
@@ -29 +36 @@ Personer som växer upp i familjesystem där deras identitet definieras av hur v
-Jag-budskap En av de mest etablerade teknikerna för assertiv kommunikation är användningen av jag-budskap, eller jag-satser, som ursprungligen utvecklades av psykologen Thomas Gordon (1970) inom ramen för Parent Effectiveness Training. Jag-budskap fokuserar på att förmedla ens egna tankar, känslor och behov på ett ärligt och icke-klandrande sätt. Forskning har visat att jag-satser signifikant minskar upplevelsen av fientlighet under konfliktsituationer, då sådana budskap uppfattas som mindre aggressiva än du-satser (Kubany et al., 1992; Howieson \& Priddis, 2015).
+Jag-budskap En av de mest etablerade teknikerna för assertiv kommunikation är användningen av jag-budskap, eller jag-satser, som ursprungligen utvecklades av psykologen Thomas Gordon (1970) inom ramen för Parent Effectiveness Training. Jag-budskap fokuserar på att förmedla ens egna tankar, känslor och behov på ett ärligt och icke-klandrande sätt. I en studie om tänkta konfliktsamtal bedömde deltagarna att öppningar i jag-form var mindre benägna att få mottagaren att gå i försvar än öppningar i du-form (Rogers et al., 2018).
@@ -59 +66 @@ En annan fallgrop är att ställa frågor istället för att göra uttalanden. A
-Det är viktigt att vara förberedd på att gränssättning inte alltid mottas väl. Vissa personer kan reagera med besvikelse, ilska eller försök att övertyga dig att ändra dig. I dessa situationer är det hjälpsamt att komma ihåg att du har rätt till dina gränser oavsett andras reaktioner. Du ansvarar för att kommunicera dina behov tydligt och respektfullt, men du kan inte kontrollera hur andra väljer att reagera. [Svårt att säga nej?](https://www.mittpsyke.se/blogg/svart-att-saga-nej)
+Det är viktigt att vara förberedd på att gränssättning inte alltid mottas väl. Vissa personer kan reagera med besvikelse, ilska eller försök att övertyga dig att ändra dig. I dessa situationer är det hjälpsamt att komma ihåg att du har rätt till dina gränser oavsett andras reaktioner. Du ansvarar för att kommunicera dina behov tydligt och respektfullt, men du kan inte kontrollera hur andra väljer att reagera. Du kan läsa vidare om [varför det kan vara svårt att säga nej](/blogg/svart-att-saga-nej).
@@ -67,5 +74 @@ Att sätta gränser på ett tryggt sätt handlar om att kommunicera dina behov t
-👉 [Skriv av dig anonymt och få klarhet i tankarna](https://www.mittpsyke.se/chatta-anonymt)
-
-## Relaterad läsning
-
-Hur sätter man gränser utan att få dåligt samvete? Hur säger man nej på ett snällt sätt? Vad gör man när någon inte respekterar ens gränser? Referenser
+## Referenser
@@ -73 +76 @@ Hur sätter man gränser utan att få dåligt samvete? Hur säger man nej på et
-Bower, S. A., \& Bower, G. H. (1991). Asserting yourself - A practical guide for positive change (2nd ed.). Da Capo Press. Calhoun, E. L. (2025, 9 februari). From shame to strength - Understanding boundary collapse in relationships. Elie Losleben Calhoun. https://www.elielosleben.com/articles/2024/11/29/from-shame-to-strength-understanding-boundary-collapse-in-relationships Centre for Clinical Interventions. (2008). Assert yourself! Government of Western Australia, Department of Health. https://www.cci.health.wa.gov.au Gordon, T. (1970). Parent effectiveness training - The proven program for raising responsible children. Three Rivers Press. Howieson, J., \& Priddis, L. (2015). I understand you feel that way, but I feel this way - The benefits of I-language and communicating perspective during conflict. PeerJ, 3, e1163. https://doi.org/10.7717/peerj.6286 Kubany, E. S., Bauer, G. B., Muraoka, M. Y., Richard, D. C., \& Read, P. (1992). Impact of labeled anger and blame in intimate relationships. Journal of Social and Clinical Psychology, 14(1), 53–60. Lewis, H. B. (1971). Shame and guilt in neurosis. International Universities Press. Lucas, T., \& Stone, S. (2020). Emotional boundaries and emotion regulation in adults. Psychiatry Research, 292, 113312. PuddleDancer Press. (2024). NVC boundaries. Nonviolent Communication. https://nonviolentcommunication.com/learn-nonviolent-communication/nvc-boundaries/ Rakos, R. F. (1991). Assertive behavior - Theory, research, and training. Routledge. Rosenberg, M. B. (2015). Nonviolent communication - A language of life (3rd ed.). PuddleDancer Press. Smith, M. J. (1975). When I say no, I feel guilty. Dial Press. Speed, B. C., Goldstein, B. L., \& Goldfried, M. R. (2018). Assertiveness training - A forgotten evidence-based treatment. Clinical Psychology - Science and Practice, 25(1), e12216. https://doi.org/10.1111/cpsp.12216 Suzuki, E., Inoue, A., Tsutsumi, A., Sakata, K., \& Shimazu, A. (2009). Effects of workplace and individual factors on work-related injury and absence behavior. Industrial Health, 47(6), 597–607. Tangney, J. P., \& Dearing, R. L. (2004). Shame and guilt. Guilford Press. The Phoenix Institute. (1982). The assertive workbook - A guide to assertive behavior (4th printing). The Phoenix Institute.
+Bower, S. A., \& Bower, G. H. (1991). Asserting yourself - A practical guide for positive change (2nd ed.). Da Capo Press. Calhoun, E. L. (2025, 9 februari). From shame to strength - Understanding boundary collapse in relationships. Elie Losleben Calhoun. [Calhouns artikel](https://www.elielosleben.com/articles/2024/11/29/from-shame-to-strength-understanding-boundary-collapse-in-relationships) Centre for Clinical Interventions. (2008). Assert yourself! Government of Western Australia, Department of Health. [Centre for Clinical Interventions](https://www.cci.health.wa.gov.au) Gordon, T. (1970). Parent effectiveness training - The proven program for raising responsible children. Three Rivers Press. Kubany, E. S., Bauer, G. B., Muraoka, M. Y., Richard, D. C., \& Read, P. (1992). Impact of labeled anger and blame in intimate relationships. Journal of Social and Clinical Psychology, 14(1), 53–60. Lewis, H. B. (1971). Shame and guilt in neurosis. International Universities Press. PuddleDancer Press. (2024). NVC boundaries. Nonviolent Communication. [PuddleDancer Press](https://nonviolentcommunication.com/learn-nonviolent-communication/nvc-boundaries/) Rakos, R. F. (1991). Assertive behavior - Theory, research, and training. Routledge. Rogers, S. L., Howieson, J., & Neame, C. (2018). I understand you feel that way, but I feel this way: the benefits of I-language and communicating perspective during conflict. PeerJ, 6, e4831. [Fulltext i PubMed Central](https://pmc.ncbi.nlm.nih.gov/articles/PMC5961625/) Rosenberg, M. B. (2015). Nonviolent communication - A language of life (3rd ed.). PuddleDancer Press. Smith, M. J. (1975). When I say no, I feel guilty. Dial Press. Speed, B. C., Goldstein, B. L., \& Goldfried, M. R. (2018). Assertiveness training - A forgotten evidence-based treatment. Clinical Psychology - Science and Practice, 25(1), e12216. [Clinical Psychology: Science and Practice](https://doi.org/10.1111/cpsp.12216) Tangney, J. P., \& Dearing, R. L. (2004). Shame and guilt. Guilford Press. The Phoenix Institute. (1982). The assertive workbook - A guide to assertive behavior (4th printing). The Phoenix Institute.
```
