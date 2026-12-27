# Förslag: tydligare roller för de tre nattångestsidorna (januari 2027)

Status: **förslag, inte genomfört.** Beslut tas efter uppföljningen av #299 den
27 januari 2027. Ingenting här får implementeras eller driftsättas utan nytt godkännande.

Skrivet 2026-12-27.

## Problemet

Tre sidor konkurrerar om samma sökningar om oro, panik och hjärtklappning på natten. Google
växlar mellan dem, ingen av dem når högre än cirka position 7, och besökaren hamnar inte
alltid på den sida som passar bäst.

| Sida | Visningar (90 d) | Position | Klickfrekvens |
| --- | --- | --- | --- |
| A. Guide: `/guider/angest/vaknar-med-angest` | 2 935 | 9,9 | 0,58 % |
| B. Artikel: `/blogg/amne/oro-och-stress/vaknar-med-panik-pa-natten` | 2 672 | 9,5 | 1,5 % |
| C. Artikel: `/blogg/amne/oro-och-stress/hjartklappning-pa-kvallen` | 2 711 | 11,8 | 0,33 % |

Underlag: Google Search Console via Rampify, 2026-09-26 till 2026-12-24. En stor del av
visningarna gäller sökningar som Search Console inte redovisar en och en, så tabellerna
nedan visar bara de namngivna sökningarna.

### Var sökningarna hamnar i dag

| Sökning | A (guide) | B (panik) | C (hjärtklappning) |
| --- | --- | --- | --- |
| vaknar med ångest och hjärtklappning | 122 visn., pos 7,2 | – | – |
| vakna med hjärtklappning | – | – | 154 visn., pos 9,9 |
| vaknar med hjärtklappning (på natten) | 43 visn., pos 10,1 | – | 64 + 18 visn., pos 16–23,5 |
| hjärtklappning på kvällen | – | – | 142 visn., pos 8,4 |
| vaknar med ångest | 68 visn., pos 9,9 | 6 visn., pos 45,2 | – |
| vakna med ångest | 45 visn., pos 8,9 | – | – |
| ångest på natten | 48 visn., pos 20,9 | 47 visn., pos 15,0 | – |
| vaknar med ångest på natten | 32 visn., pos 11,5 | 10 visn., pos 7,9 | – |
| vaknar i panik vid insomning | – | 69 visn., pos 6,3 | – |
| panikattack i sömnen | – | 7 visn., pos 36,9 | – |

Två tydliga krockar:

1. **Hjärtklappning vid uppvaknandet.** Guidens söktitel är i dag "Vaknar med ångest och
   hjärtklappning på natten". Den drar sökningar om hjärtklappning till en sida om ångest,
   medan artikeln om hjärtklappning (som också tar upp andra orsaker och när man ska söka
   vård) hamnar längre ner för samma sökningar.
2. **"Ångest på natten"** delas mellan guiden (pos 20,9) och panikartikeln (pos 15,0), och
   ingen av dem når första sidan.

Volymerna per sökning är små. Förslaget bygger därför på mönstret över flera sökningar,
inte på enskilda siffror.

## Föreslagen roll för varje sida

| Sida | Unik sökintention | För vem |
| --- | --- | --- |
| A. Guide | **Att vakna med ångest eller oro** på natten eller tidigt på morgonen. Bred ingång: varför det händer, vad du kan göra i stunden, när det blir ett mönster | Den som vaknar med en tung, ihållande oro eller tankar som drar i väg |
| B. Panik | **Plötslig panik som väcker dig eller kommer vid insomningen** (nattliga panikattacker) | Den som rycks ur sömnen av en intensiv våg av rädsla, ofta med starka kroppsliga reaktioner |
| C. Hjärtklappning | **Hjärtklappning på kvällen eller vid uppvaknandet**, med flera möjliga orsaker och tydliga råd om när man ska söka vård | Den som främst oroar sig för hjärtat och vill veta vad det kan bero på och om det är farligt |

Sida C ska inte presenteras som en ångestsida. Den tar upp stress och ångest som en av
flera möjliga orsaker, tillsammans med det artikeln redan nämner (kaffe, te, nikotin,
alkohol, feber, smärta och sömnbrist), och behåller sina råd om 112, 1177 och vårdcentral.

## Söktitlar och sökbeskrivningar

Bara titel och beskrivning i sökresultatet (fälten `seoTitle` och `seoDescription`).
Rubriker och ingresser ändras inte. Teckenantal inklusive " | MittPsyke".

### A. `/guider/angest/vaknar-med-angest`

| | Nu | Förslag |
| --- | --- | --- |
| Titel | Vaknar med ångest och hjärtklappning på natten \| MittPsyke (58) | Vaknar med ångest på natten – varför händer det? \| MittPsyke (60) |
| Beskrivning | Vaknar du med ångest eller hjärtklappning mitt i natten? Läs om möjliga förklaringar, vad som kan hjälpa i stunden och när du bör söka vård. (140) | Vaknar du med ångest mitt i natten eller tidigt på morgonen? Om möjliga förklaringar, vad du kan göra i stunden och när det är bra att söka stöd. (145) |

Motivering: "hjärtklappning" tas bort ur söktexterna så att sökningar om hjärtat kan gå
till sida C, som har den medicinska vägledningen. Guiden samlar i stället "vaknar med
ångest", "vakna med ångest", "ångest när jag vaknar" och "ångest på natten". Den nya titeln
är samma som sidans egen rubrik, så den som klickar känner igen sidan.

### B. `/blogg/amne/oro-och-stress/vaknar-med-panik-pa-natten`

