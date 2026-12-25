import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Den inloggade dagboken bor på /dagbok/checkin - det är inläggslistan och
// skrivytan, inte ett checkin-flöde. Den guidade incheckningen avvecklades
// i renodling 2027 fas 2 och ska inte komma tillbaka som ingång här.
// Vitest kör i nodemiljö utan DOM, därför läses källan som text i stället
// för att renderas (samma kontraktsmönster som övriga route-tester).
const source = readFileSync(
	join(process.cwd(), 'src/routes/dagbok/checkin/+page.svelte'),
	'utf8'
);

describe('inloggad dagbok: startpanel utan checkin-ingång', () => {
	it('länkar inte till den avvecklade guidade incheckningen', () => {
		expect(source).not.toContain('/dagars-avtryck/checkin');
		expect(source).not.toContain('Guidad incheckning');
		expect(source).not.toContain('Starta incheckning');
	});

	it('behåller "Börja skriva" som primär handling i startpanelen', () => {
		const startPanelIndex = source.indexOf('diary-paths--signed-in');
		const writeIndex = source.indexOf('Börja skriva');
		const inspirationIndex = source.indexOf('Behöver du inspiration?');

		expect(startPanelIndex).toBeGreaterThan(-1);
		expect(writeIndex).toBeGreaterThan(startPanelIndex);
		expect(writeIndex).toBeLessThan(inspirationIndex);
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

});
