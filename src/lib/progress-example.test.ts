import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import ProgressExamplePreview from '$lib/components/progress/ProgressExamplePreview.svelte';
import HomePage from '../routes/+page.svelte';
import { MIN_THEME_COUNT, MIN_THEME_WEEKS } from '$lib/server/progress-analysis';
import { findForbiddenProgressPhrase } from '$lib/progress-language';
import {
	EXAMPLE_PREVIEW_HEADING,
	LIGHTER_DAYS_EXAMPLE,
	HOME_EXAMPLE_HEADING,
	RECURRING_THEME_EXAMPLE,
	RECURRING_THEME_EXAMPLE_COUNT,
	RECURRING_THEME_EXAMPLE_OBSERVATION
} from '$lib/progress-example';

// Exemplet "Så här kan det se ut efter en månad" gör kärnlöftet - se vad som
// återkommer - synligt för den som inte har konto. Det måste vara omisskännligt
// påhittat, observerande och aldrig lova mer än den riktiga analysen gör.

const REAL_DATE = /20\d\d-\d\d-\d\d|\b\d{1,2} (januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december)\b/i;

function text(html: string) {
	return html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

const home = render(ProgressExamplePreview, { props: { context: 'home' } }).body;
const progress = render(ProgressExamplePreview, { props: {} }).body;

describe('exemplet är omisskännligt ett exempel', () => {
	it('märker hela startsidans exempel som fiktivt före temakorten', () => {
		const visible = text(home);
		const disclaimer = 'Det här är ett fiktivt exempel. Din personliga återblick bygger på det du själv väljer att spara.';
		expect(visible).toContain(HOME_EXAMPLE_HEADING);
		expect(visible).toContain('Fiktivt exempel');
		expect(visible).toContain(disclaimer);
		expect(visible.indexOf(disclaimer)).toBeLessThan(visible.indexOf('Sömn – ett återkommande tema'));
		expect(visible).not.toMatch(REAL_DATE);
	});

	it('märker exemplet på Återblick och varje citat som påhittat', () => {
		const visible = text(progress);
		expect(visible).toContain(EXAMPLE_PREVIEW_HEADING);
		expect(visible).toContain('Påhittat exempel.');
		expect(visible).toContain('inte dina och kommer inte från någon riktig person');
		expect(visible).toContain('Exempel · Det som återkommer');
		for (const quote of RECURRING_THEME_EXAMPLE.quotes) {
			expect(visible).toContain(` ${quote.day} Exempeltext: ${quote.text}`);
		}
		expect(visible).not.toMatch(REAL_DATE);
	});

	it('har inga suddiga eller låsta kort', () => {
		for (const body of [home, progress]) {
			expect(body).not.toMatch(/blur|account-preview-content|aria-disabled|locked/i);
		}
	});

	it('följer sidans rubrikhierarki', () => {
		expect(home).toMatch(/<h2[^>]*id="example-preview-heading-home"/);
		expect(home.match(/<h3[ >]/g)).toHaveLength(2);
		expect(progress).toMatch(/<h2[^>]*id="example-preview-heading-progress"/);
	});
});

describe('startsidans månadsexempel', () => {
	const visible = text(home);

	it('visar två fiktiva dagbokscitat som blockcitat under sömntemat', () => {
		expect(visible).toContain('Sömn återkom i 6 av 14 dagboksinlägg under månaden. Ämnet nämndes oftare under månadens andra hälft.');
		expect(home.match(/<blockquote[ >]/g)).toHaveLength(2);
		expect(visible).toContain('Dag 6 Somnade sent igen, tankarna fortsatte gå.');
		expect(visible).toContain('Dag 23 Sov längre i natt och vaknade innan väckarklockan.');
	});

	it('jämför promenader under lättare och övriga dagar och förklarar begränsningen', () => {
		expect(visible).toContain('Promenader – ett mönster under lättare dagar');
		expect(visible).toContain('Promenader nämndes i 4 av 6 inlägg där humöret skattades högre, jämfört med 1 av 8 övriga inlägg.');
		expect(visible).toContain('Det behöver inte betyda att promenaderna påverkade måendet, men det kan vara ett mönster värt att reflektera över.');
		const extra = home.match(/<details[^>]*>([\s\S]*?)<\/details>/)?.[1] ?? '';
		expect(text(extra)).toContain('Läs citat och se ett exempel till');
		expect(text(extra)).toContain('Promenader nämndes');
		expect(text(home.split('<details')[0])).toContain('Sömn återkom i 6 av 14');
	});
});

describe('exemplet visar något konkret och sant mot produkten', () => {
	it('anger tema, hur ofta och under vilken period', () => {
		expect(RECURRING_THEME_EXAMPLE_COUNT).toBe('Återkom i 6 av 14 texter under 30 dagar, spritt över 4 veckor.');
		expect(RECURRING_THEME_EXAMPLE_OBSERVATION).toBe('Nämndes 2 gånger under första halvan av månaden och 4 gånger under andra halvan.');
	});

	it('går ihop och klarar samma trösklar som den riktiga analysen', () => {
		const example = RECURRING_THEME_EXAMPLE;
		expect(example.firstHalf + example.secondHalf).toBe(example.count);
		expect(example.count).toBeLessThanOrEqual(example.total);
		expect(example.count).toBeGreaterThanOrEqual(MIN_THEME_COUNT);
		expect(example.weekCount).toBeGreaterThanOrEqual(MIN_THEME_WEEKS);
	});

	it('beskriver bara vad som återkom, fanns med eller nämndes', () => {
		expect(RECURRING_THEME_EXAMPLE_COUNT).toMatch(/^Återkom /);
		expect(RECURRING_THEME_EXAMPLE_OBSERVATION).toMatch(/^Nämndes /);
		expect(LIGHTER_DAYS_EXAMPLE.note).toContain('fanns med');
	});

	it('innehåller inga identitets-, diagnos- eller orsaksformuleringar', () => {
		for (const body of [home, progress]) {
			const visible = text(body);
			expect(findForbiddenProgressPhrase(visible), visible).toBeNull();
			expect(visible).not.toMatch(/du är|hjälper dig|må bättre|beror på/i);
		}
	});

	it('kör ingen AI och hämtar inga data', () => {
		const source = readFileSync('src/lib/components/progress/ProgressExamplePreview.svelte', 'utf8');
		expect(source).not.toMatch(/fetch\(|supabase|generateAIText|\/api\//);
	});
});

describe('placeringen på startsidan', () => {
	// Startsidan 2.0 visar Återblick i en egen sektion (HomeRetrospectDemo) med
	// samma påhittade exempel och samma formuleringar som Återblick själv.
	it('visar sömnexemplet och lättare dagar med samma texter som Återblick', () => {
		const body = render(HomePage, { props: { data: { authenticatedUser: null } as never } }).body;
		const start = body.indexOf('aria-labelledby="retro-title"');
		const section = text(body.slice(start, body.indexOf('</section>', start)));

		expect(section).toContain('Fiktivt exempel');
		expect(section).toContain(RECURRING_THEME_EXAMPLE_COUNT);
		expect(section).toContain(RECURRING_THEME_EXAMPLE_OBSERVATION);
		expect(section).toContain(LIGHTER_DAYS_EXAMPLE.note);
		expect(section).toContain('minst 3 anteckningar under minst 2 olika veckor');
		expect(findForbiddenProgressPhrase(section), section).toBeNull();
		expect(section).not.toMatch(/du är|hjälper dig|må bättre|beror på/i);
		expect(body).toMatch(/<a[^>]*href="\/framsteg"[^>]*>Läs mer om Återblick/);
	});

	it('visar inga staplar, poäng eller nyckeltal som Återblick inte har', () => {
		const source = readFileSync('src/lib/components/home/HomeRetrospectDemo.svelte', 'utf8');
		expect(source).not.toMatch(/<progress|role="progressbar"|style:width|width:\s*\{|Sparade anteckningar|Period/);
		expect(source).not.toMatch(/fetch\(|supabase|generateAIText|\/api\//);
	});
});
