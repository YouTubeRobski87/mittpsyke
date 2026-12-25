import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Guidad incheckning ligger på /dagars-avtryck/checkin. Den inloggade dagboken
// är den enda naturliga vägen dit, så ingången testas här. Vitest kör i
// nodemiljö utan DOM, därför läses källan som text i stället för att renderas
// (samma kontraktsmönster som övriga route-tester).
const source = readFileSync(
	join(process.cwd(), 'src/routes/dagbok/checkin/+page.svelte'),
	'utf8'
);

const GUIDED_HREF = '/dagars-avtryck/checkin';

describe('inloggad dagbok: ingång till guidad incheckning', () => {
	it('länkar till den befintliga routen', () => {
		expect(source).toContain(`href="${GUIDED_HREF}"`);
	});

	it('använder en riktig länk, inte en klickbar div', () => {
		const anchor = source.match(/<a[^>]*href="\/dagars-avtryck\/checkin"[^>]*>([\s\S]*?)<\/a>/);

		expect(anchor).not.toBeNull();
		expect(anchor?.[1].trim()).toBe('Starta incheckning');
		expect(source).not.toMatch(/<div[^>]*onclick[^>]*>[\s\S]{0,400}dagars-avtryck\/checkin/);
	});

	it('visas bara i den inloggade grenen', () => {
		const signedOutBranch = source.slice(
			source.indexOf('{:else if !isLoggedIn}'),
			source.indexOf('<!-- Inloggad dagboksvy -->')
		);

		expect(signedOutBranch).not.toContain(GUIDED_HREF);
	});

	it('ligger i startpanelen, före historik och statistik', () => {
		const entryIndex = source.indexOf(`href="${GUIDED_HREF}"`);
		const startPanelIndex = source.indexOf('diary-paths--signed-in');
		const dailyQuestionIndex = source.indexOf('daily-question-panel');

		expect(startPanelIndex).toBeGreaterThan(-1);
		expect(entryIndex).toBeGreaterThan(startPanelIndex);
		expect(entryIndex).toBeLessThan(dailyQuestionIndex);
	});

	// Sidopanelens gamla "Humörtrend" plottade de 10 senaste humörinläggen utan
	// datum och dubblerade den nya sektionen. Den togs bort; 7-dagarsräknaren
	// finns kvar. Sektionen ska vara sidans enda humörkurva.
	it('sidopanelen har ingen egen humörkurva kvar', () => {
		expect(source).not.toContain('Humörtrend');
		expect(source).not.toContain('mood-graph');
		expect(source).not.toContain('mood-chart');
		expect(source).not.toContain('buildMoodPolyline');
		expect(source).not.toContain('moodGraphPoints');
	});

	// Sidokolumnen räknar inte längre inlägg eller visar milstolpar
	// (värdegranskningen, förslag 3). Kalendern togs bort i renodlingen
	// 2027; inläggslistan visas alltid ofiltrerad.
	it('sidokolumnen har varken veckoräknare eller milstolpar', () => {

		expect(source).not.toContain('inlägg senaste 7 dagarna');
		expect(source).not.toContain('weeklyEntryCount');
		expect(source).not.toContain('countEntriesThisWeek');
		expect(source).not.toContain('Denna vecka');
		expect(source).not.toContain('diary-milestones-panel');
		expect(source).not.toContain('<DiaryCalendar');
		expect(source).not.toContain('calendarFilterDate');
		expect(source).not.toContain('diary-side');
	});

	// Startpanelen ska ligga först i huvudkolumnen, före den kompakta vägen till Återblick.
	// DOM-ordningen styr både desktop och mobil här, eftersom kolumnerna staplas.
	it('startpanelen kommer före den kompakta Återblick-länken', () => {
		const startPanelIndex = source.indexOf('diary-paths--signed-in');
		const progressHandoffIndex = source.indexOf('<section class="auth-panel progress-handoff"');

		expect(progressHandoffIndex).toBeGreaterThan(-1);
		expect(startPanelIndex).toBeLessThan(progressHandoffIndex);
		expect(source).not.toContain('<DiaryMoodTimeline');
		expect(source).not.toContain("import DiaryMoodTimeline");
		expect(source).toContain('<h2 id="progress-handoff-title">Det du har skrivit</h2>');
		expect(source).toContain('Se vad som återkommer i Återblick. Du kan också välja att låta AI skriva en sammanhängande text om dina anteckningar.');
		expect(source).not.toContain('registrerat mående');
		expect(source).toContain('href="/framsteg?tab=insights">Öppna Återblick</a>');
	});

	// Ordning i panelen: Skriv fritt → Guidad incheckning → inspiration.
	it('ligger mellan "Skriv fritt" och inspirationsraden', () => {
		const writeIndex = source.indexOf('>Skriv fritt<');
		const entryIndex = source.indexOf(`href="${GUIDED_HREF}"`);
		const inspirationIndex = source.indexOf('Behöver du inspiration?');

		expect(writeIndex).toBeLessThan(entryIndex);
		expect(entryIndex).toBeLessThan(inspirationIndex);
	});

	it('marknadsför inte AI i ingången', () => {
		const card = source.slice(
			source.indexOf('<div class="diary-start-primary diary-start-guided">'),
			source.indexOf(`href="${GUIDED_HREF}"`) + 200
		);

		expect(card).not.toMatch(/\bAI\b|analys|reflektion/i);
	});

	it('behåller "Börja skriva" som primär handling', () => {
		expect(source.indexOf('Börja skriva')).toBeLessThan(
			source.indexOf(`href="${GUIDED_HREF}"`)
		);
	});
});
