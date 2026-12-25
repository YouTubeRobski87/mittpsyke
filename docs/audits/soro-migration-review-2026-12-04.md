# MittPsyke – Soro-migrering för slutgranskning

Arbetskopian utgår från origin/main på 6e7648cd35e62c23f130283f54c4913a98859af2. Rapportsnapshot 4 december 2026. Migreringen är lokal i codex/soro-diary-local.

## Avstämning av innehåll

- 94 arkivposter har en egen rad i soro-migration-manifest-2026-12-04.json. 72 publiceras på sina historiska canonical-adresser. 21 behåller befintliga omdirigeringar och originalen finns kvar i arkivet. En post är enbart arkiverad enligt ägarens beslut.
- Majartikeln om anonym chatt äger /blogg/chatta-anonymt-utan-konto. CMS-frontmatter bevarar Soros originaltitel och ingress. Sidans tidigare redaktionella titel- och ingressundantag används fortsatt på den publika adressen. Aprilversionen finns kvar separat i arkivet utan ny publik adress.
- Den befintliga F2-filen behölls. Övriga 71 migrerade texter och deras originalbilder tillkom utan överskrivning av de tidigare CMS-artiklarna. Manifestet innehåller ursprungsdatum, käll- och bildhash, avsedd slutadress samt dokumenterade länkjusteringar.
- Importen behåller synlig artikeltext, publiceringsdatum och ursprungliga bildbytes. Tekniska representationer byttes från HTML till CMS-redigerbar Markdown. Den befintliga artikelmallen äger sidans enda H1. Föråldrade, felstavade eller felaktigt formade länkadresser rättades bara när den faktiska destinationen kunde fastställas. Manifestet redovisar varje sådant byte. Ingen länktext eller brödtext skrevs om.
- En källslug innehöll /blogg/ som prefix. Canonical byggs med samma slugnormalisering som den tidigare serverrutten. Dubbletter av de migrerade artiklarna på /blogg/amne/{ämne}/{slug} returnerar 404. Artikelämnena länkar direkt till respektive canonical.
- Lokal katalog driver artikelrutt, bloggindex, sök och sitemap. Innehåll som är markerat som utkast filtreras bort. Sitemap vägrar svara 200 om ett publicerat mål i manifestet saknas, en artikelfil är ogiltig eller flera artiklar delar canonical. Soro-klienten, webbläsarembedet och det nätberoende indexeringsskriptet togs bort eller ersattes med den lokala katalogens publika ytor.
- F3–F9 hanteras separat. De äldre omnämnandena av Soro i integritets- och leverantörstexter har därför lämnats till den etappen.

## Olöst historisk adress

Originalet till **Ta första hjälpsamma steget i lugn takt** hittades inte. Git-sökningar över alla lokala refs hittade titel och slug i den historiska indexeringsrapporten och insamlade referenser, utan en artikeltext. Det publika Soro-arkivet innehåller ingen post. Waybacks publika uppslag gav ingen sparad sida för www eller apex. En tillgänglig lokal gzip-databasbackup söktes efter exakt titel och slug utan att skriva ut data. Inga träffar hittades. Personliga MittPsyke-dataexporter behandlades inte som redaktionella källor.

Adressen /blogg/ta-forsta-hjalpsamma-steget-i-lugn-takt returnerar 404 i den lokala implementationen. Den finns dokumenterad i manifestet och är utanför webbplatskartan tills ett original hittas eller ett separat redaktionellt beslut fattas. Ingen ersättningstext eller godtycklig omdirigering har skapats.

## Verifiering

- HTTP-genomgången kördes mot den lokala produktionsservern med Soro och den tidigare bildvärden blockerade. Inga anrop försökte nå värdarna. Bloggindex och sök gav också HTTP 200. Genomgången gav 200, exakt en självpekande canonical och frånvaro av noindex på alla 270 sitemap-adresser. Samtliga 72 publicerade migreringar jämfördes mot arkivets synliga text och länklista. Bildhash matchade för 72 av 72, och samtliga 21 befintliga omdirigeringar gav 301 till de dokumenterade målen.
- Den befintliga Linux-kedjan kördes lokalt med npm ci, AI-utvärdering (130 passerade), typkontroll (0 fel och varningar), statisk schemakontroll och npm run build (3 285 passerade enhetstester, 8 överhoppade enligt testsuitens egna villkor och färdigt produktionsbygge). GitHub-kedjans valfria livekontroll av Supabase saknade motsvarande konfigurerade repovariabler och kördes inte.
- Den fulla webbläsarkörningen gick inte helt grön i den lokala miljön. Linux gav 61 passerade tester och ett fel vid Chrome CDP-start i testsuiten för dagboksutkast, vilket hindrade dess fem fall från att köras. I Windows gick en ren checkout av main också rött i samma dagbokssvit, med fel vid hydrering och kontroll av ett statusmeddelandes placering. Utfallen var inte identiska. Ingen produktändring utanför migreringen gjordes för att påverka sviten. Kör om full GitHub CI före merge.
- Git-diffen är kontrollerad med git diff --check. Förändringen väntar på granskning och är inte installerad i produktion.

## Återställning och drift

1. Spara det verifierade produktionspaketet och ett komplett XML-svar när utrullningen senare godkänns. Behåll kopior av den lokala artikelkatalogen, bildfilerna, manifestet och de normala deploy-referenserna. Publicera katalog och sitemap i en och samma version.
2. Efter separat godkänd deploy, kontrollera apex och www, samtliga migrerade canonical-adresser, de befintliga omdirigeringarna och att sitemap exakt motsvarar den aktuella publicerade katalogen. Kontrollera efterfrågade bilder och att listan och sök matchar samma katalog. En avvikelse eller oväntad 5xx är skäl att stoppa en utrullning.
3. Vid återställning, byt artikelrouter, publiceringskatalog och sitemap tillsammans till den senaste validerade lokala versionen. Purga berörda publika cacheposter först efter versionbytet. Om en validerad komplett katalog saknas, behåll 503 och no-store för sitemap i stället för att leverera ett ofullständigt 200-svar. Ursprungsversionen på main kan återställa övrig tidigare funktion, men har kända Soro-relaterade 502/503. Återställningskopian i arkivet ska inte publiceras som en egen reservsajt.
4. Genomför inga destruktiva ändringar i arkivet. Arkivposterna som motsvarar legacy och aprilversionen ska kunna kontrolleras även efter en framtida deploy.

Ingen commit, push eller deployment har gjorts.
