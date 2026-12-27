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
  för `/aterstall-losenord`) med kontots id. Nästa försök sparar utan ny token
  bara om **båda** villkoren gäller: den aktuella sessionen tillhör samma konto
  (`getUser()`, kontrollerat mot Supabase), och sessionen skapades av en
  återställning eller engångskod (`amr` = `otp` eller `recovery`) för högst tio
  minuter sedan. En vanlig inloggning med lösenord eller OAuth räknas alltså aldrig
  som behörighet att återställa. Annars tas kakan bort och token i formuläret
  verifieras på nytt. Kakan ger ingen egen behörighet. Den räknas som nödvändig
  kaka (inloggning och säkerhet).
- En egen gräns (10 försök per 5 minuter och klientadress) skyddar Supabases
  gemensamma gräns för `/verify`, eftersom alla verifieringar nu kommer från
  serverns adress. Supabases egen spärr (`over_request_rate_limit`) visas som
  "För många försök", och token behålls.
- Äldre `?code=`-länkar som redan har skickats fungerar som förut.

Länkens giltighet styrs då av **Email OTP Expiration** i Supabase (Auth →
Providers → Email), inte av PKCE-flödets fem minuter. Supabase avråder från mer
än 86 400 sekunder. Förslag: 3 600 sekunder (en timme).

## Produktionens inställningar (avlästa skrivskyddat 2026-12-27)

| Inställning | Värde i produktion |
| --- | --- |
| Supabase Auth | v2.200.0 (samma som testprojektet) |
| Require current password when updating | Av |
| Secure password change | Av |
| Prevent use of leaked passwords | På |
| Minimum password length | 6 tecken, inga teckenkrav |
| Email OTP expiration (länkarnas giltighet) | 3 600 sekunder |
| Email OTP length | 8 siffror |
| Site URL | `https://mittpsyke.se` |
| Redirect URLs | 19 st, bland annat gamla Vercel-adresser med jokertecken |
| SMTP | Egen SMTP (Resend) |
| Mallen Reset password | Supabases engelska standardmall: ämne "Reset Your Password", länk `{{ .ConfirmationURL }}` |

Mallen återställs vid fel genom att länken sätts tillbaka till `{{ .ConfirmationURL }}`.
Hela den nuvarande mallen:

```html
<h2>Reset Password</h2>

<p>Follow this link to reset the password for your user:</p>
<p><a href="{{ .ConfirmationURL }}">Reset Password</a></p>
```

## Require current password: källkod och testresultat

I Supabase Auth v2.200.0 (`internal/api/user.go`) krävs nuvarande lösenord bara om
inställningen är på **och** sessionen inte räknas som återställning. Funktionen
`AuthenticationMethod.IsRecovery()` (`internal/models/factor.go`) räknar metoderna
`otp`, `magiclink` och `recovery` som återställning. En session från
token_hash-länken har metoden `otp` och undantas därför. Det är förklaringen till
att testet sparade lösenordet med inställningen påslagen. Testet och källkoden
stämmer; en tidigare version av det här dokumentet tolkade koden fel.

Konsekvenser om inställningen ändras:

- **Av (som nu):** den som är inloggad kan byta lösenord under Inställningar utan
  att ange det nuvarande. Det gäller i dag och ändras inte av #295.
- **På:** återställning med token_hash eller PKCE fungerar fortfarande (undantag
  ovan). `IsRecovery()` läser alla metoder i sessionen, så en session som startades
  med en återställning, engångskod eller magisk länk är undantagen hela sin
  livstid, även efter förnyelse. Kravet gäller bara konton som har ett lösenord;
  konton med enbart Google påverkas inte. För den som loggat in med lösenord
  skulle lösenordsbyte under Inställningar kräva nuvarande lösenord, och
  MittPsykes formulär skickar inte det i dag. Det skulle sluta fungera.
  Inställningen ska därför inte slås på utan en ändring i Inställningar först.
- **Secure password change** (av i produktion): om den slås på kräver
  lösenordsbyte i sessioner äldre än 24 timmar en kod från `reauthenticate()`.
  Återställningen påverkas inte, eftersom sessionen är ny, men Inställningar
  skulle behöva stöd för koden.
- Inget behöver ändras i produktion för #295.

## Integritet: var token kan synas

