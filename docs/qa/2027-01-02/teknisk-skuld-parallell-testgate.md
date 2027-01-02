# Teknisk skuld: den parallella testgaten är instabil

Registrerad: 2027-01-02
Status: **öppen, separat uppdrag**
Upptäckt under: arbetet med Återblicks AI-urval, PR #318
Berör inte: PR #318:s ändringar — instabiliteten finns i baslinjen

## Vad det handlar om

Två av projektets testgater faller oregelbundet på befintliga filer, utan att koden ändrats. Samma filer passerar när de körs ensamma. Det gör gröna körningar till tur och röda körningar till brus, och det döljer verkliga fel.

## Enhetsgaten i `prebuild`

`npm run build` kör `npm run test:unit` parallellt innan bygget.

| Körning | Avslutskod | Vad som föll |
|---|---|---|
| Leverans, körning 1 | 0 | — |
| Leverans, körning 2 | 1 | `misspelled-url-redirects.test.ts`, `Test timed out in 30000ms` |
| Leverans, körning 3 | 1 | `misspelled-url-redirects.test.ts`, samma timeout |
| Leverans, senare körning | 0 | — |
| `misspelled-url-redirects.test.ts` ensam | 0 | 39 passed |
| **Baslinjen `98f369c7`, körning 1** | 0 | — |
| **Baslinjen `98f369c7`, körning 2** | 1 | `misspelled-url-redirects.test.ts` **och** `hooks-csp.test.ts` |

Baslinjen har ingen av PR #318:s ändringar och faller på samma fil. Det är alltså gaten, inte leveransen.

## Webbläsargaten

`npm run test:browser` kör 16 filer parallellt.

- `my-reflections.browser.test.ts` faller återkommande på `page.goto: Timeout 60000ms`. Filen tar 46,7 sekunder när den körs ensam, mot en budget på 60. Marginalen är så tunn att samtidig last räcker för att spräcka den.
- `chat-session-privacy.browser.test.ts` föll i samtliga sex körningar i en tidigare jämförelse mellan baslinje och leverans.
- En seriell körning föll i stället på `diary-draft-protection`, `metadata-ownership` och `password-reset` med hook-timeouts — alltså är inte ens seriell körning stabil när maskinen är belastad.

En alternerande jämförelse mellan baslinjen och leveransen gav 5 respektive 2 fallerade filer på baslinjen och 6 respektive 6 på leveransen, och 4 respektive 5 med leveransens nya testfil borttagen. Spridningen är så stor att den inte går att tolka som ett bidrag från någon enskild ändring.

## Vad det inte är

Det här är inte samma sak som de tre Linux-avvikelserna i `aterblick-ai-urval-linux-ci-korrigering.md`. De hade en fastställd rotorsak — fixturen serverade inte appens typsnitt — och är åtgärdade. Den här instabiliteten har ingen fastställd rotorsak.

## Hur det märks i CI

GitHub CI har hittills inte fallit på det här. Chromium-steget föll tidigare av andra skäl, så `Run npm run build` hoppades över i varje körning fram till `22cf60f2`. Därefter har build körts och passerat varje gång. Risken finns kvar: en otursam körning kan färga en i övrigt korrekt PR röd.

## Förslag på nästa steg

1. Mät varför `misspelled-url-redirects.test.ts` tar över 30 sekunder under parallell last men 39 tester på bråkdelen ensam. Misstanke: delad resurs eller en serverstart per test.
2. Mät `my-reflections.browser.test.ts` på samma sätt. 46,7 av 60 sekunder är ingen budget, det är en kapplöpning.
3. Först därefter: avgör om rätt åtgärd är att göra testerna snabbare, att dela upp dem, eller att ge gaten mer huvudutrymme. **Höj inga tidsgränser innan orsaken är mätt** — det döljer bara problemet.

Ingen av punkterna hör hemma i PR #318.
