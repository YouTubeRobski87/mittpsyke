import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// De sex symtomsidorna ska inte lova anonymitet eller dygnet-runt-tillgänglighet
// som inte kan styrkas. Gästchatten behandlas på MittPsykes server och skickas
// till OpenAI när AI svarar (se dataflow-copy.ts), så rätt formulering är
// "utan konto", inte "anonymt". Testet läser sidornas källfiler, inklusive
// titlar, metabeskrivningar och JSON-LD som ligger där.
const SLUGS = ['angest', 'panikattack', 'ensamhet', 'depression', 'nedstamdhet', 'sovproblem'] as const;
const FILES = ['+page.svelte', '+page.js', '+page.server.ts'] as const;

const source = (slug: string) =>
	FILES.map((f) => {
		try {
			return readFileSync(new URL(`./${slug}/${f}`, import.meta.url), 'utf8');
		} catch {
			return '';
		}
	}).join('\n');

// Förbjudna formuleringar om MittPsykes egen chatt. Tredjepartsuppgifter
// (t.ex. Jourhavande Medmänniska) styrs av stodlinjer.se-katalogen och ingår inte.
const FORBIDDEN: [RegExp, string][] = [
	[/prata anonymt/i, 'prata anonymt'],
	[/helt anonym/i, 'helt anonym'],
	[/anonymt samtalsstöd online/i, 'anonymt samtalsstöd online'],
	[/ett anonymt, lugnt/i, 'ett anonymt, lugnt'],
	[/kan jag använda mittpsyke anonymt/i, 'FAQ-frågan om anonym användning'],
	[/dygnet runt/i, 'dygnet runt'],
	[/börja anonymt/i, 'börja anonymt']
];

describe('symtomsidornas anonymitets- och tillgänglighetspåståenden', () => {
	for (const slug of SLUGS) {
		it(`/${slug} lovar varken anonymitet eller dygnet runt`, () => {
			const text = source(slug);
			expect(text.length).toBeGreaterThan(0);
			for (const [re, label] of FORBIDDEN) {
				expect(re.test(text), `/${slug}: "${label}"`).toBe(false);
			}
		});
	}

	it('titel och metabeskrivning i +page.js stämmer med JSON-LD och behåller ledande sökfras', () => {
		const lead: Record<string, string> = {
			panikattack: 'Hjälp vid panikattacker',
			ensamhet: 'Hjälp vid ensamhet',
			depression: 'Hjälp vid depression',
			nedstamdhet: 'Samtalsstöd vid nedstämdhet'
		};
		for (const [slug, phrase] of Object.entries(lead)) {
			const js = readFileSync(new URL(`./${slug}/+page.js`, import.meta.url), 'utf8');
			const svelte = readFileSync(new URL(`./${slug}/+page.svelte`, import.meta.url), 'utf8');
			const title = /title: '([^']+)'/.exec(js)?.[1] ?? '';
			const desc = /description:\s+'([^']+)'/.exec(js)?.[1] ?? '';
			expect(title.startsWith(phrase), `${slug}: ledande fras`).toBe(true);
			expect(title.length + ' | MittPsyke'.length).toBeLessThanOrEqual(70);
			expect(desc.length).toBeLessThanOrEqual(175);
			expect(svelte.includes(`name: '${title}'`), `${slug}: JSON-LD name`).toBe(true);
			expect(svelte.includes(`description: '${desc}'`), `${slug}: JSON-LD description`).toBe(true);
		}
	});

	it('/depression säger att sidan är information och egen reflektion, inte behandling', () => {
		const text = source('depression');
		expect(text).toMatch(/inte behandling, diagnos eller professionellt samtalsstöd/);
		expect(text).toMatch(/1177/);
		expect(text).toMatch(/112/);
		// Inga löften om förbättrat mående eller medicinsk effekt.
		expect(text).not.toMatch(/Det kan bli bättre/);
		expect(text).not.toMatch(/kan vara en början/);
	});

	it('/angest förklarar gästchattens databehandling i FAQ-svaret', () => {
		const text = source('angest');
		expect(text).toMatch(/skickas till OpenAI/);
		expect(text).toMatch(/utan konto/);
	});
	// Medicinska garantier: sidorna får inte försäkra att något är ofarligt eller
	// lova effekt. Hedgade formuleringar ("kan", "brukar") är ok.
	const MEDICAL_GUARANTEES: RegExp[] = [
		/du är inte i fara/i,
		/kan guida dig genom/i,
		/även om det inte är det/i,
		/panikattacker går över/i,
		/\b15-30 minuter/i,
		/(kan|ska) (börja )?lösas upp/i,
		/\bgaranterar\b/i,
		/\bbotar\b/i,
		/det kan bli bättre/i,
		/kan göra en stor skillnad/i,
		/ger konkret lugn/i
	];
	for (const slug of SLUGS) {
		it(`/${slug} ger inga medicinska garantier`, () => {
			const text = source(slug);
			for (const re of MEDICAL_GUARANTEES) expect(re.test(text), `/${slug}: ${re}`).toBe(false);
		});
	}

	it('/panikattack förklarar att symtom kan likna andra tillstånd och att AI inte kan avgöra orsaken', () => {
		const text = source('panikattack');
		expect(text).toMatch(/likna andra medicinska tillstånd/);
		expect(text).toMatch(/kan inte avgöra orsaken/);
		expect(text).toMatch(/<strong>1177<\/strong> för vårdråd/);
		expect(text).toMatch(/<strong>112<\/strong>/);
		expect(text).toMatch(/ersätter inte vård/);
	});

	it('/panikattack behåller sin ledande sökfras och URL', () => {
		expect(source('panikattack')).toContain('canonical="https://mittpsyke.se/panikattack"');
		expect(source('panikattack')).toContain('Hjälp vid panikattacker – chatta med AI utan konto');
	});
});