| Ställe | Resultat | Hur det är kontrollerat |
| --- | --- | --- |
| GA4 och Rampify | Laddas aldrig på `/aterstall-losenord`, inte heller med samtycke. I produktion är GA4 dessutom avstängt helt | `analytics-boundary.ts` räknar sidan som privat; CSP utan analysvärdar (test i `hooks-cache-unit.test.ts`); inga externa anrop i sidtesterna; produktionen avläst, se avsnittet GA4 och Rampify i produktion |
| Render | Begärandeloggen sparar bara sökvägen, inte frågesträngen. Token finns alltid i den första GET-begäran till Render | Avläst i Render: tidigare besök med `?error_code=` loggades som `/aterstall-losenord` |
| Serverloggar | Appen loggar ingen adress med frågesträng; ingen extern felrapportering | Kodgenomgång (`hooks.server.ts`, ingen `handleError`, inget Sentry) |
| Referrer | `Referrer-Policy: no-referrer` på sidan | Hooken och sidtest 1 |
| Cache | `Cache-Control: private, no-store` | Hooken och sidtest 1 |
| Adressfält och historik | Token tas bort ur adressen så snart sidan har laddats (med JavaScript). Utan JavaScript ligger den kvar tills formuläret skickas; efter det är adressen `?/reset`. Den ursprungliga adressen kan ändå finnas i webbläsarens globala historik (inte verifierat); token är engångs och slutar gälla när bytet är klart eller efter en timme | Sidtest 1 och 2 |
| Formuläret | Token skickas i formulärets kropp, inte i adressen | Sidtest 1 och 2 |
| Egen server | En intern datahämtning efter att formuläret skickats går till MittPsykes egen server med token i adressen; Render loggar inte frågesträngen och token är då redan förbrukad | Nätverkslogg i felsökningen |

Ett inaktivt verifieringsfält för Google (`type="text/plain"`, i `app.html`) finns
på alla sidor men körs aldrig och skickar ingenting.

## Sessioner

Supabase Auth v2.200.0 avslutar själv kontots **andra** sessioner när lösenordet
byts (`UserUpdate` → `UpdatePassword` → `LogoutAllExceptMe`, och engångstoken
rensas). Det förklarar fall 10 nedan. Sidan anropar därefter
`signOut({ scope: 'global' })`, som avslutar också den session som verifieringen
skapade, så att användaren loggar in på nytt med det nya lösenordet. Gäller både
token_hash och det äldre PKCE-flödet. Misslyckas utloggningen är lösenordet ändå
sparat; sidan tar då bort sessionskakorna i webbläsaren, loggar ett fel utan
token och visar inte texten om att alla enheter loggats ut.

En användare som redan är inloggad med ett annat konto och öppnar länken blir
utloggad från det kontot i den webbläsaren, eftersom verifieringen ersätter
sessionskakorna och allt avslutas efter bytet. Det andra kontots sessioner på andra
enheter påverkas inte.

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
återställningssidan 8. Supabase kräver 6 (avläst 2026-12-27).

Förslag, i den här ordningen, var för sig med godkännande:

1. Höj kravet i appen till 15 tecken för **nya** lösenord: registrering,
   Inställningar och återställning, med samma konstant
   (`NEW_PASSWORD_MIN_LENGTH`) och en tydlig text om lösenfraser.
2. Höj Supabase-inställningen till 15 samtidigt eller strax efter, så att kravet
   också gäller på servern.
3. Visa en vänlig uppmaning efter inloggning när svaret innehåller
   `weak_password`, utan att tvinga fram ett byte.
4. Skydd mot läckta lösenord är redan påslaget i produktion.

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
| "Require current password" påslaget | token_hash | Lösenordet sparades. Väntat: sessioner med metoden `otp` räknas som återställning och undantas (se avsnittet om Require current password). |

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
- "Require current password" påverkar inte återställningen, varken med token_hash
  eller PKCE. Den är dessutom avstängd i produktion.
- Testet visade också att Supabase Auth skapar ett `flow_state` även när mejlet
  inte kan skickas. Det förklarar en del av de kvarlämnade flödena i produktion.

## MittPsykes riktiga sida mot det isolerade testprojektet (2026-12-27)

Produktionsbygget av `sakerhet/aterstallning-token-hash` kördes lokalt mot
testprojektet (Supabase Auth v2.200.0). Webbläsare: Chrome, styrd av Playwright.
16 syntetiska konton på example.com. Alla lösenord slumpades i testkoden och visades
aldrig. Länkarna togs fram med testverktyget i testprojektets databas (se ovan).
För fall 7 höjdes testprojektets minsta lösenordslängd tillfälligt till 24 tecken,
så att Supabase skulle avvisa lösenordet; den återställdes till 6 efteråt.

