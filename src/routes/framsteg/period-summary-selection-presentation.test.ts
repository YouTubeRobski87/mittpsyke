// Urvalet och godkännandet i "Det du har skrivit".
//
// Kortet renderas på riktigt (svelte/server) i sitt utgångsläge, med syntetiska
// uppgifter. Steg som kräver att man klickar sig fram går inte att nå i en
// serverrendering, så de provas i riktig Chromium i
// tests/runtime/period-summary-selection.browser.test.ts. Här låses i stället
// strukturen: att godkännandet ligger i ett eget steg, att den kompakta raden
// bara innehåller antal och åtgärd, och att inga tekniska tillstånd visas.

import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

// Kortet och dess underkomponenter skapar en Supabase-klient när modulen läses
// in. Testet rör ingen riktig tjänst, så klienten ersätts med en tom stubbe.
vi.mock('$lib/supabase', () => ({
	supabase: {
		auth: {
			getSession: async () => ({ data: { session: null } }),
			onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
		}
	}
}));

const { default: PeriodSummaryCard } = await import('$lib/components/progress/PeriodSummaryCard.svelte');

const card = readFileSync(
	new URL('../../lib/components/progress/PeriodSummaryCard.svelte', import.meta.url),
	'utf8'
);

/** Delen av källan som hör till ett visst steg. */
function branch(from: string, to: string): string {
	const start = card.indexOf(from);
	const end = card.indexOf(to, start + 1);
	expect(start, `hittar ${from}`).toBeGreaterThan(-1);
	expect(end, `hittar ${to}`).toBeGreaterThan(start);
	return card.slice(start, end);
}

const selectStep = branch("{:else if step === 'select' && preview}", "{:else if (step === 'confirm'");
const confirmStep = branch(
	"{:else if (step === 'confirm' || step === 'generate') && preview}",
	'\t{:else}\n\t\t{#if insufficient}'
);
const stickyRow = branch('<div class="period-summary-sticky"', '\t\t</div>\n');
const styles = card.slice(card.indexOf('<style>'));

describe('utgångsläget', () => {
	it('visar knappen och säger att det gäller hela dagboken', () => {
		const { body } = render(PeriodSummaryCard, { props: { accountId: 'konto-1' } });
		expect(body).toContain('Sammanfatta mina anteckningar');
		expect(body).toContain('Gäller allt du har skrivit, oavsett vald period.');
		expect(body).toContain('Periodvalet ovan gäller inte här.');
	});

	it('visar inga tekniska tillstånd, ingen testpanel och ingen ögonblicksbild', () => {
		const { body } = render(PeriodSummaryCard, { props: { accountId: 'konto-1' } });
		for (const leak of ['snapshotId', 'Testläge', 'confirmed=', 'omit=', 'step=', 'gruppering:']) {
			expect(body).not.toContain(leak);
		}
	});
});

