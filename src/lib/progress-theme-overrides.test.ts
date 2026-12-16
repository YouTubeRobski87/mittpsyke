import { expect, it } from 'vitest';
import { normalizeProgressThemeOverrides, renameTheme, setThemeHidden, setThemeRecognized } from './progress-theme-overrides';

it('läser äldre format och avvisar okända, felaktiga och motstridiga markeringar', () => {
	expect(normalizeProgressThemeOverrides({
		Motion: { label: 'Promenad' },
		Sömn: { hidden: true, lighterDaysRecognized: true },
		Vila: { lighterDaysRecognized: 'true' },
		Okänt: { lighterDaysRecognized: true }
	}, ['Motion', 'Sömn', 'Vila'])).toEqual({ Motion: { label: 'Promenad' }, Sömn: { hidden: true } });
});

it('behåller andra teman och namn när igenkänning ångras eller avvisas', () => {
	const initial = { Sömn: { hidden: true } };
	const marked = setThemeRecognized(initial, 'Motion', true);
	const named = renameTheme(marked, 'Motion', 'Promenader');
	expect(named.Motion.lighterDaysRecognized).toBe(true);
	const expected = { ...initial, Motion: { label: 'Promenader' } };
	expect(setThemeRecognized(named, 'Motion', false)).toEqual(expected);
	expect(setThemeHidden(setThemeHidden(named, 'Motion', true), 'Motion', false)).toEqual(expected);
	expect(setThemeRecognized(marked, 'Motion', false)).toEqual(initial);
});
