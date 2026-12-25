import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import SignedInHome from './SignedInHome.svelte';
import { MIN_PERIOD_SUMMARY_ENTRIES } from '$lib/progress-period-summary';

describe('inloggad startsida', () => {
	it('visar användarens översikt med kärnnyttan före stöd och upplevelselager', () => {
		const { body } = render(SignedInHome, {
			props: {
				overview: {
					displayName: 'Maja',
					entryCount: 3
				}
			}
		});

		expect(body).toContain('Välkommen tillbaka, Maja');
		expect(body).toContain('Din dagbok');
		expect(body).not.toContain('Mitt Hem');
		expect(body).toContain('href="/dagbok/checkin#senaste-inlagg">Läs dina anteckningar</a>');
		expect(body).toContain('Skriv en stund');
		expect(body).not.toMatch(/\d+ sparade texter/);
		expect(body).toContain('Chatta');
		expect(body).toContain('Återblick');
		expect(body).toContain('Se vad som återkommer i det du skrivit, över tid.');
		expect(body).toContain('>Översikt</strong>');
		expect(body).toContain('Dina val samlade på en lugn sida: skriva, samtala eller se tillbaka.');
		expect(body).not.toContain('Kvällslugn');
		expect(body).toContain('Artiklar');
		expect(body).toContain('loading="eager"');
		expect(body).toContain('fetchpriority="high"');
		expect(body).toContain('href="/dagbok/checkin#skriv-sjalv"');

		for (const href of ['/chat', '/framsteg', '/dashboard', '/blogg']) {
			expect(body).toContain(`href="${href}"`);
		}
		expect(body.split('href="/dashboard"').length - 1).toBe(1);
		expect(body).not.toContain('/dashboard/kvallsstugan');
		expect(body.indexOf('href="/framsteg"')).toBeLessThan(body.indexOf('href="/dashboard"'));
		expect(body.indexOf('href="/framsteg"')).toBeLessThan(body.indexOf('href="/chat"'));
	});

	it('har ett lugnt empty state utan påhittad personlig signal', () => {
		const { body } = render(SignedInHome, {
			props: {
				overview: {
					displayName: null,
					entryCount: 0
				}
			}
		});

		expect(body).toContain('Skriv din första rad');
		expect(body).toContain('href="/dagbok/checkin#skriv-sjalv"');
		expect(body).not.toContain('sparade texter finns kvar');
		expect(body).toContain('Se vad som återkommer i det du skrivit, över tid.');
		// Ny användare: en lugn rad om vad som blir möjligt, utan krav och utan länk dit än.
		expect(body).toContain('Det finns inget att hålla igång.');
		expect(body).not.toContain('#senaste-inlagg');
		expect(body).not.toContain('Utforska din återblick');
	});

	it('leder direkt till Det du har skrivit när det finns nog att skriva om', () => {
		const render5 = (entryCount: number) =>
			render(SignedInHome, { props: { overview: { displayName: null, entryCount } } }).body;

		const enough = render5(MIN_PERIOD_SUMMARY_ENTRIES);
		expect(enough).toContain('Vill du se vad som återkommer?');
		expect(enough).toMatch(/<a class="signal-link[^"]*" href="\/framsteg">Utforska din återblick<\/a>/);
		// Inga siffror i raden, och platskortet leder fortfarande till Återblick.
		expect(enough).not.toMatch(/\d+ sparade texter|\d+ anteckningar/);
		expect(enough).toContain('href="/framsteg"');

		const almost = render5(MIN_PERIOD_SUMMARY_ENTRIES - 1);
		expect(almost).not.toContain('Utforska din återblick');
		expect(almost).toContain('Läs dina anteckningar');
	});

	it('visar ingen tom dagbok vid läsfel', () => {
		const { body } = render(SignedInHome, {
			props: { overview: { displayName: null, entryCount: null } }
		});
		expect(body).toContain('Öppna dagboken');
		expect(body).not.toContain('Skriv din första rad');
		expect(body).not.toContain('#senaste-inlagg');
	});

	it('visar Månadens ord som ett lugnt kort när ett ord är publicerat', () => {
		const withWord = render(SignedInHome, {
			props: { overview: { displayName: null, entryCount: 0, monthlyWord: 'Återhämtning' } }
		}).body;
		expect(withWord).toContain('href="/manadens-ord"');
		expect(withWord).toContain('>Månadens ord</strong>');
		expect(withWord).toContain('Återhämtning. Några rader och en fråga att stanna vid, om du vill.');
		// Kortet ligger bland de andra platserna, efter Artiklar.
		expect(withWord.indexOf('href="/blogg"')).toBeLessThan(withWord.indexOf('href="/manadens-ord"'));

		// Inget publicerat ord: inget tomt kort.
		const without = render(SignedInHome, {
			props: { overview: { displayName: null, entryCount: 0, monthlyWord: null } }
		}).body;
		expect(without).not.toContain('href="/manadens-ord"');
	});
});
