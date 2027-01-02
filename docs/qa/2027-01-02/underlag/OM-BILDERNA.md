# Om bilderna i den här mappen

Bilderna är BOB:s egna skärmbilder från den oberoende produktgranskningen 2027-01-02. De ligger här så att länkarna i `../bob-produktgranskning-2027-01-02.md` fungerar. Rapporttexten är oförändrad.

## Maskering

I `01-aterblick-inloggad-grind.jpg` och `03-mina-reflektioner.jpg` är **profilbokstaven i avatarcirkeln maskerad** med en helt ogenomskinlig svart ruta. Det var det enda personliga spåret i bildpaketet: ingen dagbokstext, ingen e-postadress, inget namn och inga nycklar förekommer i någon av bilderna.

| Bild | Maskerad yta |
|---|---|
| `01-aterblick-inloggad-grind.jpg` | 42 × 42 px vid x 1209–1250, y 17–58 |
| `03-mina-reflektioner.jpg` | 43 × 43 px vid x 1237–1279, y 17–59 |

Maskeringen är inbränd i bildfilen, inte ett överlägg. Resten av bilderna är oförändrade i innehåll. De två filerna är omkodade som JPEG med kvalitet 92 vid sparandet, vilket är den enda tekniska skillnaden utöver rutan. `05`, `06` och `07` är helt orörda originalfiler.

## Om versionshistoriken

**Maskeringen tar inte bort de omaskerade originalen ur Gits historik.** De laddades upp i ett tidigare steg på grenen `docs/bob-granskning-arkiv` och finns kvar i den grenens historik och i pull requestens tidslinje, även efter den här ändringen. En ny commit lägger till ett nytt tillstånd, den raderar inte ett tidigare.

Fullständig borttagning kräver att grenen skrivs om eller tas bort innan den mergas, och att GitHub ombeds rensa kvarvarande objekt. Avvägningen är att det som röjdes är en enda profilbokstav från ett dedikerat QA-konto.
