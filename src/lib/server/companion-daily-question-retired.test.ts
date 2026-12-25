import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Följeslagarens dagliga fråga har ingen yta kvar sedan Kvällstugan och Min plats
// togs bort. Endpointen som sparade svar är borttagen. Historiska svar ligger
// kvar, följer med i exporten och raderas med kontot.
//
// Dagbokens "En fråga att skriva utifrån" (/api/daily-question) är en annan
// funktion och berörs inte.

function sourceFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return sourceFiles(path);
		return /\.(svelte|ts)$/.test(name) && !name.endsWith('.test.ts') ? [path] : [];
	});
}

describe('följeslagarens dagliga fråga', () => {
	it('kan inte längre spara svar', () => {
		expect(existsSync('src/routes/api/companion/daily-question')).toBe(false);
		for (const file of sourceFiles('src')) {
			// Bara exporten får känna till tabellen.
			if (file.replaceAll('\\', '/') === 'src/routes/api/account/export/+server.ts') continue;
			expect(readFileSync(file, 'utf8'), file).not.toMatch(/companion_daily_answers|companion\/daily-question/);
		}
	});

	it('behåller historiska svar i exporten', () => {
		const exporter = readFileSync('src/routes/api/account/export/+server.ts', 'utf8');
		expect(exporter).toContain("key: 'foljeslagarsvar', table: 'companion_daily_answers'");
	});

	it('lämnar dagbokens egen fråga orörd', () => {
		expect(existsSync('src/routes/api/daily-question/+server.ts')).toBe(true);
		expect(readFileSync('src/routes/dagbok/checkin/+page.svelte', 'utf8')).toContain("'/api/daily-question'");
	});
});
