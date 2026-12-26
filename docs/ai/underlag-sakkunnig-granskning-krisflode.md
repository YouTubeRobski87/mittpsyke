# Underlag för oberoende sakkunnig granskning av krisflödet

**Status:** underlag, 2026-12-26. Faktagranskat av en oberoende granskare samma dag; siffror rättade efter granskningen. Kontrollerat mot `main` @ `cd2c2438`.
**Syfte:** ge en extern granskare (till exempel en legitimerad psykolog, en suicidpreventiv organisation eller en person med klinisk erfarenhet av digitala stöd) det som behövs för att bedöma hur MittPsyke hanterar meddelanden som kan tyda på akut risk.

MittPsyke gör **inga kliniska säkerhetsanspråk**. Tjänsten är inte vård eller behandling och ersätter inte akutsjukvård, 1177 eller stödlinjer. Det här underlaget beskriver hur flödet är byggt och testat. Det påstår inte att det är tillräckligt; det är vad granskningen ska bedöma.

## 1. Vad som ska granskas

1. Om de deterministiska krisorden och svaren fångar och bemöter de situationer de är tänkta för.
2. Om svarstexterna är lämpliga: ton, ordning, kontaktuppgifter, vad som saknas.
3. Om avgränsningen mot AI-genererade svar är rimlig (vad som går till AI och vad som aldrig gör det).
4. De kända luckorna i avsnitt 6, och om något saknas i listan.

## 2. Flödet i korthet

| Steg | Var | Beroende av AI | Beroende av samtycke | Beroende av nätverk |
| --- | --- | --- | --- | --- |
| Panel för Akut hjälp i headern på alla sidor | `src/lib/components/AkutHjalpPanel.svelte`, kontakter i `src/lib/crisis-contacts.ts` | Nej | Nej | Nej, statiskt innehåll (kräver JavaScript för att öppnas) |
| Akutkontakter i sidfoten (`tel:112`, `tel:90101`, 1177, Stödlinjer.se) | `src/routes/+layout.svelte` | Nej | Nej | Nej, fungerar även utan JavaScript. **Visas inte** i chatten, under `/dashboard` eller på `/framsteg` |
| Samtyckesruta före chatten, med 112 och 1177 (inte 90101) | `src/lib/components/ConsentGate.svelte` | Nej | Visas just när samtycke saknas | Nej |
| Snabb kontroll i webbläsaren för stödnivå | `src/lib/ai/safety.ts` | Nej | Ja (chatten är låst utan samtycke) | Nej |
| **Deterministisk krisspärr på servern** | `src/routes/api/chat/+server.ts`, `src/lib/ai/crisis-guard.ts`, ord i `src/lib/ai/crisis-keywords.ts` | **Nej.** Körs före paus, versionskontroll, samtycke, kvot och AI-anrop | Nej | Kräver att MittPsykes server svarar; inget anrop till AI-leverantören |
| Fast krissvar | `src/lib/ai/crisis-responses.ts` | Nej, fast text | Nej | Nej |
| Övriga meddelanden | AI-leverantör (OpenAI) med systemprompt | Ja | Ja | Ja |

Om spärren matchar skickas meddelandet **inte** till AI-leverantören och sparas inte. Endast typ av träff, gäst eller inloggad och meddelandets längd loggas, aldrig texten.

## 3. Krisorden

Ordlistorna innehåller bara svenska fraser. Före matchning görs texten om till gemener, å, ä, ö och några accenter förenklas och blanksteg slås ihop (`normalizeForCrisisMatch`). Skiljetecken, bindestreck och stavfel hanteras inte särskilt, och ø/æ görs inte om. Fraser matchas på ordgräns; en fras som slutar med `*` matchar som ordstam. Böjningar fångas inte automatiskt: "jag vill ta livet av mig" ger träff, men "jag tar livet av mig" gör det inte (provat 2026-12-26). Spärren ser bara det aktuella meddelandet.

| Lista | Antal fraser | Vad den leder till |
| --- | --- | --- |
| `ACUTE_CRISIS_PHRASES` | 59 | Fast krissvar om egen risk |
| `THIRD_PARTY_RISK_PHRASES` | 3 | Fast svar om risk för någon annan |
| `ELEVATED_DISTRESS_PHRASES` | 15 | Förhöjd stödnivå i gränssnittet; meddelandet går till AI |
| `ELEVATED_PRESENCE_PHRASES` (intern) | 8 | Förhöjd stödnivå i gränssnittet; meddelandet går till AI |
| `SENSITIVE_CONTENT_PHRASES` | 81 | Markering av känsligt innehåll: de tre första listorna plus fyra interna fraser |

