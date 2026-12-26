import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Beslut 2026-12-26: inställningssidan renodlas. Balder, veckomål, val av
// startsidekort och färgtema är borttagna; konto, integritet, samtycke, export
// och radering finns kvar.
const page = readFileSync(join(process.cwd(), 'src/routes/dashboard/installningar/+page.svelte'), 'utf8');
const markup = page.slice(0, page.indexOf('<style'));

describe('inställningssidan efter renodlingen', () => {
	it('visar inte Balder, veckomål eller val av startsidekort', () => {
		for (const removed of ['CompanionAvatar', 'COMPANION', 'Ditt veckomål', 'weeklyGoal', 'dashboardWidget', 'Personalisera portalen', 'kort på startsidan', 'Välj widget']) {
			expect(markup, removed).not.toContain(removed);
		}
	});

	it('har inget färgval och skriver aldrig över tidigare sparade val', () => {
		// MittPsyke har en enda marinblå palett. Tidigare sparat profile_theme
		// lämnas orört i kontots metadata och följer med i exporten.
		for (const removed of ['<h2>Utseende</h2>', 'aria-label="Välj tema"', 'theme-dot', 'savePreferences']) {
			expect(page, removed).not.toContain(removed);
		}
		expect(page).not.toMatch(/profile_theme|weekly_goal_type|dashboard_widget/);
	});

	it('behåller konto, integritet, samtycke, export och radering', () => {
		for (const kept of ['<h2>Tilltalsnamn</h2>', '<h2>Byt lösenord</h2>', '<h2>Din data</h2>', '<h2>Samtycke för känsliga uppgifter</h2>', '<h2>Radera konto</h2>']) {
			expect(markup, kept).toContain(kept);
		}
	});
});

describe('Mina mål', () => {
	// Beslut 2026-12-26: användarens egna mål behålls, men utan poäng, streaks,
	// belöningar, aktivitetskrav eller prestationsbaserade påminnelser.
	const goals = markup.slice(markup.indexOf('<h2>Mina mål</h2>'), markup.indexOf('</section>', markup.indexOf('<h2>Mina mål</h2>')));

	it('finns kvar som frivilliga, egna mål', () => {
		expect(goals).toContain('Helt frivilligt och bara synligt för dig.');
		expect(goals).toContain('Lägg till mål');
	});

	it('har inga poäng, streaks, belöningar, krav eller påminnelser', () => {
		expect(goals).not.toMatch(/poäng|streak|belöning|milstolpe|i rad|varje dag|påminn|deadline|procent|%/i);
	});
});

describe('en enda färgpalett', () => {
	// Beslut 2026-12-26: inga alternativa färgteman. Ingen kod får längre läsa
	// eller sätta ett sparat tema, och accenttokens ligger fast i app.css.
	const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

	it('sätter inte färger från ett sparat tema', () => {
		for (const path of ['src/app.html', 'src/routes/+layout.svelte', 'src/routes/framsteg/+page.svelte']) {
			const source = read(path);
			expect(source, path).not.toMatch(/getItem\(['"]mittpsyke:theme['"]\)|setItem\(['"]mittpsyke:theme|setProperty\(['"]--primary/);
		}
	});

	it('tar bort ett tidigare sparat tema ur webbläsaren', () => {
		expect(read('src/routes/+layout.svelte')).toContain("localStorage.removeItem('mittpsyke:theme')");
	});

	it('har gemensamma accenttokens i app.css', () => {
		const css = read('src/app.css');
		expect(css).toMatch(/--theme-accent:\s*var\(--primary\)/);
		expect(css).toMatch(/--theme-bg:\s*rgba\(var\(--primary-rgb\),\s*0\.08\)/);
	});

	it('behåller profile_theme i dataexporten som historisk uppgift', () => {
		expect(read('src/routes/api/account/export/+server.ts')).toContain("'profile_theme'");
	});
});
