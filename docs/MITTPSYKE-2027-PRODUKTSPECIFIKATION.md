# MittPsyke 2027 – Produktspecifikation

**Status:** Godkänd som gemensamt planeringsunderlag för Claude, Codex och ChatGPT. Produktfrysningen gäller.
**Senast uppdaterad:** 2026-12-30 (svensk tid) – 2027-inriktning och Återblick 2.0 tillagda i avsnitt 17–21.
**Kontrollerad mot:** De äldre statusuppgifterna kontrollerades vid de tidpunkter som anges i avsnitt 1–16. Denna dokumentationsleverans utgår från `origin/main` @ `98f369c7` (merge av PR #312) och granskningspaketet daterat 2026-12-30. Ingen ny kontroll av publicerad miljö har gjorts.
**Plats:** `docs/MITTPSYKE-2027-PRODUKTSPECIFIKATION.md`, länkad från `AGENTS.md` och `docs/NORTH_STAR.md`.

**Läsanvisning:** Avsnitt 1–16 bevarar tidigare beslut och leveranshistorik. Där en äldre framtidsinstruktion skiljer sig från avsnitt 17–21 gäller de senare produktbesluten. Exempel: frågan om startsidans nästa implementation i avsnitt 15 och 16 är historisk efter PR #312. Inga nya utvecklingsuppdrag följer automatiskt av denna uppdatering.

## Statusmarkering

Varje förändring markeras med den högsta nivå som är **belagd**:

| Nivå | Betydelse |
|---|---|
| **Beslutad** | Godkänd av Robban, inte påbörjad eller inte påvisad i kod. |
| **Implementerad** | Finns i en gren eller öppen PR, inte i `main`. |
| **Mergad** | Finns i `main` (kontrollerat med `git merge-base --is-ancestor`). |
| **Driftsatt** | Render har driftsatt commit som innehåller ändringen. |
| **Produktionsverifierad** | Kontrollerad i publicerad HTML eller inloggad vy på mittpsyke.se. |

Ingen ändring får anges med högre nivå än vad som har kontrollerats. Uppgifter som enbart bygger på en sessions egen rapport märks *enligt rapport*.

## Förhållande till befintlig dokumentation

- **`AGENTS.md`** gäller fullt ut, inklusive "Gör inga automatiska commits eller pushar" och kraven på mobil, tangentbord, fokus och kontrast vid UI-ändringar. Detta dokument lägger till produktbeslut; det ersätter inga arbetsregler.
- **`docs/NORTH_STAR.md`** är samordnad med detta dokument (2026-12-25): spelvärldens beskrivningar är borttagna och principerna "välj alltid den lugnaste lösningen", "verktyget tjänar tillståndet", "ingen skuld" och "inga belöningar" gäller oförändrat. **Vid motstridighet gäller detta dokument** för produktomfattning, navigation och design; NORTH_STAR för ton och grundprinciper.
- **`docs/references/`** är historik för spelvärlden. Primär visuell referens för inloggade ytor är `docs/design/min-sida-koncept.png`.
- **`docs/COMPANION_SYSTEM.md`, `docs/COMPANION_WORLD.md`, `docs/COMPANION_FRIEND_ASSETS.md`, `docs/veranda-asset-spec.md`, `docs/sovlage-asset-spec.md`** är historik, inte riktning.
- **SEO-status 2026-12-14 v4** är fortfarande underlag för SEO, men avsnitt 11 här har företräde där de skiljer sig.

---

## 1. Produktvision 2027

**Beslutad.**

MittPsyke hjälper användaren att förstå sina tankar och sitt mående genom dagbok, samtalsstöd med AI och personlig reflektion. Tjänsten är inte ett spel, ett prestationssystem eller en virtuell värld.

**Förtydligande 2026-12-30:** Människan först, dagboken i centrum och AI som frivilligt komplement. Se avsnitt 17 för den samlade inriktningen.

- Färre funktioner, högre kvalitet.
- Lugn, professionell och lättbegriplig.
- Fem huvudingångar: Min dagbok, Samtalsstöd med AI, Återblick, Hitta stöd och Artiklar (Artiklar tillagd genom beslut 2026-12-26, se avsnitt 4).
- Gäster kan skriva och chatta utan konto. Ingen tvingad registrering.
- MittPsyke är inte vård, diagnos, behandling eller akuthjälp.
- Inga nya funktioner under renodlingen och navigationsarbetet.

## 2. Renodlingen och avvecklade funktioner

### Avvecklas helt

| Funktion | Status | Belägg |
|---|---|---|
| Dagbokskalendern (`DiaryCalendar`) | **Mergad** | PR #271 |
| Kvällsincheckningen | **Mergad** | PR #273 |
| Min plats, stugscen, världsstadier och växande landskap i Återblick | **Mergad** | PR #272, #275 |
| Veckonärvaro | **Mergad** (del) | PR #276; RPC-delen i PR #281 är inte i `main` |
| Oanvända scenbilder | **Mergad** | PR #277 |
| Besökare och relationsnivåer | **Beslutad**; borttagning ej verifierad i denna kontroll | NORTH_STAR, beslut 2026-12-25 |
| Kvällstugan / Mitt Hem som plats | **Delvis mergad.** `/dashboard/kvallsstugan` omdirigeras till `/dashboard` (`src/hooks.server.ts`). Texter kvar, se nedan. | |
| Belöningar, upplåsningar, milstolpar, aktivitetsbaserad mekanik | **Beslutad**; slutlig inventering kvarstår | |
| Föränderliga landskap och årstider som spelmekanik | **Beslutad**; slutlig inventering kvarstår | |

### Behålls

- Balder som liten **statisk** figur, endast vid rubriken i Återblick. Ingen animation kopplad till tid, årstid, närvaro eller mående.
- Historisk användardata, samtycke, export och kontoradering (se avsnitt 10).

### Kända kvarvarande referenser i `main` @ `f551d38`

| Fil | Innehåll |
|---|---|
| `src/routes/+page.svelte` | "Mitt Hem samlar det du har sparat", "Balder … finns med i Mitt Hem" |
| `src/routes/sa-fungerar-mittpsyke/+page.svelte` | "se Framsteg", "Han finns med i Mitt Hem", "följer tiden, årstiden och platsen" |
| `src/lib/components/home/CabinProof.svelte`, `SignedInHome.svelte`, `PortalSubnav.svelte`, `WorldColoringExercise.svelte` | Mitt Hem / Kvällstugan |
| `src/routes/register`, `aterstall-losenord`, `spegelvattnet`, `om-mittpsyke`, `dashboard` | Mitt Hem / Kvällstugan |

Antal filer i `src` med träff: Mitt Hem 14, Min plats 3, Kvällstugan 27, kvallsstugan 12, Kvällsincheckning 4, Framsteg 60 (många av Framsteg-träffarna är route-namnet `/framsteg`, som ska behållas). Sök på både produktnamnet **Kvällstugan** och route-stavningen `kvallsstugan`; felstavningen med dubbelt s i synlig text förbjuds redan av `src/lib/bear-only-companion.test.ts`. Samma referenser är **produktionsverifierade** på startsidan och `/sa-fungerar-mittpsyke`.

## 3. PR:er och verifierad leveransstatus

Kontrollerat 2026-12-25 kl. 21 mot `origin/main` @ `f551d38`. Driftsättning på Render och produktion är **inte** kontrollerade för enskilda PR:er.

| PR | Innehåll | Nivå |
|---|---|---|
| #271 | Ta bort dagbokskalendern | Mergad |
| #272 | Ta bort Min plats | Mergad |
| #273 | Ta bort kvällsincheckningen | Mergad |
| #274 | Min plats och spelmekanik ur Återblick | **Stängd utan merge** (ersatt av #275) |
| #275 | Återblick utan Min plats (fas 2) | Mergad |
| #276 | Veckonärvaro av | Mergad |
| #277 | Oanvända scenbilder | Mergad |
| #278 | Ta bort jspdf och adapter-static | Mergad 2026-12-25 |
| #279 | Ta bort oanvänd endpoint för följeslagarens dagliga fråga | Mergad 2026-12-25 |
| #280 | Komplettera kontoexporten med svaren på Återblicks frågekort | Mergad 2026-12-25 |
| #281 | Dra in rätten att registrera veckonärvaro | Mergad. Migrationen körd i produktion 2026-12-26 efter godkännande; behörigheter verifierade |
| #282 | Produktspecifikation och dokumentation | Mergad 2026-12-25 |
| #283 | Kvarvarande texter om Mitt Hem och spelvärlden | Mergad 2026-12-25 |
| #284 | Min sida, navigation, akutpanel, inställningar, publik startsida, humörspårning, integritetstexter | Öppen (utkast). **Ingen merge före Robbans visuella godkännande** |
| #285 | Kontoradering av Återblicks frågekortssvar | Mergad och driftsatt 2026-12-26 |
| #286 | Porträttoptimering (ur #224) | Mergad och driftsatt 2026-12-26 |
| #287 | Användningshändelser i export och kontoradering | Mergad och driftsatt 2026-12-26 (`9d655ff`); migration `20261226100000` körd |

Status kontrollerad via GitHub REST API 2026-12-25 kl. 21. #278–281 är skapade av parallella sessioner; samordna innan nytt arbete påbörjas i samma filer.

Andra öppna PR:er som berör renodlingen: **#224** (bildoptimering för björnen i Mitt Hem, Återblick och Kvällstugan) avser avvecklade ytor och bör stängas eller göras om.

## 4. Min sida och huvudingångarna

**Beslutad.** Inte implementerad.

- **Översikt byter namn till Min sida.** Ny etikett, samma route: `/dashboard`. Återanvänd befintlig dashboard; bygg inget parallellt dashboardsystem.
- Rubrik (H1): **En plats för dina tankar.**
- Underrubrik: **Skriv, reflektera och hitta stöd i din egen takt.**
- Fyra jämnstora navigationskort, 2 × 2 på större skärmar, en kolumn på små:

| Kort | Undertext | Ikon | Mål (befintligt) |
|---|---|---|---|
| Min dagbok | Sätt ord på dina tankar. | Öppen bok | `/dagbok` |
| Samtalsstöd med AI | Samtala med AI. | Pratbubbla | `/chat` |
| Återblick | Reflektion och insikter. | **Bok med bokmärke** (inte stapeldiagram) | `/framsteg` |
| Hitta stöd | Guider och mänskligt stöd. | Hjärta/hand | `/guider` (sektionen *Prata med en människa*, se nedan) |

- **Beslut 2026-12-26 – Artiklar:** ett femte navigationskort under de fyra.
  - Rubrik **Artiklar**, undertext **Läs och lär dig mer om psykisk hälsa.**, diskret tidningsikon (lucide `Newspaper`) och en pil till höger.
  - Mål: den befintliga artikelöversikten `/blogg`. `/artiklar` omdirigeras dit med 301, så kortet länkar direkt till `/blogg`.
  - Kortet tar hela radens bredd från 640 px; under det ligger alla kort i en kolumn.
  - Samma marinblå kortyta och designtokens som övriga kort. Artiklar finns också sist i hamburgermenyn.
  - Ingen ny funktion, inget API och ingen databasändring.

- Längst ner: **Integritet och trygghet** (länk till befintlig integritetsinformation). **Inget kugghjul.**
- **Ingen Balder** på Min sida.
- Inga välkomsttexter utöver rubrik och underrubrik, inga dekorativa landskapsbilder, inga dubblerade navigationsval.
- **Beslut 2026-12-26 – Hitta stöd:** destinationen är `/guider`. Sidan har en sektion för mänskligt stöd (`#manskligt-stod`) med Stödlinjer.se och 1177, och en hänvisning till 112 och 90101. Samma verifierade kontaktvägar som Akut hjälp. Ingen ny sida och ingen AI-funktion. Akut hjälp ligger kvar separat och alltid synlig i headern.
- "Samtalsstöd med AI" är det konsekventa namnet i navigation och på Min sida. Befintliga URL:er och sidtitlar för SEO-landningssidor ändras inte.

## 5. Designreferens: `min-sida-koncept.png`

**Beslutad.** Primär visuell referens: `docs/design/min-sida-koncept.png` (749 × 475 px, beskuren ur Robbans skärmdump av konceptet).

Följ bilden för: marinblå bakgrund, mjuka blå kort, diskreta linjeikoner, typografi, proportioner, rundade hörn, luft och minimalistisk header.

**Bindande undantag från bilden:**

1. Akut hjälp är synlig i headern, även på mobil, utan att en meny öppnas. Bilden saknar akutstöd.
2. Inget kugghjul i sidfoten. Inställningar och konto ligger i profilmenyn.
3. MittPsykes befintliga logotyp, inte hjärtikonen i bilden.
4. Återblick-ikonen är en bok med bokmärke.
5. WCAG 2.2 AA går före bildlikhet. Kortens undertexter har i bilden troligen för låg kontrast och ska justeras om mätningen visar det.
6. Använd befintliga designtokens (`docs/DESIGN_SYSTEM.md`, theme-color `#11151d`). Ingen ny palett.

## 6. Navigation och responsiv header

**Beslutad.** Inte implementerad.

### Inloggad header

- MittPsyke-logotyp – länkar till den publika startsidan (`/`), även för inloggade (beslut 2026-12-27).
- Min sida.
- **Akut hjälp** – alltid synlig textetikett.
- Hamburgermeny – innehåller exakt, i ordning: Startsidan, Min sida, Min dagbok, Samtalsstöd med AI, Återblick, Hitta stöd, Artiklar (beslut 2026-12-27). Samma meny på desktop och mobil. Aktuell sida markeras.
- Menyn öppnas som en flytande panel högerställd under menyknappen, ovanpå innehållet, utan att flytta sidan. Knappen visar ett kryss när menyn är öppen. Menyn stängs med Escape (fokus tillbaka till knappen), vid klick utanför och när en länk väljs.
- Profilmeny – inställningar och kontohantering.

### Inga dubblerade navigationssystem

**Beslut 2026-12-26:** portalraden (`PortalSubnav`) är borttagen från dagbok, Mina reflektioner, inställningar, Gemenskapen och Spegelvattnet. Sidorna har bara sin rubrik (`AuthPageHeader`). Vägarna mellan dem går via headern: menyn (dagbok, Återblick), länken i Återblick (Mina reflektioner), logotypen och Min sida, samt profilmenyn (inställningar).

### Responsivt

- 320–375 px: texten "Min sida" döljs; Min sida nås via menyn.
- Akut hjälp behåller alltid synlig text.
- Klickytor minst 44 × 44 px.
- Ingen horisontell overflow vid 320 px.

### Startsidan för inloggade

**Beslut 2026-12-27:** inloggade som besöker `/` ser den publika startsidan och förblir inloggade. Det ersätter beslutet 2026-12-25 om att omdirigera inloggade till `/dashboard`.

- Alla, inloggade som utloggade, gäster och utgångna sessioner, får den publika startsidan.
- `/dashboard` skickar utloggade till `/login?redirect=/dashboard`, aldrig tillbaka till `/`.
- `/` svarar redan med `cache-control: private, no-store` och `Vary: Cookie, Authorization` (`src/hooks.server.ts`).
- Publik SEO, gästfunktioner och direkta länkar påverkas inte; `?post=`-omdirigeringen till bloggen gäller fortfarande.

### Publik header och startsida

- Publik startsida anpassas till den renodlade tjänsten; referenser till Mitt Hem, Min plats och spelvärlden tas bort.
- **Beslut 2026-12-26:** stugbilden med Balder vid lägerelden och landskapsbilden i kontosektionen tas bort. Startsidan har samma lugna identitet som Min sida, med befintliga tokens och utan ny stor dekorativ illustration. SEO-innehåll, gästfunktionalitet och tydliga ingångar till dagbok och samtalsstöd bevaras. Implementerad i #284.
- Gäster kan fortfarande skriva och chatta utan konto.
- Den publika navigationen ändras endast så långt som krävs för konsekventa namn (avsnitt 4).

## 7. Återblick och Mina reflektioner

**Delvis mergad** (Min plats och spelmekanik borta via #275). Övrigt **beslutat**.

- URL: `/framsteg` behålls. Synlig rubrik: **Återblick**.
- Vyer: **Mina insikter** (standard), **Humör och mönster**, **Min utveckling**.
- Periodval: **30 dagar, 3 månader, 6 månader**.
- **Mina reflektioner** nås via en tydlig länk inom Återblick, till befintlig `/dashboard/reflektioner`. Ingen reflektionsfunktion får försvinna.
- Balder: liten statisk figur bredvid rubriken.
- Läsbarhet, lugna färger, tydlig hierarki, mobilanpassning. Ingen spelmekanik eller prestationsbaserad design.

### Inställningar

**Beslut 2026-12-26:** inställningssidan renodlas. Borttaget: Balder, veckomålet och valet av kort på startsidan. Kvar: tilltalsnamn, utseende (tema), lösenord, mejlutskick, Din data (export), SMS-uppdateringar, samtycken, Mina mål, AI-kontext och Radera konto. Tidigare sparade värden för veckomål och startsidekort ligger kvar i `user_metadata` men läses och skrivs inte längre. **Status:** implementerad i PR #284, ej mergad.

## 8. Tillgänglighetskrav

**Beslutad.**

- WCAG 2.2 AA på alla berörda ytor.
- Kontrast **mäts** för text, ikoner och fokusmarkeringar mot faktisk bakgrund. Anta inte att den är godkänd.
- Klickytor minst 44 × 44 px.
- Full tangentbordsnavigering i header, hamburgermeny, profilmeny och kort, med synligt fokus och logisk ordning.
- Menyer har korrekta ARIA-attribut, stängs med Escape och återför fokus.
- En H1 per sida. Ikoner är dekorativa (`aria-hidden`) när texten bär betydelsen.
- Ingen layoutförskjutning när menyer öppnas.

## 9. Akutstöd och AI-säkerhet

**Beslutad.** Inte implementerad.

- Etikett: **Akut hjälp**.
- Innehåll: 112, Mind Självmordslinjen 90101, 1177 (och Stödlinjer.se).
- Nås med **ett klick**, oberoende av AI, inloggning och hamburgermeny.
- Ingen ny stödfunktion.

**Beslut 2026-12-25:** Akut hjälp i headern öppnar en **tillgänglig panel** som återanvänder befintlig akutinformation (i dag i sidfotens kolumn "Vid akut läge" i `src/routes/+layout.svelte` och i `HomeSafetyStrip.svelte`). Krav:

- Informationen är statisk i koden och fungerar utan AI, inloggning och externa API-anrop.
- Kontaktuppgifter och länkar verifieras mot officiella källor innan panelen levereras.
- Panelen fungerar med tangentbord, skärmläsare och mobil: dialogroll med tillgängligt namn, fokus flyttas in vid öppning och tillbaka vid stängning, stängs med Escape och med en synlig stängknapp.
- Ingen ny stödtjänst, ingen datainsamling och ingen spårning av öppningar.

AI-säkerhet:

- AI-säkerhetsregler, krisflöde och skydd mot upprepat bekräftelsesökande ändras inte (`AGENTS.md`, `docs/AI_GUIDELINES.md`).
- Tydlig information om att AI-samtalsstödet inte ersätter vård behålls i chatten och på berörda sidor.
- Inga betalda AI-anrop i test. Mockad adapter.

## 10. Integritet, historiska användardata, export och kontoradering

**Beslut 2026-12-26:** export och kontoradering ska täcka samma personuppgifter, även pseudonymiserade.

| Uppgift | Export | Kontoradering |
|---|---|---|
| Svar på Återblicks tidigare frågekort (`framsteg_comprehension_responses`) | Driftsatt (#280) | Driftsatt (#285) |
| Pseudonymiserade användningshändelser (`product_funnel_events`) | Driftsatt (#287) | Driftsatt (#287) |

Migrationen `20261226100000_allow_funnel_event_erasure` kördes 2026-12-26 före driftsättningen och innehåller exakt `grant delete on table public.product_funnel_events to service_role;` – inga andra behörighets- eller dataändringar. Verifierat efteråt: `service_role` DELETE ja, UPDATE/TRUNCATE nej; `authenticated` och `anon` saknar DELETE och SELECT; antal rader oförändrat. Både export och radering väljer rader enbart på pseudonymen för den inloggade användarens eget id (serverberäknad, aldrig från klienten), och integrationstesterna mot Postgres visar att ingen annan användares rader exporteras eller raderas. `FUNNEL_USER_REF_SALT` finns i Render (kontrollerat utan att värdet visats eller loggats).

Integritetstexterna beskriver avvecklade funktioner (kvällsincheckningar, följeslagarsvar, rörelsedata, veckoreflektioner, frågekortssvar) som **historiska uppgifter** som exporteras och raderas men inte längre samlas in (#284).


**Beslutad.**

- Ingen ny datainsamling, ingen ny spårning.
- Inga destruktiva databasmigrationer. Tabeller för avvecklade funktioner (värld, kvällsincheckning, veckonärvaro med flera) ligger kvar.
- **Kontoradering ska bevisligen fortsätta radera data i tabeller för avvecklade funktioner**, även när koden som skrev till dem har tagits bort. Ett test ska visa detta.
- **Export ska fortsätta innehålla** användarens historiska data från avvecklade funktioner, i begriplig form (jämför PR #280).
- Samtyckesflöden ändras inte.
- Integritetsrelaterad copy ändras endast efter verifiering av faktisk implementation (`AGENTS.md`).

## 11. SEO och stabila URL:er

**Beslutad.**

- Inga URL:er byter namn. Bland annat `/dashboard`, `/framsteg`, `/dashboard/reflektioner`, `/chat`, `/dagbok` behålls.
- Borttagna routes listas med beslut: **301** (med mål) eller **410**. Inga 404 för adresser som funnits i sitemap eller i Android-appen (Capacitor). Befintligt: `/dashboard/kvallsstugan` → `/dashboard` (301).
- Inga nya landningssidor. `/ai-samtalsstod-online` och `/premium` rörs inte.
- Publika texter och metadata som beskriver avvecklade funktioner uppdateras, särskilt startsidan och `/sa-fungerar-mittpsyke` (text, meta description, og:title/twitter:title, som i dag är layoutens standardtext).
- `llms.txt` och JSON-LD hålls i överensstämmelse med produkten. Nuläge (**produktionsverifierat** 2026-12-25): `llms.txt` säger Återblick; startsidan har `@graph` med WebSite, Organization och WebApplication. `WebApplication.url` saknar avslutande snedstreck.
- Inga massomskrivningar av titlar eller innehåll utan belägg från Search Console.

## 12. Testkrav och acceptanskriterier

### Alltid

- `npm run check`, `npm run build`, full CI och relevanta webbläsartester gröna.
- Inga tester försvagas eller tas bort för att få grön CI. Tester för borttagen funktionalitet tas bort tillsammans med funktionen, och det redovisas.
- CI: högst en omkörning. Fallerande tester namnges per körning. Faller samma test två gånger: stoppa och rapportera.
- Syntetiska testkonton **endast i lokal testmiljö**. Inga nya testkonton i produktion. Inga riktiga användaruppgifter i tester, skärmbilder eller rapporter.

### Acceptanskriterier – navigation och Min sida

1. `/dashboard` visar rubrik, underrubrik, de fyra korten och det radbreda kortet Artiklar enligt avsnitt 4; korten leder till befintliga funktioner.
2. Inloggad header innehåller logotyp, Min sida, Akut hjälp, hamburgermeny och profilmeny – inget annat.
3. Akut hjälp är synlig utan menyinteraktion vid 320, 375, 768 och 1440 px.
4. Ingen horisontell overflow vid 320 px.
5. Alla klickytor ≥ 44 × 44 px.
6. Uppmätt kontrast klarar WCAG 2.2 AA för all text och alla ikoner; mätvärden redovisas.
7. Tangentbordsnavigering fungerar genom hela headern, menyerna och korten med synligt fokus.
8. Inget kugghjul i sidfoten; inställningar nås från profilmenyn.
9. Ingen Balder på Min sida.
10. Mina reflektioner nås från Återblick.
11. Inga sökträffar på Mitt Hem, Min plats, Kvällstugan eller Kvällsincheckning i synlig text.
12. Inga URL-ändringar; omdirigeringar för borttagna routes fungerar.
13. Kontoradering och export täcker data från avvecklade funktioner (test).
14. Skärmbilder före/efter vid 320, 375, 768 och 1440 px, bredvid `min-sida-koncept.png`, tagna med syntetiskt testkonto.

## 13. Arbetsregler, leveransordning och godkännandekrav

### Arbetsregler

- Följ `AGENTS.md`. Inga automatiska commits eller pushar utöver vad Robban uttryckligen godkänner för en given uppgift.
- Kontrollera aktuell `main` och öppna PR:er innan arbete påbörjas. Samordna med parallella sessioner; skapa inga konkurrerande implementationer.
- Skydda befintliga lokala ändringar. Arbeta i isolerade grenar.
- Kontrollera beroenden innan kod och bilder tas bort, inklusive Capacitor-bygget och redaktionellt innehåll i databasen.
- Ändra inga Render-inställningar utan godkännande.
- Inga egna funktioner eller dekorativa komponenter utanför godkänd omfattning.

### Leveransordning

| Steg | Innehåll | Förutsättning |
|---|---|---|
| **D0** | Lägg in detta dokument i repot, länka från `AGENTS.md`, uppdatera `NORTH_STAR.md` så att den inte motsäger avsnitt 1–2. | Robbans godkännande av dokumentet. |
| **B (pågår)** | Avveckling av spelvärlden: PR #278–281 färdigställs; kvarvarande texter (avsnitt 2) tas bort; omdirigeringar; radering/export-test. | – |
| **Verifiering** | Avvecklingen mergad **och** driftsatt; publika och inloggade ytor kontrollerade i produktion. | B klar. |
| **C** | Navigation, header, akutpanel och Min sida i en separat PR. | Verifiering klar. Konceptbilden finns i `docs/design/`. |
| **D** | Återblick: Mina reflektioner-länk och statisk Balder. | Kan göras i C eller separat. |
| **E** | Slutrapport och oberoende bedömning 1–10 per område, endast för driftsatta och verifierade förändringar. | C och D driftsatta. |

### Godkännande

- Varje PR kräver grön obligatorisk CI och Robbans uttryckliga godkännande före merge.
- Steg C kräver dessutom Robbans **visuella godkännande** av förhandsgranskningen före merge.
- Ingen driftsättning utan godkänd merge.

---

## Slutinventering 2026-12-26

Genomsökt: all synlig text i `src/**/*.svelte`, artiklar (`src/content`), `llms.txt`, samt produktion (publika sidor). Status gäller `min-sida-navigation` (#284) ovanpå `main`.

**Inga kvarvarande synliga referenser** till Mitt Hem, Min plats, Kvällstugan, världsstadier, besökare, belöningar, upplåsningar eller veckomål i inloggade eller publika ytor. Ingen dubblerad navigation: portalraden är borttagen och headern har exakt de beslutade delarna.

Fynd från inventeringen och beslut 2026-12-26:

| Fynd | Beslut | Status |
|---|---|---|
| Stugbild med Balder vid lägereld på publika startsidan | Tas bort; lugn identitet som Min sida | Implementerad i #284 (`CabinProof`, scenbilder och relight-skript borttagna) |
| "14 dagar med avtryck" och heatmap på `/humorsparning` | Tas bort; förhandsvisningen ska motsvara Återblicks diagram, neutral visualisering | Implementerad i #284 (påhittat linjediagram, 30 dagar / 3 / 6 månader) |
| Milstolpen "Första ordet" | Död kod tas bort efter beroendekontroll | Implementerad i #284 (`MilestoneToast`, `milestone-state.ts` borttagna) |
| "Mina mål" | Behålls, utan poäng, streaks, belöningar, aktivitetskrav eller prestationsbaserade påminnelser | Verifierat; test i `settings-renodling.test.ts` |
| Kvällsincheckningar i integritetstexter | Beskrivs som historiska uppgifter | Implementerad i #284 |

## Öppna beslut och blockerare

1. ~~Destination för Akut hjälp~~ – beslutad 2026-12-25: tillgänglig panel (avsnitt 9).
2. **Merge av PR #278–281** kräver Robbans godkännande; #281 innehåller en databasändring. Blockerar verifieringen före steg C.
3. ~~Målsida för kortet Hitta stöd~~ – beslutad 2026-12-26: `/guider` med sektion för mänskligt stöd.
4. ~~Portalraden~~ – beslutad 2026-12-26: borttagen.

## 14. Renodlingsfasen avslutad (beslut 2026-12-26)

Med besluten ovan avslutas renodlingsfasen. **Inga ytterligare funktioner eller större designförändringar utan nytt uttryckligt beslut från Robban.** Kvar är endast Robbans visuella godkännande och merge av #284; därefter driftsätts den manuellt på Render och verifieras.

## 15. Utvecklingslogg 2026-12-27

Tider i svensk tid (CET). Kontrollerat mot GitHub och Render 2026-12-27 kl. 21.20.

**Produktionsläge:** live på Render är `b78583df` (#304), driftsatt 21:08. Efter den har bara
dokumentation mergats (#305, `5c7d508e`). Produktfrysningen gäller till cirka 2027-01-25.

### Rättelse till avsnitt 3 och 14

#284 (Min sida och förenklad navigation) mergades 2026-12-26 10:57 (`cd2c2438`) och är
driftsatt. Raden i avsnitt 3 som säger "Öppen (utkast)" och kvarstoden i avsnitt 14 är
därmed inaktuella.

### Leveranser 2026-12-27

| PR | Innehåll | Merge-commit | Merge (CET) | Driftsatt |
|---|---|---|---|---|
| #295 | Lösenordsåterställning med `token_hash`-länkar och kontobunden kaka | `836c6b35` | 04:31 | Ja, 04:34 |
| #299 | Egna söktitlar och sökbeskrivningar för fem sidor | `766fd46c` | 14:22 | Ja, 14:24 |
| #300 | Dokumentation: driftsättningen av #299 | `1f9f9bc9` | 14:33 | Ingen driftsättning behövs |
| #301 | Planering: SEO-förslag för nattångestsidorna (ej genomfört) | `642dc282` | 15:48 | Ingen driftsättning behövs |
| #302 | Menyn som flytande panel, Startsidan och Min sida i menyn, logotypen till `/` | `5d989816` | 17:23 | Ja, 17:25 |
| #303 | Startsidan: samma innehållsbredd för heron och alla sektioner | `1fe27142` | 17:58 | Ja, 18:00 |
| #304 | Sidhuvud: dynamisk sidindikator och central route-mappning | `b78583df` | 21:05 | Ja, 21:08 |
| #305 | Planering: produktpresentation på startsidan (ej genomfört) | `5c7d508e` | 21:16 | Ingen driftsättning behövs |

Inga nya serverfel efter någon av driftsättningarna. Ingen produktionsmigration.

### Beslut 2026-12-27

- **Startsidan för inloggade:** inloggade som går till `/` ser den publika startsidan och
  förblir inloggade. Ersätter omdirigeringen till Min sida från 2026-12-25 (avsnitt 6).
- **Logotypen** leder alltid till `/`. **Menyn** för inloggade: Startsidan, Min sida, Min dagbok,
  Samtalsstöd med AI, Återblick, Hitta stöd, Artiklar, samma på desktop och mobil.
- **Sidindikator** bredvid logotypen visar aktuell sida. Namnen kommer från
  `src/lib/navigation/page-names.ts`, som också styr menyn och korten på Min sida. Under 480 px
  döljs chevronen och långa namn kortas med ellips; under 390 px döljs indikatorn. Akut
  hjälp-knappen är oförändrad.
- **Produktpresentation på startsidan:** planen är godkänd (`docs/planning/startsida-produktpresentation.md`),
  med växeln "Dagbok | Chatt" på mobil och Dagbok förvalt, ingen Balder-rad på startsidan och
  gästläge och konto som likvärdiga val. Implementeras inte under frysningen och kräver ett
  separat godkännande.
- **Lösenordsåterställning:** koden för `token_hash` är live, men e-postmallen i Supabase
  använder fortfarande `{{ .ConfirmationURL }}`. PR #298 (Codex) är kvar som utkast med
  blockerare: Supabase Auths skydd mot samtidiga verifieringar och Resends länkhantering är
  inte verifierade. Incidentunderlaget hålls privat och finns inte i repot.
- **GA4 och Rampify** är fortsatt avstängda i produktion.

### Kommande beslut

| När | Vad |
|---|---|
| 2027-01-27 | Uppföljning av söktitlarna i #299 (28 dagar), enligt `docs/audits/seo-ctr-titlar-2026-12-27.md`. Ingen automatisk återställning |
| 2027-01-27 | Beslut om nattångestsidorna (`docs/planning/seo-nattangest-2027-01.md`), efter uppföljningen av #299 |
| Efter frysningen (cirka 2027-01-25) | Om och när produktpresentationen på startsidan ska implementeras |
| Ingen tidpunkt | #298 och e-postmallen för återställning, när blockerarna är lösta |

Fram till dess prioriteras bara konkreta, rapporterade användarproblem.

## 16. Startsidan 2.0: undantag från frysningen (beslut 2026-12-28)

Robban godkände 2026-12-28 ett avgränsat undantag från produktfrysningen för startsidans
redesign (startsidan 2.0). Undantaget gäller bara startsidan. Det nya visuella konceptet behålls
och granskningens fynd åtgärdas inom det. Ingen merge eller driftsättning sker utan Robbans
godkännande. Se `docs/planning/startsida-2.0.md`.

## 17. Från skrivande till självförståelse (beslut 2026-12-30)

**Planeringsunderlag godkänt; produktfrysningen kvarstår.** Människan först. Dagboken är produktens centrum. Användaren ska kunna börja utan konto, skriva utan prestationskrav och hitta tillbaka till sina egna ord. AI är ett tydligt märkt, frivilligt komplement, inte huvudidentiteten. Svensk identitet och enkel, varm svenska ska märkas genom hela tjänsten. MittPsyke ersätter inte vård; vid akut fara gäller 112, för vårdråd 1177 och för vidare mänskligt stöd stodlinjer.se.

Inga poäng, nivåer, belöningar, brutna streaks, automatiska hälsobedömningar, orsakspåståenden eller påhittade insikter. Teman och jämförelser ska kunna följas till det användaren faktiskt har skrivit eller själv registrerat. Inga nya AI-anrop, datakällor, databasmigrationer eller ändringar av analys- eller samtyckeslogik beslutas här. Återanvändning av befintlig logik och komponenter har företräde. Gäst och konto, hälsodatasamtycke och separat AI-godkännande ska hållas isär; logga eller tracka inte känslig fritext.

| Del | Status 2026-12-30 | Gräns |
|---|---|---|
| **Startsidan 2.1** | **Implementerad och mergad** genom #312 på `origin/main` @ `98f369c7`. **Driftsatt enligt det aktuella produktuppdraget**, men inte produktionsverifierad i denna dokumentationssession. | Dagbok i centrum, AI frivilligt, svensk identitet, kravlöst skrivande och start utan konto. Ingen ytterligare startsidesändring planeras. De äldre framtidsinstruktionerna i avsnitt 15–16 är historik. |
| **Dagboken 2.0** | **Planerad**, implementation väntar på produktgodkännande. | Se avsnitt 18. |
| **Återblick 2.0** | **Föreslagen**, implementation blockerad av två P1 och produktfrysningen. | Se avsnitt 19–20. |

”Implementerad”, ”mergad”, ”driftsatt” och ”produktionsverifierad” behåller betydelserna i tabellen överst. Granskningspaketets tidigare testresultat är rapporterade resultat, inte nya körningar här. `origin/main` bekräftar #312:s merge; den exakta liveversionen och inloggade produktionsflöden är inte kontrollerade här.

## 18. Dagboken 2.0

**Planerad förbättring, inte ett implementationsbeslut.** Dagboken ska vara en lugn plats för skrivande och återläsning, inte ett administrationssystem.

| Område | Befintligt på `origin/main` eller tidigare beslutat | Utvecklingsbehov |
|---|---|---|
| Skrivande | Gästen kan börja med lokalt utkast; inloggad användare kan spara i dagboken. Skrivyta, daterad lista, äldre inlägg och redigering finns. | Tydligare och mer distraktionsfri skrivupplevelse, särskilt på mobil. Hjälp och AI ska vara frivilliga. Skydda utkast vid navigation och misslyckat sparande. |
| Sökning | Sökning i **Mina reflektioner** är en annan funktion. Ingen beslutad generell dagbokssökning. | Hitta tidigare egna anteckningar med tydlig omfattning, behörighet, tomläge och felläge. Bestäm även hur äldre inlägg och gästutkast omfattas. |
| Datum och historik | Daterade inlägg i en lista, nyaste först. Publik copy ”Se när du skrev” motsvarar detta. `DiaryCalendar` togs bort via #271. | Enkel datum- och historiköversikt. **Återinförande av kalender är inte beslutat.** Välj utformning efter inventering och produktbeslut. |
| Viktiga anteckningar | Ingen beslutad markering i aktuell dagbok. | Användaren ska kunna markera och hitta egna viktiga anteckningar. Bestäm innebörd, lagring, export och radering före implementation. AI ska inte välja åt användaren. |
| Lagring och trygghet | Lokalt gästutkast, kontosparande, samtycke och integritetspolicy beskrivs i befintliga flöden. | Kort, korrekt information nära skrivandet om vad som lagras och var. Kontrollera faktiskt dataflöde innan integritetscopy ändras; länka till integritetspolicyn för detaljer. |

Godkänn först scope och datakontrakt. Sökning, markering och datumöversikt får inte bygga på antaganden om hur anteckningar lagras. En ny kalender eller databasändring följer inte av denna plan.

## 19. Återblick 2.0 – föreslagen inriktning

**Föreslaget, i väntan på produktgodkännande.** Behåll URL `/framsteg`, Återblick som sidnamn, **Mina insikter**, **Humör och mönster**, **Mina reflektioner**, historiska kvällsreflektioner och Balder som liten **statisk** följeslagare. Ingen kvällsincheckning återinförs. Behåll befintliga påminnelser, länkar, frivilliga förslag, tillstånd, användarstyrda temakorrigeringar och källunderlag.

Den granskade koden visar att `development` främst innehåller senaste veckan och historiska kvällar. Veckokortet påverkas inte av periodvalet och kan döljas när underlaget är tunt. Halvårsanalys finns i Humör och mönster; återkommande teman och periodobservationer finns i Mina insikter. Regelanalysen har redan period- och ägaravgränsning, läsgräns och signal för ofullständigt underlag. Varför en enskild persons vy är tom kan inte avgöras utan dennes data. Se [granskningsrapporten](planning/aterblick-2.0-review/aterblick-2.0-granskning.md).

1. Byt den **synliga etiketten** Min utveckling till **Över tid**. Behåll internt flik-id `development`, URL, fokus och tangentbordsbeteende.
2. Gör periodval och periodöversikt mer framträdande. Flytta den **befintliga** halvårspresentationen till Över tid när dess underlag och regressioner är säkrade. Undvik dubbla slutsatser i flera flikar.
3. Visa återkommande teman tydligare med korrekt täljare/nämnare, källstatus och möjlighet att öppna underlag. Daterade exempel ska länka till användarens **egna** anteckningar och försvinna om källan inte längre är tillgänglig. Respektera dolda eller omdöpta teman och saknade utdrag.
4. Håll historiska kvällsreflektioner separata från dagbokstexter och humörvärden. Bevara deras läsning där historik finns, utan ny insamling.
5. Pröva bredare responsiv layout: ungefär 1180 px som prototypens riktmärke, två kolumner på desktop där de hjälper och en tydlig kolumn på mobil. Återanvänd befintliga designtokens, navigation, typografi och komponenter.
6. Visa gäst, inget underlag, tunt eller ofullständigt underlag, läsfel och saknat eller återkallat samtycke som **olika** tillstånd. Saknade registreringar får inte tolkas som noll mående eller som uteblivet skrivande.

**Periodkontrakt:** Periodberoende sammanställningar och utdrag ska motsvara samma valda 30, 90 eller 180 dagar och visa rätt datum. Personliga sparade val, till exempel egna påminnelser, behöver inte omtolkas som perioddata; märk deras omfattning. Om senaste veckan behålls ska dess oberoende av periodvalet förklaras. Bevara befintliga samtycken, säkerhetsgränser, täckningströsklar, krisskydd och ägarkontroller. Inga nya AI-anrop. Ett skrivdiagram eller nytt månatligt antal skrivna texter ingår **inte** förrän separat korrekt datahärledning godkänts.

**Visuell referens:** [HTML-prototyp](planning/aterblick-2.0-review/prototyp.html) och bilder vid [320](planning/aterblick-2.0-review/bilder/320.png), [390](planning/aterblick-2.0-review/bilder/390.png), [768](planning/aterblick-2.0-review/bilder/768.png) och [1440 px](planning/aterblick-2.0-review/bilder/1440.png). Uppgifterna är fiktiva. Diagram, utdrag, navigation och Balder är illustrationer eller platshållare, inte produktionsdata eller godkänd implementation. Befintliga komponenter och faktiska datakontrakt har företräde framför prototypen.

## 20. Granskningsresultat och grind före implementation

Källa: [Återblick 2.0 – granskningspass 2026-12-30](planning/aterblick-2.0-review/aterblick-2.0-granskning.md). Paketets titel säger ”oberoende”, men samma assistent tog fram föregående koncept. `main` lästes filvis via GitHub, inte som en pinnad atomär commit, och ingen användares data undersöktes. Granskningen är avgränsad, inte ett säkerhetsintyg eller en fullständig testinventering.

| Grad | Fynd | Krav |
|---|---|---|
| **P0: 0** | Inget identifierat i avgränsad granskning. | Fortsatt kontroll krävs. |
| **P1: 1 av 2** | `monthly.entryCount` är **humörregistreringar**, inte antal dagboksanteckningar. | **Blockerat:** använd korrekt märkt humörunderlag eller avstå från skrivdiagram. Nytt skrivaggregat kräver separat produktbeslut och tester. |
| **P1: 2 av 2** | Prototypen saknar komplett funktionell motsvarighet till befintliga flikar, samtycke, påminnelser, länkar och felhantering. | **Blockerat:** inventera på pinnad aktuell `main`, skapa bevarandelista per funktion och tillstånd och verifiera den före implementationsgodkännande. |
| **P2: 1 av 3** | Halvårsanalysen ligger i annan flik än Min utveckling. | Samla periodöversikten under Över tid utan dubblering. |
| **P2: 2 av 3** | Smalt skal och begränsad informationshierarki. | Pröva bredare responsiv layout och läsbarhet. |
| **P2: 3 av 3** | Fiktiva utdrag står stilla vid periodbyte och diagrammet är illustrativt. | Verkliga sammanställningar och utdrag ska följa vald period; visa inte illustrativa tal som personlig data. |
| **P3: 1** | Balder, navigation och typografi är platshållare. | Återanvänd faktiska komponenter och tokens. |

**Båda P1 måste vara hanterade innan implementation godkänns.** Granskningspaketet rapporterar PASS i fristående prototyp vid 320, 390, 768 och 1440 px för tre perioder, sex exempellägen, öppningsbart underlag, Enter, vald period, bredd och frånvaro av JS-fel eller HTTP-anrop. Se [testskript](planning/aterblick-2.0-review/test_prototyp.py) och [testresultat](planning/aterblick-2.0-review/testresultat.txt). Dessa tester har **inte körts om** i dokumentationsleveransen. Paketet använde `set_content` eftersom `file:`-URL blockerades. Det testade inte produktionsappen, full tillgänglighet, databasen, `npm run check` eller `npm run build`.

## 21. Beslut och rekommenderad arbetsordning 2027

**Kvarstående produktbeslut:** kalenderns eventuella återinförande; sökningens omfattning; hur viktiga anteckningar markeras och lagras; vilka Återblickskort som följer periodvalet; om ett nytt skrivaggregat alls behövs; och godkännande av etiketten Över tid och halvårsanalysens placering. Kontrollera även aktuell driftstatus och inloggade flöden separat innan något märks produktionsverifierat.

1. **Fas 1 – slutför planering och produktbeslut.** Inventera pinnad aktuell `main`, tester, datakontrakt, samtycke, periodbyte, sena svar, ofullständig läsning och historiska kvällar. Hantera båda P1 och invänta uttryckligt produktgodkännande under produktfrysningen.
2. **Fas 2 – Dagboken 2.0.** Skrivupplevelse och utkastssäkerhet, därefter sökning och enkel datum/historik. Markeringar och lagringscopy följer beslut om dataflöden. Kalender läggs inte till utan separat beslut.
3. **Fas 3 – Återblick 2.0.** Flytta befintlig presentation och ändra informationshierarki, bind periodens underlag till anteckningslänkar och bevara alla befintliga funktioner. Prototypen vägleder responsiv design, inte databeräkning.
4. **Fas 4 – gemensam kvalitet.** Testa syntetiska 30/90/180-dagarsfall, gäst och konto, tomt/tunt/fullt/ofullständigt underlag, läsfel, återkallelse, sena svar, dolda teman och anteckningar utan humör. Kontrollera mobil 320/390, 768 och desktop 1440, tangentbord, synligt fokus, etiketter, kontrast, skärmläsare och länkar. Kör relevanta regressionstester, `npm run check` och `npm run build` när appkod faktiskt ändras. Visuell granskning och leveransbeslut sker separat.

**Avgränsning för denna dokumentationsleverans:** Ingen produktionskod, migration, ändrad analys eller samtyckeslogik, commit, push, PR eller deploy. Tidigare lokala ändringar bevaras. Nästa utvecklingsfas väntar på användarens godkännande.