| Fall | Resultat |
| --- | --- |
| 1 Samma webbläsare, desktop | Klart. Token borta ur adressen direkt efter laddning och efter klart. `Referrer-Policy: no-referrer`, `Cache-Control: private, no-store`, inga analysvärdar i CSP, inga externa anrop, inga sessionskakor kvar |
| 2 Utan JavaScript | Formuläret visas, lösenordet sparas, adressen efteråt är `?/reset` |
| 3 Mobil (Pixel 7), annan webbläsare än den som begärde | Klart, ingen horisontell skrollning |
| 4 Utgången länk (61 minuter) | "Länken har gått ut" |
| 5 Redan använd länk | Första gången klart, andra gången "Länken har gått ut" |
| 6 Felaktig token | Okänd token: "Länken har gått ut". Ogiltigt format: "Länken kan inte användas", inget injicerat innehåll |
| 7 Supabase avvisar lösenordet, nytt försök (med och utan JavaScript) | "Lösenordet är för svagt. Välj ett längre lösenord.", sedan klart med samma länk |
| 8 Länkförhandsvisning | Förhandsvisare gör bara GET; token förbrukas först vid POST (sidtest mot attrappen och kod) |
| 9 Två samtidiga försök | Den äldre länken slutar gälla när en ny begärs ("Länken kan inte användas"); den nyare fungerar |
| 10 Befintliga sessioner | Efter bytet: gammal session går inte att förnya (`refresh_token_not_found`) och gammal åtkomsttoken avvisas (`session_not_found`) |
| 11 Redan inloggad med ett annat konto | Det kontot loggas ut i webbläsaren (Min sida leder till inloggningen). Dess session på andra enheter finns kvar |
| 12a Äldre länk med `?code=`, samma webbläsare | Klart, koden borta ur adressen, inga sessionskakor kvar |
| 12b Äldre länk med `?code=`, efter 6 minuter | "Länken har gått ut" (som tidigare) |

Fall 8 och 11 följer av hur sidan är byggd och är kontrollerade mot både attrappen
och den riktiga tjänsten. Inga anrop gick från sidan till andra värdar än MittPsyke
själv.

## Den kontobundna kakan mot riktig Supabase (2026-12-27)

Mot det isolerade testprojektet, med MittPsykes byggda sida (commit `85c97aa8`) och
syntetiska konton. Minsta lösenordslängd sattes tillfälligt till 24 för att få
Supabase att avvisa lösenord efter verifieringen, och återställdes sedan till 6.
Skript: `b1real.mjs` (utanför repot).

| Fall | Resultat |
| --- | --- |
| R3 Legitimt återförsök: lösenordet avvisas av Supabase, kakan sätts för kontot, nytt lösenord utan ny token | Godkänt. "Lösenordet är uppdaterat", kakan borttagen, inloggning med det nya lösenordet fungerar |
| R1 Kontots kaka finns kvar, men webbläsarens session byts till ett annat konto (B) | Godkänt. Kakan godtogs inte och togs bort; den förbrukade token i formuläret gav "Länken har gått ut". B:s lösenord ändrades inte |
| R2 Vanlig lösenordsinloggning (`amr` = `password`) och en kaka med samma kontos id, formuläret skickat utan token | Godkänt. Svaret blev "Länken kan inte användas", kakan togs bort, det gamla lösenordet fungerar fortfarande och det försökta fungerar inte |

Fall R2 täcker också en kaka som någon har satt själv: kakan räcker inte utan en
färsk återställningssession. Enhetstester för samma regler finns i
`token-hash-action.test.ts` ("vanlig inloggning ger ingen återställningsbehörighet").

## GA4 och Rampify i produktion (avläst 2026-12-27)

