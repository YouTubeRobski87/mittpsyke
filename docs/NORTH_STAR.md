# NORTH STAR

> MittPsyke hjälper människor att förstå sina tankar och sitt mående.
> Färre funktioner. Högre kvalitet. Alltid den lugnaste lösningen.

North Star är vår kompass för ton och grundprinciper.

Produktomfattning, navigation och design för 2027 beskrivs i
[MittPsyke 2027 – Produktspecifikation](MITTPSYKE-2027-PRODUKTSPECIFIKATION.md). Vid motstridighet
gäller specifikationen för omfattning, navigation och design, och North Star för ton och
grundprinciper.

## Vad MittPsyke är

MittPsyke är en lugn, professionell och lättbegriplig tjänst för dagbok, samtalsstöd med AI och
personlig reflektion. Den har fyra huvudingångar: **Min dagbok**, **Samtalsstöd med AI**,
**Återblick** och **Hitta stöd**.

MittPsyke är inte ett spel, ett prestationssystem eller en virtuell värld. MittPsyke är inte vård,
diagnos, behandling eller akuthjälp.

> **Beslut 2026-12-25:** Spelvärlden är avvecklad: Mitt Hem, Kvällstugan med Kvällsincheckning, Min plats,
> världsstadier, föränderliga landskap och årstider som mekanik, besökare och relationsnivåer,
> veckonärvaro, belöningar och upplåsningar. Den tidigare beskrivningen av MittPsyke som "en plats"
> med en levande värld finns i git-historiken och är inte längre riktning.

## Grundkänsla

Tjänsten ska kännas trygg, varm, stillsam, personlig och tydlig.

Användaren ska kunna komma tillbaka när det passar, utan krav och utan att något har gått förlorat.

## Den viktigaste principen

Om två lösningar är lika bra tekniskt väljer vi alltid den lugnaste.

Det betyder oftast mindre animation, mindre brus, mer luft, färre färger, enklare copy, tydligare hierarki och mjukare övergångar.

## Verktyget tjänar tillståndet

Verktyget ska tjäna användarens tillstånd, inte jaga användarens uppmärksamhet.

- AI:n ska hjälpa, inte imponera. Fullständig princip: `docs/AI_GUIDELINES.md`.
- Dagboken ska bjuda in, inte pressa användaren att skriva mer än hen vill.
- Statistik ska hjälpa användaren förstå, inte få hen att prestera.

Beslutstest inför varje ny idé:

> Passar detta MittPsyke för att det hjälper användaren – eller för att det fångar mer uppmärksamhet?

## Dagboken och reflektionen är primära

Användarens egna ord är kärnan. Återblick visar vad som återkommer i det användaren själv har
valt att spara, i lugna och begripliga vyer. Ingenting i tjänsten ska få användaren att skriva för
att låsa upp något.

### Live-röstsamtal och minne

Live är flyktigt. Dagboken är minnet. Humöranalysen använder bara material som användaren aktivt valt att spara.

Framtida live-samtal ska vara röst till röst, utan automatisk texttråd eller långtidslagring. Efteråt väljer användaren att spara en granskad, kort sammanfattning i dagboken, spara ljud om stöd finns, eller spara inget. Ingenting sparas automatiskt.

Sammanfattningen ska återge det användaren faktiskt uttryckte. Röstläge och ljudegenskaper får inte användas för humörpoäng eller psykologiska slutsatser. Säkerhetsregler gäller även när ingenting sparas.

Arkitektur, datagränser och leveransordning finns i [Live-röstsamtal](LIVE_VOICE_ARCHITECTURE.md). Principen införs där som plan; dagens diktering i textchatten är inte ett separat live-läge.

## Balder

**Balder, björnen, är MittPsykes varumärkesfigur.**

Balder är en liten, statisk figur. Han visas diskret bredvid rubriken i Återblick och ingen
annanstans i den inloggade tjänsten. Han påverkas inte av tid, årstid, närvaro eller mående, och
det finns inga relationsnivåer, besökare eller annan spelmekanik kopplad till honom.

`docs/COMPANION_SYSTEM.md`, `docs/COMPANION_WORLD.md` och `docs/COMPANION_FRIEND_ASSETS.md` är
arkiverade förslag och ingen riktning.

## Akutstöd

Akut hjälp ska alltid vara nåbar med ett klick, oberoende av AI, inloggning och menyer.
Hänvisningen är tydlig men inte alarmistisk: 112 vid akut fara, Mind Självmordslinjen 90101,
1177 för vårdråd och Stödlinjer.se för vidare stöd.

## Ingen skuld

MittPsyke ska aldrig skapa skuld.

Undvik röda badges, brutna streaks, "du missade igår", stressiga notifieringar och krav på prestation.

Om någon varit borta länge säger MittPsyke:

> Vad fint att se dig igen.

Inte:

> Din streak är bruten.

## Inga belöningar

MittPsyke belönar inte. Det finns inga poäng, nivåer, upplåsningar eller milstolpar.

Insikter ska hjälpa användaren förstå, inte annonseras som prestationer.

## Vad vi vill undvika

- överdrivna animationer
- stressiga rörelser
- för mycket text
- konstanta notifieringar
- figurer som kräver uppmärksamhet
- spelgränssnitt och virtuella världar
- skuldskapande streaks
- röda badges och "du har missat"-signaler
- dekorativa landskapsbilder och dubblerade navigationsval

## Visuell riktning

Gränssnittet ska kännas som en lugn fristad, inte som ett kontrollsystem eller en klinisk portal.

Designen bygger på:

- mörk marinblå bakgrund och mjuka blå kort
- mycket luft mellan elementen
- stora rundade kort
- diskreta linjeikoner
- lugn typografi och tydlig hierarki
- korta, vänliga texter
- låg visuell belastning
- tillgänglighet enligt WCAG 2.2 AA, som alltid går före exakt bildlikhet

## Visuella referenser

Före UI-arbete på inloggade ytor:

1. `docs/design/min-sida-koncept.png` – primär referens, med de bindande undantag som står i
   produktspecifikationen (avsnitt 5).
2. `docs/DESIGN_SYSTEM.md` – befintliga designtokens.

Bilderna i `docs/references/` visar den avvecklade spelvärlden och är historik, inte mål.
