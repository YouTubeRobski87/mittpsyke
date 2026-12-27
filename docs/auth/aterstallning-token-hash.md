# Återställningslänkar med token_hash och krav på lösenordslängd (2026-12-26)

Status: koden är förberedd i PR:en `sakerhet/aterstallning-token-hash`. Den
används inte förrän e-postmallen i Supabase ändras, vilket kräver Robbans
separata godkännande. Inga produktionsinställningar är ändrade.

## Problemet

Återställningsmejlet använder i dag Supabases standardmall med PKCE (`?code=`).
Supabase Auth räknar PKCE-flödets livslängd från när länken skapades, med 300
sekunder som standard och minsta värde (källkod: `FlowState.IsExpired`). Den som
öppnar mejlet efter mer än fem minuter, eller i en annan webbläsare än den där
återställningen begärdes, kan därför inte använda länken. I databasen ligger 41
påbörjade återställningsflöden som aldrig slutfördes, och inga sessioner med
metoden `recovery`. Det tyder på att återställning sällan eller aldrig har
lyckats i produktion, men är inget bevis.

## Lösningen

E-postmallen pekar på sidan med en `token_hash`:

```
{{ .SiteURL }}/aterstall-losenord?token_hash={{ .TokenHash }}&type=recovery
```

- Sidan visar formuläret direkt, även utan JavaScript (`+page.server.ts`, `load`).
- Token verifieras på servern först när formuläret skickas (`actions.reset`), med
  `verifyOtp({ token_hash, type: 'recovery' })`, och lösenordet sparas med
  samma session. Länkförhandsvisare i e-postprogram förbrukar alltså inte token
  bara genom att öppna länken.
- Lösenordet kontrolleras (längd, bekräftelse, högst 72 byte) innan token
  förbrukas.
- Avvisar Supabase lösenordet efter verifieringen (till exempel för svagt) sätts
  en kortlivad HttpOnly-kaka (`mittpsyke_recovery_verified`, 10 minuter, bara
  för `/aterstall-losenord`) så att nästa försök sparar med samma session utan ny
  token. Kakan ger ingen egen behörighet; samma session kan redan byta lösenord
  under Inställningar. Den räknas som nödvändig kaka (inloggning och säkerhet).
- Äldre `?code=`-länkar som redan har skickats fungerar som förut.

Länkens giltighet styrs då av **Email OTP Expiration** i Supabase (Auth →
Providers → Email), inte av PKCE-flödets fem minuter. Supabase avråder från mer
än 86 400 sekunder. Förslag: 3 600 sekunder (en timme).

## Att kontrollera i Supabase innan mallen byts

1. **Secure password change / Require current password.** Supabase Auth
   (källkod `internal/api/user.go`) kräver nuvarande lösenord vid lösenordsbyte
   om inställningen är på och sessionen inte är en återställningssession.
   Verifiering med `token_hash` ger en session med metoden `otp`, inte
   `recovery`. Om inställningen är på kommer alltså token_hash-flödet att
   misslyckas med `current_password_required`. Sidan visar då ett begripligt fel,
   men återställningen fungerar inte. Inställningen måste läsas av före bytet och
   testas i den isolerade miljön.
2. **Reauthentication** för lösenordsbyte gäller bara sessioner äldre än 24
   timmar och påverkar inte en nyss verifierad länk.
3. **Email OTP Expiration** (se ovan).
4. **Minsta lösenordslängd** (se nedan).

## Minst 15 tecken för nya lösenord

Underlag:

- NIST SP 800-63B-4 kräver minst 15 tecken när lösenordet är enda
  inloggningsfaktorn, och minst 8 när det används med flerfaktorsinloggning.
  MittPsyke har ingen flerfaktorsinloggning, så 15 är den nivå som gäller.
- Supabase Auth kontrollerar minsta längd bara när ett lösenord **sätts**
  (registrering, lösenordsbyte, administratörsuppdatering). Vid inloggning med
  ett lösenord som är kortare än kravet loggas användaren in ändå; svaret får
  fältet `weak_password` (källkod `internal/api/token.go`). Befintliga användare
  förlorar alltså inte åtkomsten om minsta längd höjs.
- Övre gränsen är 72 byte (bcrypt). Med 15 tecken som minimum finns gott om
  utrymme, men långa lösenfraser med å, ä och ö (2 byte per tecken) kan nå
  gränsen.

Nuläge i koden: registreringen och Inställningar kräver 6 tecken i webbläsaren,
återställningssidan 8. Supabase-inställningen är inte avläst.

Förslag, i den här ordningen, var för sig med godkännande:

