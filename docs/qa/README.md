# QA-underlag

Rapporter från granskningar och korrigeringar. Varje fil står på egna ben: mätvärden, vad som ändrades och varför, och vad som inte kunnat verifieras.

## Återblick — AI-urval inför sammanställningar (PR #318)

Arbetet gjordes i tur och ordning, och rapporterna hänger ihop i samma följd.

| Dokument | Innehåll |
|---|---|
| [Slutleverans](2027-01-02/aterblick-ai-urval-slutleverans.md) | **Börja här.** Slutlig implementation, P2-korrigeringen, synken med main, testresultat och GO/NO-GO |
| [BOB:s oberoende produktgranskning](2027-01-02/bob-produktgranskning-2027-01-02.md) | Granskning mot live efter driftsättningen. 0 helt godkända, 0 helt underkända, 14 blockerade testfall. Arkiverad oförändrad, med BOB:s egna skärmbilder i `2027-01-02/underlag/` |
| [Linux-CI: rotorsak och korrigering](2027-01-02/aterblick-ai-urval-linux-ci-korrigering.md) | Varför CI föll på Linux men var grönt på Windows, och hur det mättes fram |
| [Slutbeslut](2027-01-02/aterblick-ai-urval-slutbeslut.md) | Codex oberoende slutgranskning |
| [Avslutande korrigering](2027-01-02/aterblick-ai-urval-avslutande-korrigering.md) | Sticky-raden, överflödet vid 320 px och 200 % text, P3-punkter |
| [Slutkorrigering](2027-01-01/aterblick-ai-urval-slutkorrigering.md) | Avgränsad korrigering efter omgranskningen |
| [Korrigering](2027-01-01/aterblick-ai-urval-korrigering.md) | Första korrigeringsrundan |
| [Codex slutgranskning](2027-01-01/aterblick-ai-urval-codex-slutgranskning.md) | Tredje granskningen |
| [Codex omgranskning](2027-01-01/aterblick-ai-urval-codex-omgranskning.md) | Andra granskningen |
| [Codex granskning](2027-01-01/aterblick-ai-urval-codex-review.md) | Första granskningen |

Skärmbilderna ligger i `2027-01-01/bilder/` och `2027-01-02/bilder/`. De visar syntetiska dagboksanteckningar ur testfixturen, inga riktiga.

## Öppen teknisk skuld

| Dokument | Innehåll |
|---|---|
| [Den parallella testgaten är instabil](2027-01-02/teknisk-skuld-parallell-testgate.md) | Befintliga testfiler faller oregelbundet, även i baslinjen. Ingen fastställd rotorsak |
| [#320](https://github.com/YouTubeRobski87/mittpsyke/issues/320) **P1** | Sidhuvudet går utanför skärmen vid 200 % textförstoring. Plan i [docs/planning](../planning/issue-320-tillganglighet.md) |
| [#322](https://github.com/YouTubeRobski87/mittpsyke/issues/322) **P2** | Ingen väg tillbaka till Mina reflektioner från samtyckesinställningen |
| [#323](https://github.com/YouTubeRobski87/mittpsyke/issues/323) **P3** | Tomläget i Min utveckling förklarar inte vad som saknas |

## Produktgranskning

| Dokument | Innehåll |
|---|---|
| [Prioritering och status 2027-01-01](2027-01-01/prioritering-och-status.md) | Publik sammanställning av P2- och P3-observationer |
