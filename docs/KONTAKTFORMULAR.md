# Kontaktformuläret

Desktoplänken Kontakt för gäster och Kontakt i mobilmenyn går till `/kontakt`. E-postadressen på Kontakt och villkor är kvar. Formuläret har två fält: svarsadress och meddelande. Det kräver inget konto och har inga bilagor.

## Före publicering

1. Välj den e-postleverantör som får behandla supportmeddelandena. Kontrollera avsändarbehörighet, leverantörens behandling och loggning mot integritetspolicyn. Formuläret skriver inget till databasen och loggar inte formulärinnehåll i applikationen. Meddelandet finns däremot i e-posten.
2. Ange de serverprivata värdena `CONTACT_SMTP_HOST`, `CONTACT_SMTP_PORT`, `CONTACT_SMTP_USER`, `CONTACT_SMTP_PASSWORD` och `CONTACT_SMTP_FROM` enligt `.env.example`. Mottagare är `kontakt@mittpsyke.se`. Använd ett godkänt avsändarkonto och verifierat TLS-certifikat. Lägg aldrig autentiseringsuppgifter i Git eller klientmiljön.
   Domänens MX pekar på STRATO. Om kontaktadressen är en egen STRATO-brevlåda: sätt `CONTACT_SMTP_HOST=smtp.strato.de`, `CONTACT_SMTP_PORT=465` och använd brevlådans adress som användare och avsändare. Om adressen bara vidarebefordrar mejl, använd ett separat avsändarkonto som får skicka via leverantören. Spara lösenordet endast som en hemlighet i driftplattformen.
3. Verifiera att driftsmiljön kan nå SMTP-porten. Om sajten körs på flera instanser, lägg även en gemensam begränsning för POST till `/kontakt` i driftsmiljön. Appens grundskydd räknar försök per IP i den aktuella processen och ska inte förutsätta att en besökare själv får ange sin IP-adress.
4. Kontrollera på en icke-publik förhandsmiljö: öppna startsidan, välj Kontakt, skicka ett meddelande utan personuppgifter, kontrollera att det faktiskt kommer till kontaktadressen, och att Svara använder adressen i formuläret. Prova mobilmenyn, tomma fält och ett avvisat utskick. Publicera först efter godkännande.

Utan komplett SMTP-konfiguration visas kontaktadressen i stället för formuläret. Ett fel från e-postservern visas som misslyckat utskick; sidan bekräftar inte leverans innan servern accepterat mejlet.