1. Läs av minsta längd i Supabase.
2. Höj kravet i appen till 15 tecken för **nya** lösenord: registrering,
   Inställningar och återställning, med samma konstant
   (`NEW_PASSWORD_MIN_LENGTH`) och en tydlig text om lösenfraser.
3. Höj Supabase-inställningen till 15 samtidigt eller strax efter, så att kravet
   också gäller på servern.
4. Visa en vänlig uppmaning efter inloggning när svaret innehåller
   `weak_password`, utan att tvinga fram ett byte.
5. Överväg skydd mot läckta lösenord om planen tillåter det.

Den här PR:en höjer inte kravet. Den samlar bara gränserna i
`src/lib/password-recovery.ts` så att höjningen blir en ändring på ett ställe.

## Verifiering mot riktig Supabase Auth (2026-12-27)

Miljö: ett tomt testprojekt i gratisorganisationen "MittPsyke Test", på ett separat
Supabase-konto utan koppling till produktionen. Supabase Auth v2.200.0, samma
supabase-js som MittPsyke (2.98.0). Tre syntetiska konton på den reserverade
domänen example.com med slumpade lösenord som ingen känner till. Inga mejl skickades
och inga produktionsdata eller produktionsnycklar användes. Testerna kördes från en
neutral webbsida med projektets publika nyckel. Projektet pausades efteråt.

Supabase Auth avvisar adresser utan riktig e-postdomän ("email_address_invalid"),
så mejlsteget simulerades. Ett testverktyg i testprojektets databas gör exakt de
ändringar som Supabase Auth gör när återställningsmejlet skickas (källkod
`sendPasswordRecovery` och `recover`): `recovery_token`, `recovery_sent_at`, en
rad i `one_time_tokens` och, för PKCE, ett `flow_state` med kodutmaningen.
Länkarna öppnades sedan mot Supabase Auths riktiga `/verify`- och `/token`-gränssnitt.

| Fall | Flöde | Resultat |
| --- | --- | --- |
| Giltig länk, direkt | PKCE (dagens mall) | Kod utbytt, session med metoden `recovery`, lösenordet sparat |
| Samma länk igen | PKCE | Omdirigering med `error_code=otp_expired` (query och fragment) |
| Länk öppnad efter 6 minuter | PKCE | `flow_state_expired` (422) vid kodutbytet |
| Annan webbläsare utan egen begäran | PKCE | `pkce_code_verifier_not_found` i klienten, når aldrig servern |
| Annan webbläsare med egen begäran | PKCE | `bad_code_verifier` (400) |
| Giltig länk, direkt | token_hash (#295) | Verifierad, session med metoden `otp`, lösenordet sparat |
| Samma länk igen | token_hash | `otp_expired` (403) |
| Länk öppnad efter 10 minuter | token_hash | Verifierad och lösenordet sparat |
| Länk öppnad efter 61 minuter | token_hash | `otp_expired` (403), giltigheten är 3 600 s |
| Annan webbläsare | token_hash | Fungerar; ingen lagrad verifierare behövs |
| "Require current password" påslaget | token_hash | Lösenordet sparades ändå, även med felaktigt angivet nuvarande lösenord. v2.200.0 tillämpade inte inställningen i testet. |

Slutsatser:

- **Femminutersgränsen och kravet på samma webbläsare är bekräftade** mot riktig
  Supabase Auth. Det förklarar att återställningar inte har slutförts i produktion.
- **token_hash-flödet fungerar** för giltiga, sena (10 minuter) och andra
  webbläsare, och avvisar använda och utgångna länkar.
- Felkoderna som sidan hanterar (`otp_expired`, `flow_state_expired`,
  `pkce_code_verifier_not_found`, `bad_code_verifier`) stämmer med dem som
  Supabase Auth faktiskt skickar. PKCE-sessionen har metoden `recovery`, som
  #288 kräver; token_hash-sessionen har `otp`, som #295 inte förutsätter.
- En använd token_hash-länk ger `otp_expired` och visas därför som "Länken har gått
  ut", inte som "används redan". Supabase skiljer inte de två fallen åt.
- "Require current password" påverkade inte flödet i v2.200.0. I nyare versioner av
  källkoden gäller inställningen för sessioner som inte är återställningssessioner.
  Sidan hanterar `current_password_required` med ett begripligt fel, men
  inställningen bör vara avstängd i produktion så länge token_hash används.
- Testet visade också att Supabase Auth skapar ett `flow_state` även när mejlet
  inte kan skickas. Det förklarar en del av de kvarlämnade flödena i produktion.

Inte verifierat: MittPsykes egen sida mot riktig Supabase. Arbetsmiljön når inte
supabase.co. Sidans logik är testad med enhetstester och webbläsartester som
använder samma felkoder och svar som ovan.
