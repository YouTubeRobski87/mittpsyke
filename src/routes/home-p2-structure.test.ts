import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';
import { dataflowCopy } from '$lib/dataflow-copy';

// Startsidan 2.0 (2026-12-28): hero -> så ser MittPsyke ut (dagbok och chatt)
// -> Återblick -> tre steg -> utan och med konto -> guider -> trygghet ->
// avslutande CTA -> rekommendationer. Säkerhets- och integritetskraven från
// P1/P2-strukturen gäller oförändrat.
// Testerna läser den renderade sidan, så ordningen och rubrikerna är det
// besökaren faktiskt får.
// Sveltes scope-klasser (svelte-xxxx) tas bort så att testerna läser
// markupen och inte en hash som byts vid varje stiländring.
const body = render(Page, {
	props: { data: { isSignedInHome: false } as never }
})
	.body.replace(/\s?svelte-[a-z0-9]+/g, '')
	.replace(/ class=""/g, '');
const source = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');

const headings = [...body.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map(([, level, text]) => ({
	level: Number(level),
	text: text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}));
const h2s = headings.filter((heading) => heading.level === 2).map((heading) => heading.text);
const sectionOf = (id: string) => {
	const start = body.indexOf(`aria-labelledby="${id}"`);
	return body.slice(start, body.indexOf('</section>', start));
};

describe('Startsidans struktur (startsidan 2.0)', () => {
	it('har sektionerna i den nya ordningen', () => {
		expect(h2s).toEqual([
			'Ett eget utrymme för dina tankar',
			'Upptäck vad som återkommer.',
			'Så enkelt kan du börja',
			'Du väljer hur du vill använda MittPsyke',
			'När du behöver förstå mer',
			'Trygghet och transparens',
			'Börja med en mening',
			'Fler platser att upptäcka'
		]);
	});

	it('beskriver utan och med konto som likvärdiga val', () => {
		const account = sectionOf('account-title');
		expect(body.indexOf('aria-labelledby="how-title"')).toBeLessThan(
			body.indexOf('aria-labelledby="account-title"')
		);
		expect(body.indexOf('aria-labelledby="account-title"')).toBeLessThan(
			body.indexOf('aria-labelledby="reading-title"')
		);
		const columns = [...account.matchAll(/<div class="compare-card"><h3>([^<]+)<\/h3>\s*<ul role="list">([\s\S]*?)<\/ul>/g)];
		expect(columns.map(([, title]) => title)).toEqual(['Utan konto', 'Med konto']);
		// Samma typ av lista i båda kolumnerna, ingen markerad som rekommenderad.
		for (const [, , list] of columns) expect(list.match(/<li>/g)).toHaveLength(4);
		expect(account).not.toMatch(/rekommender|missa inte|✓|✗/i);
		expect(account).toContain('Chatta med AI efter separat samtycke. Samtalet sparas inte som historik hos MittPsyke.');
		expect(account).toContain('Se återkommande teman i Återblick när underlaget räcker och du har gett samtycke.');
		expect(account).toMatch(/class="text-link" href="\/register"[^>]*>Skapa konto/);
		// Beslut 2026-12-27: Balder-raden är borttagen från startsidan.
		expect(body).not.toContain('Balder');
		expect(account).not.toMatch(/<img|<figure/);
	});

	// Punkt 2 och 3 i helhetsanalysen 2026-10-31.
	it('visar ingen stugbild och har inga emojis eller spelord', () => {
		expect(body).not.toMatch(/<img[^>]*progress-cabin-lakeside/);
		expect(body).not.toMatch(/\p{Extended_Pictographic}/u);
		for (const phrase of ['Det du ser idag är bara början', 'Utforska din värld', 'Din värld stannar inte här']) {
			expect(body).not.toContain(phrase);
		}
	});

	it('har en hel rubrikhierarki utan tomma eller dubblerade rubriker', () => {
		expect(headings.filter((heading) => heading.level === 1)).toHaveLength(1);
		expect(headings.every((heading) => heading.text.length > 0)).toBe(true);
		expect(new Set(h2s).size).toBe(h2s.length);
		// Första rubriken efter h1 är en h2, aldrig ett hopp till h3.
		expect(headings[1].level).toBe(2);
	});

	it('lägger tre steg i en ordnad lista före kontosektionen', () => {
		const how = sectionOf('how-title');
		expect(how).toMatch(/<ol class="step-cards" role="list">/);
		const steps = [...how.matchAll(/<h3>([^<]+)<\/h3>\s*<p>([^<]+)<\/p>/g)].map(([, title, text]) => [title, text]);
		expect(steps).toEqual([
			['Skriv', 'Börja med några ord i dagboken.'],
			['Spara', 'Med konto väljer du vilka inlägg du vill behålla.'],
			['Se tillbaka', 'I Återblick ser du teman som återkommer över tid.']
		]);
	});

	// "Resten försvinner när du stänger fliken" stämmer inte för en utloggad
	// besökare: GuestQuickEntry autosparar till localStorage.
	it('lovar inte att osparad text försvinner när fliken stängs', () => {
		expect(body).not.toContain('försvinner när du stänger fliken');
	});

	it('har exakt en trygghetssektion med avsändare, gränser, akutvägar och integritetslänk', () => {
		const trust = sectionOf('trust-title');
		expect(trust).toContain(
			'MittPsyke är ett stöd för reflektion — inte vård, behandling, diagnos eller akuthjälp.'
		);
		expect(trust).toContain('Robert Claesson, som också driver Stödlinjer.se.');
		expect(trust).toContain('<a href="tel:112">112</a>');
		expect(trust).toContain('Tankar på självmord: Mind Självmordslinjen');
		expect(trust).toMatch(/<a href="tel:90101">90101<\/a>, dygnet runt/);
		expect(trust).toContain('href="https://www.1177.se"');
		expect(trust).toMatch(/href="https:\/\/stodlinjer\.se" target="_blank" rel="noopener noreferrer"/);
		expect(trust).toMatch(/href="\/integritet"[^>]*>\s*Så hanteras det du skriver/);

		// Akutnumret står en gång på startsidan; sidfoten upprepar det på varje sida.
		expect(body.match(/href="tel:112"/g)).toHaveLength(1);
		expect(body).not.toContain('Inte vård. Inte behandling. Inte akuthjälp.');
		expect(body).not.toContain('Behöver du akut stöd?');
	});

	it('avslutar med en CTA före rekommendationerna', () => {
		const closing = sectionOf('closing-title');
		const closingStart = body.lastIndexOf('<section', body.indexOf('aria-labelledby="closing-title"'));
		const recommendationsStart = body.lastIndexOf(
			'<section',
			body.indexOf('aria-labelledby="recommendations-title"')
		);
		expect(body.lastIndexOf('<section')).toBe(recommendationsStart);
		expect(body.lastIndexOf('<section', recommendationsStart - 1)).toBe(closingStart);
		expect(closing).toContain('Du behöver inte veta vad du vill säga innan du börjar.');
		expect(closing).toMatch(/href="\/dagbok\?action=new"[^>]*>Börja skriva<\/a>/);
	});

	it('har inte kvar de sektioner som slogs ihop eller ersattes', () => {
		for (const removed of [
			'Skillnaden mot ett anteckningsblock',
			'Efter ett tag syns mönstren',
			'>Bakom<',
			'id="difference-title"',
			'id="over-time-title"',
			'id="behind-title"',
			'id="chat-title"',
			'id="journey-promise-title"',
			'id="living-world-title"',
			'id="map-title"',
			'En lugn plats att komma tillbaka till'
		]) {
			expect(body).not.toContain(removed);
		}
	});

	it('har AI-informationen synlig intill chattknappen i heron', () => {
		const hero = sectionOf('hero-title');
		expect(hero).not.toContain('class="eyebrow"');
		// Beslut 2026-12-27: båda valen i heron har samma knappstil.
		expect(hero.match(/class="hero-button"/g)).toHaveLength(2);
		expect(hero).toContain('<a class="hero-button" href="/chat" aria-describedby="hero-chat-info">');
		// Informationen om databehandling står synlig i heron, inte i en hopfälld
		// del och inte bara i chattexemplet som döljs bakom växeln på mobil.
		expect(hero).toContain('Så behandlas dina meddelanden');
		expect(hero).not.toMatch(/<details[^>]*>[\s\S]*?hero-chat-info/);
		const info = hero.match(/<span id="hero-chat-info">([\s\S]*?)<\/span>/)?.[1] ?? '';
		expect(info).toContain('Du chattar med en AI, inte en människa.');
		expect(info).toContain(dataflowCopy.guestChat.aiTransfer);
		expect(info).toContain('MittPsyke sparar ingen gästchatthistorik.');
		// "Läs mer" står utanför beskrivningen så att den inte läses upp som en del av knappen.
		expect(info).not.toContain('Läs mer');
		expect(hero).toContain('href="/integritet">Läs mer</a>');
		expect(hero).toContain('Skriv utan konto. När lokal lagring är tillgänglig sparas ditt utkast i den här webbläsaren.');
		expect(hero).not.toContain('gästchatten sparas inte.');
		// Beslut 2026-12-26: ingen stugbild, varken som scen eller kort.
		expect(body).not.toContain('cabin-proof');
	});

	it('märker alla exempel som fiktiva', () => {
		expect(body).toContain('Fiktivt samtal');
		expect(body.match(/Fiktivt exempel/g)?.length).toBeGreaterThanOrEqual(3);
	});

	it('länkar guidekorten till befintliga samlingssidor', () => {
		const reading = sectionOf('reading-title');
		const hrefs = [...reading.matchAll(/class="guide-card[^"]*" href="([^"]+)"/g)].map(([, href]) => href);
		expect(hrefs).toEqual(['/oro', '/sovproblem', '/ensamhet']);
		expect(reading).toMatch(/href="\/guider"[^>]*>\s*Utforska alla guider/);
	});

	it('ändrar ingen analytics-spårning i den avslutande CTA:n', () => {
		expect(source).toContain('dataflowCopy.anonymousDiary.short');
		const closingSource = source.slice(source.indexOf('aria-labelledby="closing-title"'));
		expect(closingSource.slice(0, closingSource.indexOf('</section>'))).not.toContain('trackHomeCta');
	});
});
