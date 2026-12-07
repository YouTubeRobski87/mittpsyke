import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';
import { dataflowCopy } from '$lib/dataflow-copy';

// P2 för den publika startsidan: färre sektioner, tydligare ordning.
// Hero -> kärnloop och mönsterexempel -> vad kontot ger -> Kvällstugan -> guider ->
// trygghet -> avslutande CTA. Kontosektionen ersätter sedan 2026-10-31 de tre
// sektionerna "Över tid", "Din värld stannar inte här" och "Så ser platsen ut".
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

describe('Startsidans P2-struktur', () => {
	it('har sektionerna i den nya ordningen', () => {
		expect(h2s).toEqual([
			'Så här kan din återblick se ut efter en månad',
			'Fyra steg, och sedan börjar det om',
			'En lugn plats att komma tillbaka till',
			'Kvällsincheckning',
			'Guider när du behöver ord',
			'Vad det här är och inte är',
			'Börja med en mening',
			'Fler platser att upptäcka'
		]);
	});

	it('samlar vad kontot ger i en lugn sektion efter kärnloopen', () => {
		const account = sectionOf('account-title');
		expect(body.indexOf('aria-labelledby="how-title"')).toBeLessThan(
			body.indexOf('aria-labelledby="account-title"')
		);
		expect(body.indexOf('aria-labelledby="account-title"')).toBeLessThan(
			body.indexOf('aria-labelledby="evening-title"')
		);
		expect(account).toContain('Med konto');
		const places = [...account.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, text]) =>
			text.replace(/\s+/g, ' ').trim()
		);
		expect(places).toEqual([
			'Mitt Hem samlar det du har sparat.',
			'I Kvällstugan gör du Kvällsincheckningen: stäm av kvällen och lägg undan det du inte behöver bära vidare just nu.',
			'Balder är en lugn följeslagare som finns med i Mitt Hem och Kvällstugan. Ingen streak, ingen prestation — bara en närvaro som följer platsen över tid.',
			'I <a class="cta-micro-link" href="/framsteg">Återblick</a> ser du teman som återkommer i dina sparade anteckningar.'
		]);
		expect(account).toMatch(/class="cta-secondary account-cta" href="\/register"[^>]*>Skapa konto<\/a>/);
		expect(account).toContain('progress-lake-day-800.webp');
		expect(account).not.toContain('progress-cabin-lakeside-afternoon');
	});

	// Punkt 2 och 3 i helhetsanalysen 2026-10-31: stugbilden fanns flera gånger
	// och listorna hade emojis och spelord som skavde mot löftet om att man
	// inte behöver prestera.
	it('visar stugbilden en gång och har inga emojis eller spelord', () => {
		expect(body.match(/<img[^>]*src="\/images\/scenes\/progress-cabin-lakeside-afternoon-800\.webp"/g)).toHaveLength(1);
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

	it('lägger fyra steg i en ordnad lista före kontosektionen', () => {
		const how = sectionOf('how-title');
		expect(body.indexOf('aria-labelledby="how-title"')).toBeLessThan(
			body.indexOf('aria-labelledby="account-title"')
		);
		expect(how).toContain(
			'I ett anteckningsblock ligger det du skrivit kvar, men du får själv leta upp det. Här möter'
		);
		expect(how).toMatch(/<ol class="place-map how-steps[^"]*" role="list">/);
		const steps = [...how.matchAll(/<li>\s*<h3>([^<]+)<\/h3>\s*<p>([^<]+)<\/p>\s*<\/li>/g)].map(
			([, title, text]) => [title, text.replace(/\s+/g, ' ')]
		);
		expect(steps).toEqual([
			['Skriv.', 'Några ord eller en hel sida. Det finns inget rätt sätt.'],
			['Spara det du vill.', 'Du kan skriva ett dagboksutkast utan konto. När lokal lagring är tillgänglig sparas utkastet i den här webbläsaren. Med konto kan du själv välja att spara ett dagboksinlägg och följa mönster över tid.'],
			['Kom tillbaka när du vill.', 'Ingenting börjar om för att det gått en tid.'],
			['Se vad som återkommer.', 'Dina egna ord sammanställda — ingen mätning av hur du sköter dig.']
		]);
	});

	// "Resten försvinner när du stänger fliken" stämmer inte för en utloggad
	// besökare: GuestQuickEntry autosparar till localStorage var tredje sekund
	// och vid beforeunload. Formuleringen får inte komma tillbaka.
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
		expect(trust).toContain('href="https://www.1177.se"');
		expect(trust).toMatch(/href="https:\/\/stodlinjer\.se" target="_blank" rel="noopener noreferrer"/);
		expect(trust).toMatch(/href="\/integritet"[^>]*>\s*Så hanteras det du skriver/);

		// Gränsdragningen och akutlänken fanns tidigare på fyra ställen.
		expect(body.match(/inte vård/gi)).toHaveLength(1);
		expect(body.match(/href="tel:112"/g)).toHaveLength(1);
		expect(body).not.toContain('Inte vård. Inte behandling. Inte akuthjälp.');
		expect(body).not.toContain('Behöver du akut stöd?');
	});

	it('avslutar med en CTA där kontot kommer efter skrivandet', () => {
		const closing = sectionOf('closing-title');
		// Avslutande CTA är sista sektionen med eget innehåll. Efter den kommer
		// bara samarbeten och rekommendationer, direkt före sidfoten.
		const closingStart = body.lastIndexOf('<section', body.indexOf('aria-labelledby="closing-title"'));
		const recommendationsStart = body.lastIndexOf(
			'<section',
			body.indexOf('aria-labelledby="recommendations-title"')
		);
		expect(body.lastIndexOf('<section')).toBe(recommendationsStart);
		expect(body.lastIndexOf('<section', recommendationsStart - 1)).toBe(closingStart);
		expect(closing).toContain('Du behöver inte veta vad du vill säga innan du börjar.');
		expect(closing).toMatch(/class="cta-primary" href="\/dagbok\?action=new"[^>]*>Börja skriva<\/a>/);
		expect(closing).toMatch(/class="cta-secondary" href="\/register"[^>]*>\s*Skapa konto och följ över tid/);
		expect(closing.indexOf('Börja skriva')).toBeLessThan(closing.indexOf('Skapa konto'));
		expect(closing).toContain(
			'Med konto kan du samla det du väljer att spara och se vad som återkommer eller förändras.'
		);
	});

	it('har inte kvar de sektioner som slogs ihop', () => {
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
			'id="map-title"'
		]) {
			expect(body).not.toContain(removed);
		}
	});

	it('behåller P1 i heron', () => {
		const hero = sectionOf('hero-title');
		expect(hero).not.toContain('class="eyebrow"');
		expect(hero.match(/class="cta-primary"/g)).toHaveLength(1);
		expect(hero).toContain('<a class="cta-secondary" href="/chat" aria-describedby="hero-chat-info">Chatta med AI</a>');
		expect(hero).toContain('Skriv utan konto. När lokal lagring är tillgänglig sparas ditt utkast i den här webbläsaren.');
		// Gästchatten lämnar webbläsaren. Överföring och sparad historik beskrivs separat.
		expect(hero).toContain(dataflowCopy.guestChat.aiTransfer);
		expect(hero).toContain('MittPsyke sparar ingen gästchatthistorik.');
		expect(hero).toContain('href="/integritet">Läs mer</a>');
		expect(hero).not.toContain('gästchatten sparas inte.');
		expect(hero).toContain('cabin-proof--scene');
		expect(sectionOf('evening-title')).toContain('cabin-proof--card');
	});

	// Integritetstexten (dataflowCopy.anonymousDiary.short) knyts till
	// startsidan via kommentaren om den borttagna "Börja där du är"-sektionen.
	it('ändrar ingen analytics-spårning utöver att borttagna länkar försvinner', () => {
		expect(source).toContain('dataflowCopy.anonymousDiary.short');
		const closingSource = source.slice(source.indexOf('aria-labelledby="closing-title"'));
		expect(closingSource.slice(0, closingSource.indexOf('</section>'))).not.toContain('trackHomeCta');
	});
});
