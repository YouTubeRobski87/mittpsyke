# DESIGN SYSTEM

MittPsyke ska kännas varmt, tryggt, enkelt och premium — aldrig kliniskt, stressigt eller speligt.

Always inspect:

1. `docs/design/min-sida-koncept.png` – primary reference for signed-in surfaces, with the binding
   exceptions in `docs/MITTPSYKE-2027-PRODUKTSPECIFIKATION.md`, section 5.
2. `docs/references/00-design-system.png` for general visual language. The other images in
   `docs/references/` show the retired game world (Mitt Hem/Kvällstugan) and are history only.

## Core feeling

The interface should feel like a calm sanctuary, a soft home base, a place to return to, nature-inspired, warm and emotionally safe.

It should not feel like a clinical dashboard, productivity tool, game interface, noisy analytics product or generic SaaS admin panel.

## Layout principles

Use generous whitespace, large rounded cards, calm visual hierarchy, soft shadows, clear spacing, low visual density and few competing focal points.

Avoid crowded sections, harsh contrast, dense tables, many small controls and bright warning colors unless truly necessary.

## Färgidentitet (fastställd 2026-12-26)

MittPsyke har **en** fast visuell identitet: en mörk, marinblå palett enligt den godkända
konceptbilden `docs/design/min-sida-koncept.png`. Den beslutades av Robban 2026-12-26 (#291).
Alternativa färgteman finns inte längre och ska inte återinföras.

Gemensamma designtokens i `src/app.css` (`:root`). Använd dem i stället för hårdkodade färger:

| Token | Värde | Användning |
| --- | --- | --- |
| `--background` | `hsl(222 26% 9%)` | Sidbakgrund |
| `--surface`, `--surface-muted`, `--surface-soft` | mörka marinblå ytor | Kort och paneler |
| `--foreground` | `hsl(0 0% 95%)` | Brödtext |
| `--muted-foreground` | `hsl(240 5% 65%)` | Dämpad text |
| `--primary` (`--primary-rgb`) | `#436e8f` | Marinblå accent: knappar, markeringar, ytor och kanter |
| `--primary-soft`, `--primary-border-soft` | `--primary` med låg opacitet | Mjuka accentytor och kanter |
| `--theme-accent`, `--theme-bg` | `--primary` respektive `--primary` med 8 % opacitet | Äldre komponenter; samma marinblå accent |
| `--primary-dark` | `#7dd3fc` | **Blå text och textlänkar på mörk yta** |
| `--focus-ring` | `--primary` 35 % | Fokusmarkering |

Regler:

- Marinblå `--primary` som textfärg på mörk yta ger ca 2,9:1 och klarar inte WCAG AA. Blå text
  och textlänkar använder `--primary-dark` (ca 9,6:1 mot panelerna).
- Akut hjälp behåller sin varma accent (`#fed7aa` text, `rgba(253, 186, 116, …)` kant och yta)
  så att den skiljer sig från resten av gränssnittet. Den ska inte bli marinblå.
- Fel och varningar använder `--error-surface`/`--error-foreground`, inte accentfärgen.
- Användarens tidigare sparade färgval (`profile_theme` i kontots metadata) bevaras som historisk
  uppgift och följer med dataexporten, men läses inte av gränssnittet. Den gamla nyckeln
  `mittpsyke:theme` i webbläsaren tas bort vid sidladdning.
- Undvik neonfärger, skarpt rött och många mättade accenter.

## Cards

Cards should be rounded, soft, lightly bordered, subtly shadowed, spacious and calm.

Cards should feel like resting places, not widgets demanding attention.

## Buttons

Buttons should be clear, soft, friendly and low-pressure.

Primary buttons should use calm green tones.

Secondary buttons should feel quiet and supportive.

## Typography

Use calm, readable typography.

Headings should feel confident but not loud.

Body copy should be short and human.

Prefer copy like:

- “Vad fint att du är här.”
- “En liten stund i taget.”
- “Den finns kvar här när du återvänder.”

Avoid:

- “Complete your task”
- “You missed this”
- “Level up”
- “Boost your productivity”

## Dashboard rules

> **Decision 2026-12-25:** Mitt Hem and Kvällstugan are retired. `/dashboard` is **Min sida**, the
> signed-in start page, with four equal navigation cards: Min dagbok, Samtalsstöd med AI, Återblick,
> Hitta stöd. `/dashboard/kvallsstugan` redirects to `/dashboard`. Full specification:
> `docs/MITTPSYKE-2027-PRODUKTSPECIFIKATION.md`, sections 4–6.

Min sida has no hero scene, no landscape imagery, no Balder and no duplicated navigation.

## Sidebar

The sidebar should be quiet, clear, low contrast, easy to scan and consistent across dashboard-related areas.

Active state should be visible but calm.

## Mobile

Mobile should feel like the same place, not a stripped-down fallback.

Rules:

- no horizontal scroll
- cards stack cleanly
- text stays readable
- no overcrowding
- navigation remains usable

## AI-agent implementation rules

When editing UI:

- preserve existing functionality
- improve existing components before creating new ones
- avoid large rewrites unless explicitly requested
- keep diffs focused
- do not change backend, auth, database or routing unless explicitly asked
- run `npm run check`
- run `npm run build`