Skrivskyddad kontroll av `https://mittpsyke.se` (live `ee45b678`, före #295) i en ny
webbläsarprofil utan inloggning. Inga statistikinställningar ändrades. Webbläsaren
registrerade alla försök att nå Google- eller Rampify-värdar, även blockerade.

| Steg | gtag laddad | Rampify | Anrop till analysvärdar |
| --- | --- | --- | --- |
| Publik sida (`/guider`) före samtycke | Nej | Nej | Inga |
| Efter "Acceptera analys" | Nej | Nej | Inga |
| Klientnavigering publik → publik | Nej | Nej | Inga |
| Privat sida (`/login`) | Nej | Nej | Inga |
| `/aterstall-losenord?token_hash=…` | Nej | Nej | Inga |
| Privat → publik | Nej | Nej | Inga |
| Efter återkallat samtycke ("Bara nödvändiga") | Nej | Nej | Inga |

Inga analyskakor (`_ga*`) sattes. Ingen samtyckesruta visas automatiskt; valet görs
via "Cookieinställningar". Slutsats: GA4 är **inte** aktivt i produktion, inte heller
efter samtycke, eftersom `PUBLIC_GA_MEASUREMENT_ID` inte är satt i Render
(`ANALYTICS_ENABLED` är falskt). Ett tidigare påstående i arbetet om att GA4 var aktivt
efter samtycke var fel och byggde på koden, inte på produktionen. Rampify-skript
finns inte i produktionens sidor. Det inaktiva verifieringsfältet för Google körs
aldrig. Inga autentiseringsuppgifter eller känsliga parametrar kan alltså ha
skickats till någon av tjänsterna.

Om GA4 återaktiveras (kräver separat godkännande) gäller kodens skydd: privata sidor,
där `/aterstall-losenord` ingår, laddar aldrig analys och har CSP utan analysvärdar.
Det bör då kontrolleras på nytt i produktion.

## Releaseplan (kräver Robbans uttryckliga godkännande)

Förutsättningar: #295 granskad, grön CI mot aktuell `main`, inga öppna PR:er som rör
samma filer.

1. **Merge och driftsättning av #295.** Ingenting ändras för användarna: mallen
   skickar fortfarande `?code=`-länkar, och den sidan fungerar som förut (fall
   12a och 12b), nu också med utloggning av alla sessioner efter bytet.
2. **Stickprov 1 (före mallbytet):** öppna
   `https://mittpsyke.se/aterstall-losenord?token_hash=<56 nollor>&type=recovery`
   utan konto. Väntat: formuläret visas, token försvinner ur adressen, ett försök
   ger "Länken har gått ut". Kontrollera rubrikerna `Referrer-Policy: no-referrer`
   och `Cache-Control: private, no-store`.
3. **Byt länken i mallen Reset password** (Authentication → Emails → Reset password)
   från `{{ .ConfirmationURL }}` till
   `{{ .SiteURL }}/aterstall-losenord?token_hash={{ .TokenHash }}&type=recovery`.
   Inget annat i mallen ändras. Inga andra inställningar ändras.
4. **Stickprov 2 (syntetiskt konto i produktion, kräver separat godkännande):** ett
   konto skapat enbart för stickprovet, på en adress som Robban själv kan läsa
   (Supabase avvisar påhittade domäner). Begär återställning på `/login`, öppna
   mejlet efter minst sex minuter, byt lösenord, kontrollera att kontot loggas ut
   och att inloggning med det nya lösenordet fungerar. Öppna samma länk igen och
   kontrollera "Länken har gått ut". Radera kontot efteråt via Inställningar.
5. **Följ upp** i Render (`/aterstall-losenord`, statuskoder) och i Supabase Auth
   loggar under det första dygnet.

Återställning vid fel:

- **Mallen:** sätt tillbaka länken till `{{ .ConfirmationURL }}` (hela mallen finns
  ovan). Gäller för mejl som skickas efter ändringen; redan skickade token_hash-länkar
  fungerar ändå så länge #295 är driftsatt.
- **Koden:** gör om den senaste driftsättningen före #295 i Render (Manual Deploy av
  föregående commit). Gör det bara om mallen redan är återställd; annars slutar
  token_hash-länkar fungera.
- Inga databasändringar och inga Supabase-inställningar ändras, så inget annat behöver
  återställas.

## Kvar att besluta

- Minsta lösenordslängd (6 i Supabase, 8 i återställningen, 6 vid registrering).
  Se avsnittet om 15 tecken.
- Mallens språk: Supabases standardmall är på engelska. Den kan bytas till svenska i
  samma steg som länken, om Robban vill; det är inte en del av #295.
- De 19 omdirigeringsadresserna i Supabase innehåller gamla Vercel-adresser med
  jokertecken. De påverkar inte token_hash-flödet men bör ses över.
