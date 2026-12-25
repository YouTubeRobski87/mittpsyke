import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Veckonärvaron samlades in för följeslagarens relationsnivåer. De är borta, så
// uppgiften saknar ändamål och registreras inte längre. Historiken ligger kvar,
// följer med i exporten och raderas med kontot.

function sourceFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return sourceFiles(path);
		return /\.(svelte|ts)$/.test(name) && !name.endsWith('.test.ts') ? [path] : [];
	});
}

describe('veckonärvaro', () => {
	it('registreras inte från någon kod', () => {
		for (const file of sourceFiles('src')) {
			const source = readFileSync(file, 'utf8');
			expect(source, file).not.toMatch(/record_companion_presence_week|companion\/presence/);
			// Bara exporten får känna till tabellen.
			if (file.replaceAll('\\', '/') === 'src/routes/api/account/export/+server.ts') continue;
			expect(source, file).not.toContain('companion_presence_weeks');
		}
		expect(existsSync('src/routes/api/companion/presence')).toBe(false);
	});

	it('följer fortfarande med i exporten', () => {
		const exporter = readFileSync('src/routes/api/account/export/+server.ts', 'utf8');
		expect(exporter).toContain("key: 'foljeslagarveckor', table: 'companion_presence_weeks'");
	});

	it('raderas fortfarande i kaskad med kontot', () => {
		const migration = readFileSync('supabase/migrations/20260728_companion_presence_weeks.sql', 'utf8');
		expect(migration).toMatch(/user_id uuid not null references auth\.users \(id\) on delete cascade/);
	});
});
