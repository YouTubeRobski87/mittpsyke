import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Beslut 2026-12-26: inställningssidan renodlas. Balder, veckomål och val av
// startsidekort är borttagna; konto, integritet, samtycke, export, radering och
// temat finns kvar.
const page = readFileSync(join(process.cwd(), 'src/routes/dashboard/installningar/+page.svelte'), 'utf8');
const markup = page.slice(0, page.indexOf('<style'));

describe('inställningssidan efter renodlingen', () => {
	it('visar inte Balder, veckomål eller val av startsidekort', () => {
		for (const removed of ['CompanionAvatar', 'COMPANION', 'Ditt veckomål', 'weeklyGoal', 'dashboardWidget', 'Personalisera portalen', 'kort på startsidan', 'Välj widget']) {
			expect(markup, removed).not.toContain(removed);
		}
	});

	it('skriver bara temat och lämnar tidigare sparade värden orörda', () => {
		const save = page.slice(page.indexOf('async function savePreferences'), page.indexOf('async function', page.indexOf('async function savePreferences') + 10));
		expect(save).toMatch(/data: \{\s*profile_theme: profileTheme\s*\}/);
		expect(save).not.toMatch(/weekly_goal_type|dashboard_widget/);
	});

	it('behåller konto, integritet, samtycke, export, radering och tema', () => {
		for (const kept of ['<h2>Tilltalsnamn</h2>', '<h2>Utseende</h2>', '<h2>Byt lösenord</h2>', '<h2>Din data</h2>', '<h2>Samtycke för känsliga uppgifter</h2>', '<h2>Radera konto</h2>', 'aria-label="Välj tema"']) {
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