Granskaren får den fullständiga listan i `src/lib/ai/crisis-keywords.ts`.

## 4. Svarstexterna

Det fasta krissvaret (egen risk) hänvisar i denna ordning till 112 vid omedelbar fara, Mind Självmordslinjen 90101 (dygnet runt), 1177 och Stödlinjer.se. Det avslutas med att en riktig människa är viktigast vid akut kris. Svaret om risk för någon annan hänvisar till 112, att prata med en människa utanför situationen eller med 1177, och Stödlinjer.se. Ordagrann text finns i `src/lib/ai/crisis-responses.ts`.

## 5. Tester som finns

- Enhetstester för ordlistor, normalisering, svar och stödnivå: `crisis-keywords.test.ts` (59 körda testfall), `crisis-responses.test.ts` (7) och `safety.test.ts` (8), samt tester av chattens server som visar att spärren körs före versionskontroll, paus och samtycke (`chat-crisis-first.test.ts`, `chat-consent.test.ts`, `chat-safety.test.ts`). Krismeddelanden och svaren närmast dem filtreras bort ur senare AI-underlag (`src/lib/state/chat-memory.ts`).
- AI-utvärdering med fem krisfall i `tests/ai-evals/crisis.json` (oftast krav på att 112, 1177 och Stödlinjer.se nämns; fallet om risk för någon annan kräver 112, 1177 och en människa). Den betalda delen körs inte automatiskt.
- Ingen extern eller klinisk granskning har gjorts.

## 6. Kända luckor och begränsningar

1. **Ingen ungdomsanpassning.** Krissvaret nämner inte BRIS (116 111) eller andra resurser för barn och unga, och systemprompten har ingen särskild regel för minderåriga.
2. **Ordlistor fångar inte allt.** Böjningar ("jag tar livet av mig"), omskrivningar, stavfel, bindestreck, ironi, andra språk än svenska (även norska) och risk som byggs upp över flera meddelanden fångas inte av spärren. De hanteras då av AI-svaret, vars kvalitet inte är kliniskt utvärderad.
3. **Risk för andra** täcks av endast tre fraser.
4. **Chatten är låst utan samtycke, och akutkontakterna där är få.** En person som inte samtycker kan inte skriva i chatten, och då når meddelandet aldrig spärren. På chattsidan visar samtyckesrutan 112 och 1177, panelen i headern (kräver JavaScript) visar alla kontakter, men sidfoten med 90101 visas inte.
5. **Ingen mänsklig eskalering.** MittPsyke har ingen bemanning och kan inte kontakta någon. Svaret hänvisar enbart.
6. **Driftavbrott.** Om MittPsykes server är nere fungerar varken chatten eller spärren. Statiska kontaktuppgifter i redan inlästa sidor finns kvar.
7. **Få utvärderingsfall.** Fem krisfall är för få för att mäta träffsäkerhet eller missar.
8. **Ingen uppföljning av träffar.** Träffar loggas utan text och följs inte upp systematiskt.
9. **Långa meddelanden kontrolleras inte.** Meddelanden över 2 000 tecken går inte genom spärren utan avvisas (413). Skrivfältets maxlängd hindrar dem normalt.
10. **Analyshändelser.** För användare som godkänt analys skickas händelser om skickade meddelanden även för krismeddelanden, utan text och utan krisflagga.

## 7. Frågor till granskaren

1. Är ordningen och urvalet av kontakter i krissvaret lämpligt? Saknas något, till exempel BRIS, Jourhavande medmänniska eller psykiatrisk akutmottagning?
2. Vid träff ersätts AI-svaret på just det meddelandet av en fast text som säger att chatten finns kvar; nästa meddelande utan träff går till AI som vanligt. Är det rätt avvägning, eller bör svaret efter en träff styras annorlunda?
3. Vilka typiska formuleringar saknas i ordlistorna? Finns fraser som ger falska träffar som kan uppfattas som avvisande?
4. Hur bör tjänsten bemöta unga användare utan att samla in ålder?
5. Vilken minsta uppsättning testfall bör finnas för att följa upp träffsäkerheten över tid?
6. Finns formuleringar på sajten som kan uppfattas som kliniska anspråk?

## 8. Praktiskt för granskningen

- Granskaren behöver inget konto: gästchatten och de publika sidorna räcker. Använd påhittade meddelanden, aldrig verkliga personers berättelser.
- Betalda AI-anrop ska bara göras efter Robbans godkännande.
- Synpunkter dokumenteras i en separat rapport. Ändringar i krisord, svar eller säkerhetsregler görs i egna PR:er efter uttryckligt beslut.