| | Nu | Förslag |
| --- | --- | --- |
| Titel | Vaknar med panik på natten – varför händer det? \| MittPsyke (59) | Vaknar i panik på natten – om nattliga panikattacker \| MittPsyke (64) |
| Beskrivning | Vaknar du med panik eller stark ångest på natten? Läs om möjliga förklaringar, vad som kan hjälpa i stunden och när det är bra att söka vård. (141) | Om plötslig panik som väcker dig eller kommer precis när du ska somna: vad som kan ligga bakom, vad du kan göra i stunden och när du bör söka vård. (147) |

Motivering: sidans bästa sökning är "vaknar i panik vid insomning" (pos 6,3, de enda
klicken). Insomningen och ordet "panikattack" lyfts fram, och "stark ångest" tas bort så
att sidan inte konkurrerar med guiden. Artikeln tar redan upp panik vid insomning.

### C. `/blogg/amne/oro-och-stress/hjartklappning-pa-kvallen`

| | Nu | Förslag |
| --- | --- | --- |
| Titel | Hjärtklappning på kvällen – kan det bero på ångest? \| MittPsyke (63) | Hjärtklappning på kvällen eller när du vaknar \| MittPsyke (57) |
| Beskrivning | Hjärtklappning på kvällen kan hänga ihop med stress eller ångest, men kan också ha andra orsaker. Här finns lugn vägledning om när du ska söka vård. (148) | Hjärtklappning kan ha flera orsaker, till exempel stress, ångest, koffein eller sömnbrist. Om vad du kan lägga märke till och när du ska söka vård. (147) |

Motivering: sidan har de flesta sökningarna om hjärtklappning vid uppvaknandet ("vakna med
hjärtklappning" 154 visningar, "vaknar med hjärtklappning" 64, "vakna av hjärtklappning" 25,
"hjärtklappning när jag vaknar" 19) men nämner inte uppvaknandet i titeln. Den nya titeln
täcker både kvällen och uppvaknandet. Den nuvarande frågan "kan det bero på ångest?" kan
läsas som att ångest är det troliga svaret. Den nya beskrivningen nämner flera orsaker på
samma nivå, med exempel som redan står i artikeln.

## Korta interna hänvisningar

Exakta meningar att lägga in. Varje sida får högst två korta tillägg, placerade där
läsaren redan funderar på skillnaden. Ingen annan text ändras.

### I A (guiden)

Sist i avsnittet "Skillnaden mellan att vakna med ångest och nattlig panik":

> Om det snarare är en plötslig våg av panik som väcker dig kan [Vaknar med panik på
> natten](/blogg/amne/oro-och-stress/vaknar-med-panik-pa-natten) vara mer träffande.

Sist i avsnittet "Kroppsliga signaler kan kännas starkare när allt är tyst":

> Om det är hjärtklappningen som oroar dig mest finns mer om möjliga orsaker och när du ska
> söka vård i [Hjärtklappning på kvällen eller när du
> vaknar](/blogg/amne/oro-och-stress/hjartklappning-pa-kvallen).

### I B (panikartikeln)

Sist i stycket under "Varför kan man vakna med panik?":

> Vaknar du snarare med en oro som dröjer sig kvar än med en plötslig panik? Då kan
> [Vaknar med ångest på natten](/guider/angest/vaknar-med-angest) passa bättre.

Sist i avsnittet "När är det viktigt att söka vård?":

> Om hjärtklappning är det du främst märker kan du läsa mer i [Hjärtklappning på kvällen
> eller när du vaknar](/blogg/amne/oro-och-stress/hjartklappning-pa-kvallen).

### I C (hjärtklappningsartikeln)

Sist i avsnittet "Kan ångest orsaka hjärtklappning?":

> Om hjärtklappningen kommer tillsammans med en plötslig, stark rädsla som väcker dig kan
> [Vaknar med panik på natten](/blogg/amne/oro-och-stress/vaknar-med-panik-pa-natten) vara
> till hjälp. Om du ofta vaknar med en oro som dröjer kvar finns mer i [Vaknar med ångest
> på natten](/guider/angest/vaknar-med-angest).

Formuleringarna säger "kan" och "om", och ingen av dem påstår att hjärtklappning beror på
ångest. Avsnittet om när man ska söka vård i sida C är oförändrat och står kvar efter
hänvisningarna.

## Nytta för besökaren

- **Rätt sida från början.** Den som söker på hjärtklappning kommer till sidan med flera
  möjliga orsaker och tydliga råd om 112 och 1177, i stället för till en ångestsida som
  kan ge intrycket att svaret redan är givet.
- **Lättare att hitta vidare.** Den som läser om oro men egentligen har plötslig panik, eller
  tvärtom, ser en kort hänvisning till den andra sidan där frågan uppstår, mitt i natten
  när det är svårt att leta.
- **Ärligare förväntningar i sökresultatet.** Titlar och beskrivningar säger vad sidan
  faktiskt innehåller och lovar inte att besvären försvinner.
- **Mindre överlapp.** Tre tydliga ingångar i stället för tre nästan likadana.

## Risker och avgränsning

- Små volymer per sökning. Effekten kan ta flera veckor att synas och kan vara svår att
  skilja från säsongsvariation.
- Om guiden tappar sökningar om hjärtklappning kan dess visningar minska, även om
  helheten blir bättre. Bedöm de tre sidorna tillsammans.
- Ingen ändring av adresser, rubriker, design eller medicinskt innehåll. Hänvisningarna är
  de enda tilläggen i texten.

## Om förslaget godkänns

1. Genomför i en egen branch: söktexterna (som i #299) och de fem korta styckena med hänvisningar.
2. Befintliga tester och bygget ska passera. Visa före och efter innan merge.
3. Följ upp 28 dagar efter driftsättningen, med sidorna bedömda tillsammans och utan
   automatisk återställning, på samma sätt som för #299.