describe('urval och godkännande är två steg', () => {
	it('har ett eget urvalssteg och ett eget godkännandesteg', () => {
		expect(card).toContain("type Step = 'idle' | 'preview' | 'select' | 'confirm' | 'generate' | 'result';");
		expect(selectStep).toContain('<h3 id="period-summary-select-heading">Välj vad texten får bygga på</h3>');
		expect(confirmStep).toContain('Det här skickas till OpenAI');
		// Förhandsvisningen landar i urvalet, aldrig direkt i godkännandet.
		expect(card).toContain("step = 'select';");
	});

	it('har den kompakta raden med bara antal och Granska urval', () => {
		expect(stickyRow).toContain('{includedEntries.length} av {preview.entries.length} valda');
		expect(stickyRow).toContain('Granska urval');
		expect(stickyRow).toContain('disabled={tooFewSelected || selectionLocked}');
		// Godkännandet ska läsas, inte kryssas i förbifarten.
		expect(stickyRow).not.toContain('<input');
		expect(stickyRow).not.toContain('Jag har granskat urvalet');
		expect(stickyRow).not.toContain('OpenAI');
	});

	it('lägger raden i kortet, inte i sektionen, så den kan nålas fast vid stor text', () => {
		// En sticky-position kan aldrig lyfta elementet ovanför sin behållare.
		// Låg raden kvar i sektionen började den under vikten vid 200 % text.
		const section = card.indexOf('<section class="period-summary-select"');
		const sectionEnd = card.indexOf('</section>', section);
		const row = card.indexOf('<div class="period-summary-sticky"');
		expect(row).toBeGreaterThan(sectionEnd);
	});

	it('visar knappen Visa hela vid varje anteckning, utan teckengräns', () => {
		// Teckenantal säger ingenting om när texten klipps: rutan klipper vid två
		// rader, och en kort anteckning med egna radbrytningar klipps ändå.
		expect(card).not.toContain('entry.text.length > 120');
		expect(card).toContain("aria-controls={`period-summary-entry-text-${entry.entryId}`}");
		expect(card).toContain("{expanded ? 'Visa mindre' : 'Visa hela'}");
	});

	it('håller radens mellanrum nere, så den ryms på en rad vid 320 px', () => {
		// Med 1rem i sidled behöver antalet och knappen 275 px mot radens 271 på
		// en 320 px bred skärm. Raden bryts då till två rader och blir 103 px,
		// över taket på 96. Mellanrummet är därför 0,5rem.
		const rad = styles.slice(styles.indexOf('.period-summary-sticky {'));
		expect(rad.slice(0, rad.indexOf('}'))).toContain('gap: 0.5rem;');
	});

	it('tillåter radbrytning inuti ord i kortet, så inget går utanför skärmen', () => {
		// Vid 320 px och 200 % text är kortets minsta innehållsbredd bredare än
		// skärmen. Utan den här regeln rullar sidan i sidled.
		const kortet = styles.slice(styles.indexOf('.period-summary {'));
		expect(kortet.slice(0, kortet.indexOf('}'))).toContain('overflow-wrap: anywhere');
	});

	it('låter raden falla tillbaka till flödet när den inte får plats', () => {
		// Vid 200 % text är raden drygt 200 px. På en kort skärm skulle en
		// fastnålad rad ta över 30 % av vyn, så då ligger den i flödet.
		expect(stickyRow).toContain('class:period-summary-sticky-flow={stickyTooTall}');
		expect(card).toContain('stickyHeight > viewportHeight * 0.3');
		expect(styles).toContain('.period-summary-sticky-flow {');
		// Den gamla brytpunkten för låga skärmar finns kvar.
		expect(styles).toContain('@media (max-height: 520px)');
	});

	it('gör rullmarginalen större än raden, så fokus aldrig hamnar under den', () => {
		expect(styles).toContain('--period-summary-focus-gap: 7rem;');
		const rule = styles.slice(styles.indexOf('scroll-margin-block-end') - 400);
		expect(rule).toContain('scroll-margin-block-end: var(--period-summary-focus-gap);');
	});

	it('visar AI-behandling och samtycke i godkännandesteget, med väg tillbaka', () => {
		expect(confirmStep).toContain('id="period-summary-processing"');
		expect(confirmStep).toContain('OpenAI har sitt säte i USA.');
		expect(confirmStep).toContain('AI-texten sparas inte automatiskt.');
		expect(confirmStep).toContain('Sammanställningen gäller hela dagboken.');
		expect(confirmStep).toContain('Jag har granskat urvalet och godkänner att OpenAI behandlar just de');
		expect(confirmStep).toContain('Tillbaka till urvalet');
		expect(confirmStep).toContain('onclick={backToSelect}');
		// Listan över det som skickas är hopfälld och går inte att ändra i.
		expect(confirmStep).toContain('hidden={!confirmListOpen}');
		expect(confirmStep).toContain("{@render entryList(includedEntries, 'period-summary-review-heading')}");
	});

	it('går tillbaka till urvalet med Escape och flyttar fokus rätt', () => {
		expect(card).toContain("if (event.key === 'Escape' && step === 'confirm') backToSelect();");
		expect(card).toContain('<svelte:window onkeydown={handleKeydown} />');
		expect(card).toContain('queueMicrotask(() => reviewButton?.focus());');
		expect(card).toContain('queueMicrotask(() => confirmHeading?.focus());');
	});
});

