# MittPsyke – oberoende produktgranskning av Återblicks AI-urval

**Datum:** 2027-01-02, cirka 10:56–11:00 svensk tid (CET).  
**Plan:** Godkänd testplan 2027-01-01, reviderad med hela dagboken, 0–4/5/40 och nollställt godkännande. AB-01–AB-14.  
**Miljö:** https://mittpsyke.se, moln-Chromium, utloggad och tidigare autentiserad dedikerad QA-session.  
**Beslut:** **Otillräckligt underlag för oberoende GO för AI-urvalet i produktion.** Ingen verifierad kritisk incident i den faktiskt åtkomliga desktopvyn. Detta är inte ett beslut att återställa driften; det betyder att produktgranskningen inte kan godkänna de ännu oprövade delarna.

## 1. Sammanfattning

- **Akut hjälp fungerar i publik och inloggad desktopvy före samtycke.** Dialogen visar 112, Mind 90101, Bris, 1177 och Stödlinjer.se. Fokus går till stängknappen; Escape stänger och återför fokus till Akut hjälp. Ingen kontakt initierades.
- **Det rapporterade överflödet vid 320 px/200 % text är fortfarande öppet för oberoende verifiering.** Jag kunde inte ställa in dessa mått i molnwebbläsarens tillåtna gränssnitt. Kortkommandot för browserzoom ändrade inte uppmätt viewport, rotstorlek eller DPR. Desktopresultatet friar inte mobilfallet. Åtkomst till Akut hjälp i just det problemfallet är obekräftad.
- QA-kontot visade **0 dagboksinlägg**, inget aktivt hälsodatasamtycke och inget AI-reflektionssamtycke. AI-urvalet var inte synligt i Min utveckling. Jag stannade före alla samtyckes- och dataändringar. Inga nya anteckningar, inga sparade samtycken och inga AI-genereringsanrop.
- GitHub bekräftar merge #318 på angiven commit samt grön CI på samma commit. Kod och Codex fixturbevis ger stöd åt datum, antalsgränser, samtycke och responsivitet i den nya komponenten, men ersätter inte full app eller produktionsprov.
- Ingen ny oberoende verifierad P1/P2 i åtkomlig vy; två tidigare observationer reproducerades (P2 samtyckesväg till Mina reflektioner och P3 tomläget i Min utveckling). Det är inte ett friskintyg för AI-urvalet.

## 2. Versionsidentitet och bevisnivå

