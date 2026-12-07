# MittPsyke – Slutrapport för F1–F9

7 december 2026. F1–F8 finns i den verifierade main-revisionen `aab0fd0510380fbf419833b53a81d7f39e5a24d5`. F9 ligger i arbetsytan på `codex/f9-search-intent` för slutgranskning. Den här rapporten sammanfattar leveranserna och deras verifieringsgränser. [Senaste gröna main-CI i granskningen](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/47757482301)

## Implementerat per fynd

| Fynd | Leverans |
| --- | --- |
| F1 Webbplatskarta | Sitemap gick från 503 när den externa Soro-listan ändrade format till en lokalt katalogdriven karta. F9 verifierade 270 direkta HTTP 200-svar, självpekande canonical och frånvaro av noindex på sitemap-adresserna. [Soro-migreringen](soro-migration-review-2026-12-04.md) · [Publik sitemap](https://mittpsyke.se/sitemap.xml) |
| F2 Historisk dagboksadress | /blogg/anonym-dagbok-online återställdes som separat artikel med egen canonical. Soro-manifestet redovisar 94 poster, varav 72 på historiska canonical-adresser. F9 verifierade den gamla dagboksadressens 200 och canonical utan att slå ihop den med skrivlandningen eller guiden. [Migreringsmanifest](soro-migration-manifest-2026-12-04.json) · [Historisk dagboksartikel](https://mittpsyke.se/blogg/anonym-dagbok-online) |
| F3 Integritetsinformation | Publik copy skiljer lokalt dagboksskrivande, AI-chatt och valt sparande på konto. F9:s skrivstart och länktexter följer samma uppdelning. [F3-rapport](f3-privacy-consistency-2026-12-04.md) |
| F4 Redaktionellt källstöd | Depressionsguider och ADHD-läkemedelsartikeln fick precisare copy och verifierade källhänvisningar. F9 ändrar inga av de berörda medicinska texterna. [F4-rapport](f4-editorial-source-quality-2026-12-04.md) |
| F5 Metadata | Delade och lokala metadataägare samordnades. F9 verifierade enkla canonical, title, description och OG-bild på hela webbplatskartan samt genom webbläsarprov i de ändrade vyerna. [F5-rapport](f5-metadata-deduplication-2026-12-06.md) |
| F6 Bildoptimering | Responsiva artikelbilder minskar överföringen och bevarar äldre bildadresser. F9:s kodändringar berör ingen bildhantering. ADHD-artikelns route och delningsbildfält ingår i webbläsarprovet. [F6-rapport](f6-image-optimization-2026-12-06.md) |
| F7 och F7A Integritet i drift | Integritetsgranskningen följdes av aktuell serverbaserad kontroll av hälsosamtycke i chatten och tillåtelselistor för QR-analys. F7A:s riktade tvåfliksprov och publik produktionskontroll återges i F8-rapporten. Inloggat produktionsprov med behörigt syntetiskt konto och externa leverantörers inställningar ligger kvar som tidigare kontrollpunkter. F9 gör inga ändringar i dessa flöden. [PR #200](https://github.com/YouTubeRobski87/mittpsyke/pull/200) · [F8:s verifiering av F7A](f8-user-experience-2026-12-07.md#utgångsläge-och-f7a) |
| F8 Användarupplevelse | AI-märkning före chattlänkar, Återblicksbenämning, tydligare berättelseflöde, profiltooltip och fiktivt månadsexempel på startsidan. F8 är mergad och driftsatt enligt ägarens verifiering. F9 lämnar startsidans exempel och den levande världen orörda. [F8-rapport](f8-user-experience-2026-12-07.md) · [PR #201](https://github.com/YouTubeRobski87/mittpsyke/pull/201) |
| F9 Sökintention | Samtliga 270 adresser inventerades och jämfördes med en verklig historisk Search Console-export. Förbättringarna förtydligar dagbok, Återblick och reflektion över tid genom riktad text, internlänkar och metadata. [F9-rapport](f9-search-intent-2026-12-07.md) · [Inventering](f9-sitemap-inventory-2026-12-07.csv) |

Sitemap, routing, den levande världen, databehandling, samtycke, analysmotor och bildoptimering har ingen F9-diff. Förändringen avser fem källfiler för publikt innehåll samt granskningsunderlaget. Den verkliga trafikeffekten och eventuell konkurrens mellan URL:er behöver följas upp med sökfråga och landningssida i samma dataset när det finns tillgängligt.

## Verifierat i produktion

- Alla 270 sitemap-adresser svarade direkt med HTTP 200, hade en självpekande canonical och saknade noindex. Den historiska F2-adressen ingick i provet.
- F8:s publika månadsexempel kunde läsas i HTML. Produktionen visade även det publika F7A-beteende för QR och analys som dokumenteras i F8-rapporten.
- F9:s kod och ändrade texter har verifierats lokalt. Produktionsprovet i F9 är baslinjen från före F9.

## Återstående manuella kontroller

- Om produktion ska verifieras vidare för F7A, prova återkallelse efter inloggning med ett behörigt syntetiskt konto. Bekräfta de kvarvarande leverantörsinställningarna enligt F7A:s ägarchecklista.
- Efter godkänd publicering av F9, kontrollera de berörda ingångarna, sitemap och delningsfält i produktion. Följ sedan organisk trafik med ett aktuellt Search Console-underlag där sökfråga och landningssida kan jämföras.
- Slutgranska PR:n före merge eller driftsättning.
