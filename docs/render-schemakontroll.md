# Schemakontroll före driftsättning på Render

Ställ in `npm run check:schema:render` som tjänstens **Pre-Deploy Command** efter separat godkännande. Kommandot kör den befintliga läsande kontrollen mot miljöns `PUBLIC_SUPABASE_URL` och `PUBLIC_SUPABASE_ANON_KEY`. Render kör steget före trafikväxlingen vid ordinarie och manuella driftsättningar. Saknad konfiguration, oväntade databassvar, inkompatibelt schema och timeout ger felstatus.

Verifiera först i en isolerad tjänst. Kör samma SHA mot ett kompatibelt schema och mot ett schema där en obligatorisk kolumn saknas. Kontrollera att det senare bygget stannar före trafikväxling och att föregående instans fortfarande betjänar trafiken.

Gör kompatibla, förberedande databasmigrationer före appdriftsättning. Kontrollera nya RPC-signaturer, rollbehörigheter, policyer och ägarskap separat. Kontrollen hittar tabeller och kolumner som schemaskriptet kan härleda från koden. Den bevisar ingen åtkomst som inloggad användare.

Kontrollera datum och omfattning på backup. Återläs i isolerad miljö och kontrollera schema, migrationshistorik, behörigheter, samtycke, ägargränser och lagringsobjekt. Supabase databasbackup omfattar metadata för Storage. Verifiera även en återställningsrutin för själva filerna.

Render kan återställa konfigurationen från den tidigare driftsättningen. Använd en verifierat kompatibel commit med spärr och analysverktygen avstängda. Om en äldre deploy saknar spärr, använd en ny driftsättning av en verifierat kompatibel commit med aktuell konfiguration.
