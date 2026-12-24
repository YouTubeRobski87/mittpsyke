import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Horoskopet är avvecklat. Testet hindrar att AI-anropet eller mätningen
// kommer tillbaka av misstag, och att sparade födelsedagar skrivs över.
const SELF = 'horoscope-retired.test.ts';
const SETTINGS = 'src/routes/dashboard/installningar/+page.svelte';

function sourceFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return sourceFiles(path);
		return /\.(ts|js|svelte|html|json)$/.test(entry.name) && entry.name !== SELF ? [path] : [];
	});
}

describe('avvecklat horoskop', () => {
	it('har ingen API-adress kvar', () => {
		expect(existsSync('src/routes/api/horoscope/+server.ts')).toBe(false);
	});

	it('nämns bara där användaren kan ta bort sin födelsedag', () => {
		const hits = sourceFiles('src')
			.filter((path) => /horosco|horoskop/i.test(readFileSync(path, 'utf8')))
			.map((path) => path.replaceAll('\\', '/'));
		expect(hits).toEqual([SETTINGS]);
	});

	it('samlar inte in nya födelsedagar och rör inte sparade utan att användaren ändrar', () => {
		const page = readFileSync(SETTINGS, 'utf8');
		expect(page).toMatch(/\{#if hasSavedBirthday\}\s*<label class="field-label" for="birthday">/);
		expect(page).toMatch(/hasSavedBirthday \? \{ birthday: birthday\.trim\(\) \} : \{\}/);
	});

	it('låter födelsedagen följa med i användarens export', () => {
		expect(readFileSync('src/routes/api/account/export/+server.ts', 'utf8')).toContain("'birthday'");
	});
});