| Uppgift | Status |
|---|---|
| Commit `44cea3036c5a0db28caa2e18d08bb72c1adb2870` | Robban angav; verifierad i GitHub: [merge #318](https://github.com/YouTubeRobski87/mittpsyke/commit/44cea3036c5a0db28caa2e18d08bb72c1adb2870). |
| Deploy `dep-dcscbbm8bjmc7388sip0`, live 10:42 CET | Uppgift från Robban. Exakt aktiv Render-revision/deploy-ID har inte oberoende bekräftats i denna körning. Den åtkomliga sajten svarade. |
| CI | Självständigt hämtad GitHub Actions-status för angiven merge-SHA, push: [CI #53278540070](https://github.com/YouTubeRobski87/mittpsyke/actions/runs/53278540070), completed/success. Inte en egen omkörning eller granskning av alla loggar. |
| Codex slutverifiering | [Slutbeslut 2 januari](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/docs/qa/2027-01-02/aterblick-ai-urval-slutbeslut.md), läst på merge-SHA. Riktad, syntetisk fixtur, inte live. |
| Claude slutleverans | [Slutleverans](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/docs/qa/2027-01-02/aterblick-ai-urval-slutleverans.md), läst på merge-SHA. |
| Parallell testgate | [Öppen teknisk skuld](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/docs/qa/2027-01-02/teknisk-skuld-parallell-testgate.md). Lokala fel finns även i baslinje; rotorsak okänd. Tidigare fokusassertion efter Escape är inte bevisat löst. |

**Bevisetiketter:** Live = egen observation i verklig webbplats. Kod = egen läsning av exakt GitHub-commit; ej exekverat. Codex/Claude = tidigare rapporterat testbevis, ej egen omkörning. Rapporten betraktar aldrig en testfil eller grön CI som ett komplett produktionsprov.

### Separat kod-/fixturevidens (ej egen testkörning)

- [Konstanter](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/src/lib/progress-period-summary.ts#L6-L16): minimum 5 och förhandsurvalstak 40; som testdata behövs kvalificerande anteckningar (minst tre ord om humör saknas), inte en ensam QA-etikett.
- [Urval/server](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/src/lib/server/progress-period-summary.ts#L120-L199): filtrerar enligt befintliga regler, sorterar och sprider poster över tid, begränsar till 40, kortar text och beräknar datum från faktiskt inkluderade poster efter bortval. Hela dagboken avser befintliga urvalsregler och hämtningstak, inte att samtliga anteckningar skickas.
- [Klient](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/src/lib/components/progress/PeriodSummaryCard.svelte#L225-L326): förhands-GET utan periodparameter; generation spärrad före bekräftelse och vid färre än 5. [Information och kontroll](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/src/lib/components/progress/PeriodSummaryCard.svelte#L655-L733) säger uttryckligen att hela dagboken är underlag och sidans periodval inte påverkar det. Uppdaterat godkännande, datumintervall, separat AI-grind och vägar ut framgår i koden, men kunde inte ses live i QA-kontot.
- [Endpoint](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/src/routes/api/diary/insights/period-summary/+server.ts#L99-L141): godkännande och snapshot, minst 5 efter bortval, separata samtyckes-/kvotvillkor. Ingen endpoint anropades direkt av mig. Ingen avsiktlig felrespons framkallades live.
- [Browserfixtur](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/tests/runtime/period-summary-selection.browser.test.ts#L205): mäter nu även samtyckesrutans effektiva yta och knapp mot 44 × 44; [520–532](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/tests/runtime/period-summary-selection.browser.test.ts#L520-L532) mäter 40, 0/40/spärr, återval. [653–720](https://github.com/YouTubeRobski87/mittpsyke/blob/44cea3036c5a0db28caa2e18d08bb72c1adb2870/tests/runtime/period-summary-selection.browser.test.ts#L653-L720) kontrollerar 38/40, ändrade första/sista datum, listan, nollställt godkännande, korrekt mockad POST, 403, fokus och vägar ut. Det är inte bekräftelse att varje gräns 1–5, 41+ och samma dataset i 30/90/180-dagarsvyn körts end-to-end.
- Riktad Codex-körning rapporterade 14 skärmfall plus stabilitet/avmontering, totalt 16 interna fall, godkända; ny **30 %-gräns för fastnålad rad**. 390×700 med 34 px rottext: 203 px (29 %) sticky; 390×667: 203 px (30,4 %) statisk, fullt nåbar via scroll. Vid 320×600/480 även statisk. Detta är en dokumenterad ändring av layoutstrategi efter den första rapporten; statiskt reservläge är rimligt om alla kontroller kan nås. Tidigare rapporterade 160 px är inte ett aktuellt styrkt fast höjdtak. Verklig användning och publik överflödesobservation kvarstår att verifiera.
- Claude rapporterade slutleverans med Visa hela texten för alla poster (inklusive korta radbrutna texter), 36 presentationstester och grön PR-CI. Lokal parallell svit röd; ingen full skärmläsarverifiering, native browserzoom eller coarse pointer verifierad av Codex. Ingen egen fixtur kördes eftersom planen kräver separat godkännande för sådan miljö.

## 3. Egen liveobservation: publik Återblick och Akut hjälp

**Repro:** logga ut från dedikerat QA-konto, öppna `/framsteg`, välj Mina insikter, Humör och mönster, Min utveckling; återgå. Vid desktop öppna Visa exempelunderlaget, därefter Akut hjälp med tangentbord. 

| Mätning | Uppmätt |
|---|---|
| Viewport (publik, normal) | 1363 × 936 CSS-px, DPR 1, rottext 17 px |
| Dokumentets clientWidth / scrollWidth | 1348 / 1348 px, inget horisontellt överflöde i denna baslinje |
| Akut hjälp, första mätning | x=974,84, y=16,25, 129,66 × 44 CSS-px, helt inom viewport |
| Efter omladdning | x=962,44, y=16,25, samma storlek; helt inom viewport |
| Försök att förstora (Ctrl+plus två gånger) | Måtten/DPR/rottext oförändrade; 200 % har **inte** uppnåtts |
| 320 px + 200 %, 375/390/768 px, 400 % browserzoom | Ej verifierade; saknar styrning i tillgängligt webbläsargränssnitt. Native 200 % text, verklig coarse pointer, skärmläsare ej verifierade. |

Publik sida märker exemplen som påhittade och säger att egen återblick kräver konto. De tre flikarna gick att öppna; Visa exempelunderlaget visade ytterligare fyra fiktiva exempelmeningar och bytte till Dölj exempelunderlaget. Den publika Min utveckling beskrev endast att veckor och kvällar visas med konto. Ingen AI-genereringskontroll för gästen, vilket inte i sig är ett fel.

**Tangentbord:** efter omladdning gick Tab via Hoppa till innehåll → startsida → Dagbok → Återblick → Chatta med AI → Läs → Så fungerar det → Sök → Akut hjälp → Kontakt → Logga in. Akut hjälp kunde aktiveras med Enter och fokus sattes på Stäng akut hjälp. Escape stängde modalen och `document.activeElement` var länken Akut hjälp. Gjorde inga telefonsamtal eller externa kontaktåtgärder.

![Publik Återblick i desktop](underlag/05-publik-aterblick.jpg)

![Publik Akut hjälp, öppnad modal i desktop](underlag/07-publik-akut-hjalp.jpg)

### Känd avvikelse (Robbans rapport, inte egen reproduktion)

**P2 rapporterat:** publik `/framsteg`, CSS-bredd 320 px + 200 % textförstoring ger horisontellt överflöde. Eget resultat: **Blockerat vid exakt angivna förhållanden**. Akut hjälp fungerar normal desktop; det säger inget säkert om den förstorade smala vyn.

**Nästa test:** i riktig 320 CSS-px viewport, 200 % textstorlek, dokumentera `clientWidth`, `scrollWidth`, första element som går utanför viewport, och knappens x/y/bredd/höjd samt faktisk träffyta. Prova skärmens första vy, vertikal scroll, Tab/Enter, popupens samtliga kontaktvägar samt Escape/fokus. Testa också 320/375/390 vid 100 % och 400 % zoom som separata kontrollfall. Om Akut hjälp inte går att hitta/aktivera eller dialogens kritiska länkar inte kan nås ska det bedömas som **P1**. Om endast omflödet brister men stödvägen fungerar: P2. Förslag: lokalisera det överflödande elementet och lös omflödet där (t.ex. tillåt flex-/gridbarn att krympa, låt lång text radbryta) i stället för att dölja horisontell overflow globalt. Ändra inget utan godkännande.

## 4. Egen liveobservation: inloggad QA-session

1. Startsida → Till Min sida → Återblick (kortet i huvudnavigationen). Profilmenyn låg kvar inloggad, visade 0 dagboksinlägg och 0 chattsessioner. Ingen ny inloggning behövdes; tidigare P2 om första inloggade header är inte omtestad genom ny autentisering.
2. `/framsteg` öppnades på Mina insikter. Den regelbaserade analysen har en hälsodatagrind: ”Jag samtycker och vill se analysen”. Jag klickade inte. Desktop 1363×936, dokument 1348/1348 px; Akut hjälp 129,66×44 px; **hälsogrindens** knapp 290,92×45,05 px. Detta är inte AI-urvalets ConsentGate och visar inte dess ytor.
3. Akut hjälp gick att öppna före samtycke, fokus på stängknappen och efter Escape tillbaka på Akut hjälp. Inga länkar aktiverades.
4. 3 månader, 6 månader och 30 dagar gick att välja; respektive knapp fick `aria-pressed=true`. Humör och mönster och Min utveckling gick att öppna. Inget AI-förhandsurval var synligt; Min utveckling gav bara texten ”Veckor och kvällar visas bara om du har valt det. Du kan göra det under Mina insikter.”
5. Mina reflektioner → Gå till inställningar: inställningsavsnittet bekräftade både **inget aktivt samtycke för känsliga uppgifter** och **inget aktivt samtycke för AI-reflektioner i dagboken**. Det beskriver AI-reflektionen som frivillig och urvalet granskas/godkänns inför varje anrop. Inga inställningar ändrades. 
6. Loggade ut normalt från QA-sessionen för den publika kontrollen. Den publika vyn sparades som avslutande läge. Ingen innehålls-, samtyckes-, dagboks-, kvot-, kod-, drift- eller databasadministrativ ändring genomfördes. Normal sessionshantering var enda autentiseringsåtgärden.

![Inloggad Återblick med regelbaserad hälsodatagrind](underlag/01-aterblick-inloggad-grind.jpg)

![Mina reflektioner, blockerad före hälsodatasamtycke](underlag/03-mina-reflektioner.jpg)

**Blockerare:** befintligt QA-konto har inga fiktiva sparade poster och inget samtycke. Ett klick på hälsogrinden skulle spara samtycke och nya anteckningar skulle skriva data; det strider mot planen. Därför kan det nya AI-urvalets livefunktion inte verifieras i detta tillstånd. Jag testade inte verkliga användare, försökte inte kringgå grinden, och skickade ingen syntetisk eller verklig anteckning till AI.

## 5. AB-01–AB-14 – status och acceptans

Status för **hela testfallet**, inte bara delprov: **Blockerat** betyder att någon obligatorisk kontroll inte kunnat utföras med tillåtna data, behörigheter eller hjälpmedel. För varje rad anges vad som faktiskt gjordes och vad som krävs för godkännande. Samtliga 14 bedömda, **0 helt godkända, 0 självständigt underkända som hela testfall, 14 blockerade**; några har godkända desktopdelprov. P1/P2/P3 här är planens prioritet vid relevant fel, inte att alla blockerade utgör fel.

| ID / prio | Live: eget delprov/utfall | Kod och tidigare testbevis (se §2) | Status och kvarvarande kontroll |
|---|---|---|---|
| AB-01 P1 | 30/3 mån/6 mån knappar svarade. Inget AI-urval visades. | Datum härleds från markerade; 38/40 och ändrade datum i fixtur. | **Blockerat**: samma dataset äldre än 180 dagar i alla tre vyer; bortval, återval, ändring efter godkännande. |
| AB-02 P1 | 0 sparade poster; inte samma sak som 0 markerade i förhandsurval. | Min 5/max 40 i kod; fixtur 40→0 blockerad→40. Servern kapar enligt urvalsregler. | **Blockerat**: verklig jämförelse vid 0,1,2,3,4,5; 4→5→4; 40/41+; månad/år, samma dag, äldre än 180, tomt urval samt urvalsändring. |
| AB-03 P1 | Inga POST-/AI-anrop startade genom testet. Ingen förhandslista. | Klient- och endpointspärrar, serverfiltrering, mockat omit och snapshot. | **Blockerat**: kontrollera texttak, 5-gräns och exakt matchning mellan synligt val och mockad faktisk AI-input; separat fixtur eller utökade Codexbevis. |
| AB-04 P1 | **Desktop publik/inloggad före samtycke godkänt delprov**. Modal, länkar, fokus, Escape. Bild 07. | Ej livebevis för smala lägen. | **Blockerat**: 320 px + 200 %, annan smal/zoom och åtkomst under själva urvalet. Se §3. |
| AB-05 P2 | Inställningar bekräftade att inget hälsodata-/AI-samtycke finns; den regelbaserade grinden var begriplig. | AI-kortets text och frivilliga ConsentGate enligt kod. | **Blockerat**: själva AI-grinden och både förberedda samtyckestillstånd; verifiera Tillbaka/Avbryt och ingen förvald accept. |
| AB-06 P2 | 403 provocerades inte. | Fixtur 403 ai-consent, rubrikfokus, inget nytt POST och vägar ut. | **Blockerat live/enligt egen körning**: verifieringsbevis finns för mockat fall, egen körning ej godkänd; prova båda utvägar var för sig i isolerad miljö. |
| AB-07 P2 | Brytpunkt 390×760/200 % ej tillgänglig; AI-urval saknas. | 14 fixturskärmlägen, 30 %-reservregel. | **Blockerat**: startvy, scroll, 4→5→4, radens mått och fokusöverlapp i full app vid verklig förstoring. |
| AB-08 P2 | Desktop hälsogrindsknapp 290,92×45,05 px; akutknapp 129,66×44. Inte AI-grind. | Fixturmätning uppdaterad till .consent-check och .consent-actions button ≥44×44. | **Blockerat**: verklig AI-grind, effektiv etikett/klickyta samt grov/fin pekare i 100/200 %. |
| AB-09 P2 | Desktop dokumentbredder 1348/1348 publik/inloggad; public tabs och exempelfällning fungerar. | Urvalskomponenten rapporterat 14 fixturfall utan overflow; inte hela publika sidan. | **Blockerat**: 320/375/390/768, liggande och 400 % samt rapporterat publikfel 320+200. |
| AB-10 P2 | Publik Tab ordning till Akut hjälp, Enter/Escape, fokusretur även inloggat. | 403-rubrikfokus; tidigare lokalt Escape-fel i dagboksutkast separat skuld. | **Blockerat**: komplett AI-fokusföljd, visuella fokusmarkeringar i alla mått och skyddsdialog för utkast i isolerad fixtur. |
| AB-11 P2 | DOM-roller för tablist, valstatus, acute dialog och knappar. Inget verkligt skärmläsarprov. | Fixtur använder aria-controls/expanded för Visa hela och fokusassertioner. | **Blockerat**: verklig skärmläsarkombination; antal/datum, spärr, godkännandestatus, felannonsering. |
| AB-12 P2 | Inga produktionserror eller kvoter provocerade. | Kod beskriver 409-reset och 429 rate/daily-limit; rapporterna ersätter inte mockad klientrunda. | **Blockerat**: 409/429/dygnsgräns, nätverksfel, långsam respons, dubbelklick, ändrat urval och lyckat svar, mockat endast. |
| AB-13 P3 | Ingen faktisk AI-månadskorts-/sticky-layout synlig; inte relevant att mäta publika exempelkort som motsvarighet. | Codex/Claude mörk fixtur och kontrastassertions (minst 3:1 kontur), appfont verifierad. | **Blockerat**: faktisk kontur/fokus, textkontrast 4,5/3:1 och valt/ovalt/fokuserat i tillgängliga teman. |
| AB-14 P3 | **Navigeringsdel godkänd**. Startsida/Min sida → Återblick; tre flikar och publikt fiktivt underlag. Tomläge Min utveckling upprepar tidigare UX-problem. | AI-kortets källa förklarar hela dagboken och antal. | **Blockerat**: nå och bedöm AI-urval, hierarki, skillnad AI/ordinarie, 5–40, datum och avbryt innan samtycke/generering. |

## 6. Prioriterade observationer och förbättringsförslag

| Prioritet | Fynd | Repro/evidens | Förslag |
|---|---|---|---|
| P1 potentiellt, ej verifierat | Akut hjälp kan påverkas av rapporterat 320 px/200 %-överflöde. Desktop fungerar. | §3, AB-04/09. Ingen egen 320/200-skärmbild. | Prioritera exakt mobil-/förstoringsprov. Om akutvägen blockeras, rätta omgående efter godkännande. |
| P2 rapporterat (utvecklar-/ägaruppgift) | Publik Återblick horisontellt överflöde vid 320/200. | §3. Ej självständigt reproducerat. | Mät faktisk överflödande kontroll eller layoutcontainer; rätta reflow, behåll synliga fokus- och stödvägar. |
| P2 tidigare, reproducerad | Mina reflektioner kräver hälsodata, leder till inställningar där inget aktivt samtycke finns; inställningstexten säger att nästa tillämpliga flöde frågar igen. Det finns ingen direkt väg tillbaka till just den blockerade funktionen. | `/framsteg` → Mina reflektioner → Gå till inställningar. Bild 03. Samma fynd som 1 jan; inte nytt från #318. | Kontextlänk tillbaka / till rätt opt-in-flöde, med lika tydlig avbrytväg. Bevara samtyckeskravet. |
| P3 tidigare, reproducerad | Min utveckling i inloggat tom-/ej samtyckesläge hänvisar till ”veckor och kvällar” och Mina insikter; ingen förklaring av när frivillig AI-text kan bli tillgänglig. | `/framsteg` → Min utveckling, 0 inlägg, inga samtycken. DOM-observation. Bild 06 visar motsvarande **publika** tomtext, inte inloggat tillstånd. | Förtydliga att den här delen visar utveckling när underlag räcker, att AI är valfritt, minst 5 kvalificerade markerade anteckningar och separat samtycke. Lugn CTA till dagbok utan press att samtycka. |
| P2 testskuld, rapporterad | Lokal parallell webbläsar-/enhetssvit instabil. Tidigare Escape-assertion är fortfarande inte förklarad, aktuell CI grön. | Slutbeslut och öppen skuld §2, inte ett upptäckt nytt produktionsfel. | Separat reproduktion på oförändrad baslinje och aktuell kod. Bevara kraven; utred last/timing och fokus utan att försvaga assertions. |

Inga påståenden om full WCAG-efterlevnad eller att den nya funktionens integritetsbarriärer har verifierats live.

## 7. Rekommenderad fortsättning (ingen ändring beställd)

1. Prioritera oberoende **publikt 320 CSS-px + 200 % text och Akut hjälp** med en webbläsarmiljö som verkligen stöder viewport och textförstoring. Mät `scrollWidth` och faktiska tryckytor, testa fokus. Be om ett särskilt prov om detta inte ryms i molnwebbläsaren.
2. För inloggade urvalsprov behövs ett i förväg förberett, av ägaren uttryckligen godkänt syntetiskt QA-tillstånd. Helst isolerad miljö, kvalificerade poster äldre än 180 dagar, minst 5 och separat 41+ fall samt båda samtyckeslägena. Utan tillstånd ska inga poster skapas eller samtycken sparas. Verifiera datum och gränser utan riktiga AI-anrop.
3. Begär/utför separat godkänt mockbevis för AB-03/06/10/12. Testa full appens relevanta tillstånd, inte enbart komponent.
4. Ny daterad granskning med riktiga skärmläsarprov samt 200 % native text/400 % zoom. Om nya fynd identifieras: beskriv prioritet, exakt repro, faktiskt/önskat och bild; föreslå aldrig automatisk ändring.

### Slutsats

**Behåll bedömningen OTILLRÄCKLIGT UNDERLAG för oberoende godkännande av AI-urvalet i produktion.** Grön CI och starkt fixturbevis är positiva, men återstår att bekräfta publik smalvy, akut stöd vid maximal förstoring och det inloggade urvalsflödet. Inga produktionsdata eller inställningar ändrades, inga nya AI-anrop. Inga nya tester planeras automatiskt utan förutsättningar och uttryckligt tillstånd.

## 8. Bildindex och proveniens

Alla bifogade bilder är egna skärmbilder från live-webbplatsen vid normal desktop. Ingen bild visar ett smalt emulerat fall, en genererad sammanfattning eller AI-urvalsgrind. Ingen e-postadress, lösenord eller riktig dagbokstext visas.

| Fil | Vad den faktiskt visar |
|---|---|
| underlag/01-aterblick-inloggad-grind.jpg | Inloggad Återblick före hälsodatasamtycke |
| underlag/03-mina-reflektioner.jpg | Mina reflektioner blockerad till dess hälsodatasamtycke finns |
| underlag/05-publik-aterblick.jpg | Publik Återblick med fiktivt exempel |
| underlag/06-publik-min-utveckling.jpg | Publik Min utveckling, text om konto |
| underlag/07-publik-akut-hjalp.jpg | Publik Akut hjälp, dialog och kontaktvägar |
 
Två fångster togs precis innan UI-animationen avslutats och visade föregående tillstånd; de är inte med i bildpaketet. Inloggad akutmodal och Min utveckling dokumenteras i DOM-/fokusobservationerna ovan, inte med missvisande bilder.