describe('månadsgrupper', () => {
	it('är hopfällbara, med antal och mellanläge', () => {
		expect(card).toContain('const useMonthGroups = $derived(monthGroups.length >= 3);');
		expect(card).toContain('indeterminate={picked > 0 && picked < group.entries.length}');
		expect(card).toContain('aria-expanded={open}');
		expect(card).toContain('aria-controls={`period-summary-month-${group.key}`}');
		expect(card).toContain('{picked} av {group.entries.length}');
	});

	it('döljer en hopfälld lista trots att listan är en grid', () => {
		// display: grid vinner annars över hidden-attributet.
		expect(styles).toMatch(/\.period-summary-entries\[hidden\]\s*\{\s*display:\s*none;/);
	});
});

describe('godkännandet nollställs av varje ändring i urvalet', () => {
	for (const fn of ['function toggleEntry', 'function toggleMonth', 'function toggleAll']) {
		it(`${fn} nollställer godkännandet`, () => {
			const body = card.slice(card.indexOf(fn), card.indexOf('\n\t}', card.indexOf(fn)));
			expect(body).toContain('confirmed = false;');
		});
	}

	it('skickar aldrig vidare ett urval under minimigränsen', () => {
		expect(card).toContain('if (!preview || tooFewSelected) return;');
		expect(card).toContain('disabled={!confirmed || selectionLocked || tooFewSelected}');
	});
});

describe('inga tekniska tillstånd i gränssnittet', () => {
	it('visar varken snapshotId eller interna steg i någon vy', () => {
		const markup = card.slice(card.indexOf('<svelte:window'), card.indexOf('<style>'));
		expect(markup).not.toContain('snapshotId');
		expect(markup).not.toContain('{step}');
		expect(markup).not.toContain('{omitted}');
		expect(markup).not.toContain('Testläge');
	});
});

describe('den kompakta raden kan aldrig täcka något', () => {
	it('använder sticky, aldrig fixed, och blir statisk på låga skärmar', () => {
		expect(styles).toContain('position: sticky;');
		expect(styles).not.toContain('position: fixed');
		expect(styles).toMatch(/@media \(max-height: 520px\)[\s\S]*?position: static;/);
		expect(styles).toContain('env(safe-area-inset-bottom, 0px)');
	});

	it('ger varje tryckyta minst 44 px', () => {
		for (const selector of [
			'.period-summary-entry-toggle',
			'.period-summary-link',
			'.period-summary-month-pick',
			'.period-summary-month-toggle'
		]) {
			const rule = styles.slice(styles.indexOf(`${selector} {`));
			expect(rule.slice(0, rule.indexOf('}')), selector).toContain('min-height: 44px');
		}
		expect(styles).toMatch(/\tbutton \{\s*min-height: 44px;/);
	});

	it('ger samtyckesetiketten en egen tryckyta, eftersom texten ryms på en rad brett', () => {
		const rule = styles.slice(styles.indexOf('.period-summary-confirmation {'));
		expect(rule.slice(0, rule.indexOf('}'))).toContain('min-height: 44px');
	});

	it('låter konturer som bär struktur få egen färg i stället för --border', () => {
		// --border ger 1,48:1 mot --surface. Månadskortet och den kompakta raden
		// har samma bakgrund som ytan bakom, så konturen är enda skillnaden.
		expect(styles).toContain('--period-summary-structural-border:');
		for (const selector of ['.period-summary-month {', '.period-summary-sticky {']) {
			const rule = styles.slice(styles.indexOf(selector));
			const body = rule.slice(0, rule.indexOf('}'));
			expect(body, selector).toContain('var(--period-summary-structural-border)');
			expect(body, selector).not.toContain('hsl(var(--border))');
		}
	});

	it('lägger rullmarginalen på det som faktiskt fokuseras, inte bara på behållarna', () => {
		const rule = styles.slice(styles.indexOf('scroll-margin-block-end') - 400);
		expect(rule).toContain('.period-summary-select :is(input, button, label)');
	});

	it('hämtar datumen i godkännandet ur det markerade urvalet, inte ur förhandsvisningen', () => {
		expect(card).toContain('const includedFirstDate = $derived(includedEntries[0]?.date ?? null);');
		expect(card).toContain('const includedLastDate = $derived(includedEntries.at(-1)?.date ?? null);');
		const confirm = branch("{:else if (step === 'confirm'", '\t{:else}\n\t\t{#if insufficient}');
		expect(confirm).toContain('formatLong(includedFirstDate)');
		expect(confirm).toContain('formatLong(includedLastDate)');
		// Förhandsvisningens ytterdatum hör hemma i urvalssteget, inte här.
		expect(confirm).not.toContain('preview.firstDate');
		expect(confirm).not.toContain('preview.lastDate');
	});

	it('behåller vägarna ut även när AI-samtyckesgrinden visas', () => {
		const confirm = branch("{:else if (step === 'confirm'", '\t{:else}\n\t\t{#if insufficient}');
		const gate = confirm.slice(confirm.indexOf('{#if needsAiConsent}'), confirm.indexOf('{:else}'));
		// Grinden innehåller varken godkännandet eller genereringen.
		expect(gate).not.toContain('period-summary-confirmation');
		expect(gate).not.toContain('Skriv texten');
		// Knapparna ligger utanför grinden, och bara Skriv texten är villkorad.
		const actions = confirm.slice(confirm.indexOf('<div class="period-summary-actions">'));
		expect(confirm.indexOf('<div class="period-summary-actions">')).toBeGreaterThan(confirm.indexOf('{/if}'));
		expect(actions).toContain('Tillbaka till urvalet');
		expect(actions).toContain('Avbryt');
		expect(actions).toContain('{#if !needsAiConsent}');
	});

	it('nollställer godkännandet och flyttar fokus när AI-samtycket saknas', () => {
		const gate = card.slice(card.indexOf("payload.reason === 'ai-consent'"));
		const block = gate.slice(0, gate.indexOf('return;'));
		expect(block).toContain('needsAiConsent = true;');
		expect(block).toContain('confirmed = false;');
		expect(block).toContain('confirmHeading?.focus()');
	});

	it('har inga konstlade tabindex', () => {
		const values = [...card.matchAll(/tabindex="(-?\d+)"/g)].map(([, value]) => value);
		expect(values.length).toBeGreaterThan(0);
		expect(values.every((value) => value === '-1')).toBe(true);
	});
});
