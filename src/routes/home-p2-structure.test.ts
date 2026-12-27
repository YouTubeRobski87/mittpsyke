import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';
import { dataflowCopy } from '$lib/dataflow-copy';

// P2 för den publika startsidan: färre sektioner, tydligare ordning.
// Hero -> kärnloop och mönsterexempel -> vad kontot ger -> guider ->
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
			// Valkorten i heron (beslut 2026-12-27).
			'Din dagbok',
			'Samtalsstöd med AI',
			'Så här kan din återblick se ut efter en månad',
			'Så fungerar dagboken',
			'En lugn plats att komma tillbaka till',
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
			body.indexOf('aria-labelledby="reading-title"')
		);
		expect(account).toContain('Med konto');
		const places = [...account.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, text]) =>
			text.replace(/\s+/g, ' ').trim()
		);
		expect(places).toEqual([
			'Min sida samlar dina val på en lugn sida: skriva, samtala eller se tillbaka.',
			'Balder är MittPsykes lugna björn och finns som en stilla bild i Återblick. Ingen streak, ingen prestation och inget spel.',
			'I <a class="cta-micro-link" href="/framsteg">Återblick</a> ser du teman som återkommer i dina sparade anteckningar.'
		]);
		expect(account).toMatch(/class="cta-secondary account-cta" href="\/register"[^>]*>Skapa konto<\/a>/);
		// Beslut 2026-12-26: ingen landskapsbild i kontosektionen.
		expect(account).not.toMatch(/<img|<figure/);
	});

	// Punkt 2 och 3 i helhetsanalysen 2026-10-31: stugbilden fanns flera gånger
	// och listorna hade emojis och spelord som skavde mot löftet om att man
	// inte behöver prestera.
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
		expect(body.indexOf('aria-labelledby="how-title"')).toBeLessThan(
			body.indexOf('aria-labelledby="account-title"')
		);
		expect(how).toContain('Just nu tänker jag på …');
		expect(how).toMatch(/<ol class="place-map how-steps[^"]*" role="list">/);
		const steps = [...how.matchAll(/<li>\s*<h3>([^<]+)<\/h3>\s*<p>([^<]+)<\/p>\s*<\/li>/g)].map(
			([, title, text]) => [title, text.replace(/\s+/g, ' ')]
		);
		expect(steps).toEqual([
			['Skriv några ord', 'Prova att börja med ”Just nu tänker jag på …”'],
			['Spara det du vill', 'Med konto väljer du vilka inlägg du vill spara.'],
			['Se vad som återkommer', 'I Återblick ser du teman i dina sparade inlägg över tid.'],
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
		// bara rekommendationer, direkt före sidfoten.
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
		// Beslut 2026-12-27: båda valen i heron har samma knappstil, ingen primärknapp.
		expect(hero).not.toMatch(/class="cta-primary[\s"]/);
		expect(hero.match(/class="cta-secondary hero-card-button"/g)).toHaveLength(2);
		expect(hero).toContain('<a class="cta-secondary hero-card-button" href="/chat" aria-describedby="hero-chat-info">Chatta med AI</a>');
		// Informationen om databehandling står synlig i kortet, inte i en hopfälld del.
		expect(hero).toContain('Så behandlas dina meddelanden');
		expect(hero).not.toMatch(/<details[^>]*>[\s\S]*?hero-chat-info/);
		expect(hero).toContain('Du chattar med en AI, inte en människa.');
		expect(hero).toContain('Skriv utan konto. När lokal lagring är tillgänglig sparas ditt utkast i den här webbläsaren.');
		// Gästchatten lämnar webbläsaren. Överföring och sparad historik beskrivs separat.
		expect(hero).toContain(dataflowCopy.guestChat.aiTransfer);
		expect(hero).toContain('MittPsyke sparar ingen gästchatthistorik.');
		expect(hero).toContain('href="/integritet">Läs mer</a>');
		expect(hero).not.toContain('gästchatten sparas inte.');
		// Beslut 2026-12-26: ingen stugbild, varken som scen eller kort.
		expect(body).not.toContain('cabin-proof');
	});

	// Integritetstexten (dataflowCopy.anonymousDiary.short) knyts till
	// startsidan via kommentaren om den borttagna "Börja där du är"-sektionen.
	it('ändrar ingen analytics-spårning utöver att borttagna länkar försvinner', () => {
		expect(source).toContain('dataflowCopy.anonymousDiary.short');
		const closingSource = source.slice(source.indexOf('aria-labelledby="closing-title"'));
		expect(closingSource.slice(0, closingSource.indexOf('</section>'))).not.toContain('trackHomeCta');
	});
});
