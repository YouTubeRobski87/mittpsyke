# MittPsyke – integritet och användarkontroll

## Nuläge och avgränsning

Granskat mot main 9ade9d91. Ändringarna är förslag för separat granskning. Ingen produktionsmigration ingår i testningen.

- #240 hanterar kontoradering av chattar. Uppdatera mot main och verifiera separat. Äldre data kräver ett eget beslut.
- #252 stabiliserar Chromium-start och lokal schemakontroll. #253 avgränsar administrativa behörigheter. Båda har passerat check-and-build.
- #245 kontrollerar schemat i CI. Kontrollera alltid faktisk körning av databassteget och verifiera även nya funktioner och behörigheter i målmiljön.
- CMS-validering och tester för publicering och HTML-rendering finns redan. Inga ändringar av CMS, analysinställningar eller landningssidor ingår.

## AI-minne

Under Mina sidor → Inställningar → Integritet och data kan användaren radera sparade teman och stänga av nya. Bekräftelsen gäller även om inga teman ännu sparats. Det finns ingen automatisk återstart eller knapp för återaktivering.

Inloggad chatt kan dra nytta av upp till tio korta teman. Efter ungefär var tredje användarmeddelande kan servern med samtycke använda upp till 16 meddelanden och tidigare teman för en ny sammanfattning. Gästchatten saknar sådant kontominne. Sparade teman läses från user_memories och exporteras som sparade_teman. Ingen separat cache för dessa teman identifierades.

Äldre chattar, lokal historik, meddelanden i aktuellt samtal, eventuell dagbokskontext, mål, återblickar och egna reflektioner är separata. Pågående anrop kan redan ha läst tidigare teman. Radering kan inte ta tillbaka sådana anrop. Den förhindrar att sena svar eller fortsatt chatt sparar nya teman. Radering kräver inloggning och fungerar även efter återkallat AI-samtycke. Kontoradering tar även bort markeringen om avstängt minne. Exporten av teman blir tom. Markeringen ingår inte i temalistan.

## Ändrade filer

- src/lib/components/ChatMemoryControl.svelte och src/routes/dashboard/installningar/+page.svelte visar status, bekräftelse och resultat.
- src/lib/components/ChatWindow.svelte och src/routes/integritet/+page.svelte förklarar valet.
- src/lib/server/user-memory.ts och src/routes/api/chat/+server.ts hanterar status och bakgrundsarbete.
- supabase/migrations/20261223100000_forget_chat_memory.sql inför inställningen, raderingsfunktionen och skrivskyddet.
- Tester i supabase/tests/forget_chat_memory.sql, tests/runtime/chat-memory.browser.test.ts, user-memory.test.ts, chat-ai-disclosure.test.ts, privacy-policy.test.ts och account/export/export.test.ts.

## Verifiering och ordning

Lokal PostgreSQL med syntetiska konton verifierade isolering, tomt minne, upprepning, återställning vid fel och kontoradering. Två samtidiga anslutningar testades i båda ordningarna med noll kvarvarande teman. Chromium med simulerad dataklient testade tangentbord, fokus, tillgänglighetsträd, nätverksfel och nytt försök vid 320, 390 och 1280 px. Typkontroll utan fel eller varningar. Kontrollera skärmläsare manuellt före lansering. Slutligt CI-resultat hör till respektive commit.

Granska #252 först. Hantera #240 och #253 var för sig med ny verifiering mot aktuell main. Testa därefter minnesmigrationen och appen tillsammans i isolerad miljö. Produktionssteg kräver separat godkännande, verifierad backup och kontroll av återställningsmöjlighet. Verifiera databasen före appens trafikväxling. Behåll raderingsvalet vid återgång till äldre appversion. Återställ aldrig raderade teman som rutinåtgärd.

## Uppföljning

- #252 verifierad med ordinarie säkerhetsassertions på Windows och Linux.
- #240 uppdaterad mot main. Syntetisk verifiering inkluderar kontoradering via appen och direkt i databasen. Eventuell städning hanteras separat.
- #253 begränsar även underhållsrättigheter i PostgreSQL 17 och administrativ standardbehörighet för tabeller skapade av migrationsrollen. Läs- och skrivrättigheter, RLS och RPC ligger kvar. Inkludera effektiva rättigheter och skaparroll i kontrollen före migration.
- #255 uppdaterar Android och Capacitor core. Övriga kritiska uppdateringar granskas i #174, #193 och #218.
- #256 förbereder schemakontrollen för Render. Följ docs/render-schemakontroll.md. Isolerad återläsning verifierad med syntetisk databas. Verifiera aktuell backup för målmiljön inför en produktionsändring.
- #254 läser minnet efter övrig kontext och samtyckeskontrollen, nära modellstart. En separat kontroll av minnesstatus hindrar att redan lästa teman följer med om raderingen hann slutföras. Anrop som redan skickats kan fortfarande slutföras, men får inte återskapa minnet.

Granska #252 och beroendeuppdateringarna först. Testa beroendeuppdateringarna mot aktuell main inför varje merge. Därefter #240 och #253 var för sig. Verifiera #256 i isolerad Render-miljö. #254 går sist efter miljöverifiering och manuell tillgänglighetskontroll.
