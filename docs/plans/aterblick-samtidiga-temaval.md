# Återblick – samtidiga temaval i flera serverinstanser

**Status** – Öppet tekniskt förbättringsspår efter [PR #229](https://github.com/YouTubeRobski87/mittpsyke/pull/229). Ingen ändring av databas, autentisering eller drift ingår i denna anteckning.

## Risk

Insikts-API:t köar skrivningar per verifierat konto i en serverprocess och läser om metadata när anropet får sin tur. Två instanser kan fortfarande läsa samma version av `progress_theme_overrides`. Om den ena bekräftar Motion och den andra byter namn på Sömn kan den sista skrivningen ersätta det första valet trots att båda fick ett lyckat svar. Andra skrivvägar och sena svar efter timeout behöver också omfattas.

## Föreslagen separat åtgärd

Inventera alla skrivvägar. Utred en atomär ändring per konto och tema i ett gemensamt datalager med versionskontroll. Härled ägaren från verifierad session. Vid versionskonflikt ska klienten kunna läsa om aktuellt läge och göra ett medvetet nytt försök. Bevara samtyckeskontroller, privat cachning, export och kontoradering. Bedöm migrering och återställning separat före beslut.

## Godkännandekriterier

- Låt två fristående serverprocesser och två syntetiska sessioner för samma konto samtidigt ändra olika teman. Båda valen och övriga metadata ska finnas kvar efter omladdning.
- Vid konkurrerande val för samma tema får en avvisning och en bekräftelse aldrig visas samtidigt. Inget lyckat svar får dölja en förlorad ändring.
- Testa timeout, sen skrivning, upprepade anrop, återkallat samtycke och byte till ett andra syntetiskt konto. Ingen uppgift ska korsa kontogränsen.
- Behåll regressionstestet för samma serverprocess i `src/routes/api/diary/insights/insights-consent.test.ts`.
