import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Så presenteras Balder för nya besökare. Han är MittPsykes enda följeslagare
// och en lugn närvaro i platsen - inte ett spel, en mätare eller en avatar.
//
// Kärntexten säger bara det som är sant i koden: Balder är en bild. Han läser
// varken humörvärden, aktivitet eller frånvaro.

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8').replace(/\s+/g, ' ');

const SHORT =
	'Balder är MittPsykes lugna björn och finns som en stilla bild i Återblick. Ingen streak, ingen prestation och inget spel.';

const PAGES = {
	home: 'src/routes/+page.svelte',
	about: 'src/routes/om-mittpsyke/+page.svelte',
	howItWorks: 'src/routes/sa-fungerar-mittpsyke/+page.svelte',
	progress: 'src/routes/framsteg/+page.svelte'
} as const;

/** Synlig text och alt-texter där Balder nämns, utan kommentarer och skript. */
function balderCopy(path: string): string[] {
	const source = readFileSync(join(process.cwd(), path), 'utf8')
		.replace(/<script[\s\S]*?<\/script>/g, '')
		.replace(/<style[\s\S]*?<\/style>/g, '')
		.replace(/<!--[\s\S]*?-->/g, '');
	return source
		.split(/<\/?(?:p|h[1-6]|small|span|li|figcaption)[^>]*>/)
		// Svelte-komponenter (t.ex. <CompanionAvatar />) är kod, inte copy.
		.map((chunk) => chunk.replace(/<[A-Z][^>]*>/g, '').replace(/\s+/g, ' ').trim())
		.filter((chunk) => chunk.includes('Balder'));
}

describe('Balder presenteras likadant överallt', () => {
	// Beslut 2026-12-27: Balder-raden tas bort från startsidan. Balder finns kvar i
	// Återblick, och startsidan får inte presentera honom på något annat sätt.
	it('nämner inte Balder på startsidan', () => {
		const home = read(PAGES.home);
		expect(home).not.toContain(SHORT);
		expect(balderCopy(PAGES.home)).toEqual([]);
	});


	it('förklarar hans roll på Om MittPsyke', () => {
		const about = read(PAGES.about);
		expect(about).toContain('Balder är MittPsykes enda följeslagare.');
		expect(about).toContain('Han är ingen mätare på hur du mår och inget spel att klara av.');
	});
});

describe('det Balder-copyn aldrig får säga', () => {
	const forbidden: [RegExp, string][] = [
		[/profilbild|avatar/i, 'kallar honom profilbild eller avatar'],
		[/hjälper dig|hjälpa dig|må bättre|mår bättre av/i, 'säger att han hjälper användaren må bättre'],
		[/hur ofta du är här/i, 'lovar att han är opåverkad av hur ofta man är här'],
		[/efter (hur du mår|ditt humör|ditt mående)|när du mår|speglar ditt|visar hur du mår/i, 'kopplar hans beteende till humör'],
		[/välj (din )?följeslagare|byt följeslagare|välj djur/i, 'erbjuder djurval']
	];

	for (const [name, path] of Object.entries(PAGES)) {
		it(`håller sig till lugn närvaro på ${name}`, () => {
			for (const chunk of balderCopy(path)) {
				for (const [pattern, reason] of forbidden) {
					expect(pattern.test(chunk), `${path}: ${reason}: "${chunk}"`).toBe(false);
				}
			}
		});
	}

	it('hittar faktiskt Balder-copy att granska', () => {
		const total = Object.values(PAGES).flatMap(balderCopy);
		// Stugbilden (med Balder i alt-texten) togs bort 2026-12-26, så Balder
		// nämns på färre ställen. Kontrollen ska bara se till att testet faktiskt
		// hittar copy att granska; de förbjudna formuleringarna är oförändrade.
		// Startsidan har ingen Balder-copy sedan 2026-12-28 (startsidan 2.0).
		expect(total.length).toBeGreaterThanOrEqual(4);
	});
});
