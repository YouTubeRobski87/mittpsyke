import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Min plats togs bort ur Återblick i december 2026. Sidan är en lugn
// reflektionsyta: ingen scen, inga nivåer och ingen räkning av återkomst.
const page = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');
const server = readFileSync(new URL('./+page.server.ts', import.meta.url), 'utf8');
const tabs = readFileSync('src/lib/components/progress/ProgressTabs.svelte', 'utf8');
const exporter = readFileSync('src/routes/api/account/export/+server.ts', 'utf8');

describe('Återblick utan spelmekanik', () => {
	it('har exakt tre flikar', () => {
		expect([...tabs.matchAll(/label: '([^']+)'/g)].map((match) => match[1])).toEqual([
			'Mina insikter',
			'Humör och mönster',
			'Min utveckling'
		]);
		expect(page.match(/id="progress-panel-/g)).toHaveLength(3);
	});

	it('har ingen värld, scen, besökare, nivå eller streak', () => {
		for (const source of [page, server]) {
			expect(source).not.toMatch(/world|scene|visitor|relationship|growth|streak|milestone/i);
		}
		expect(existsSync('src/lib/world')).toBe(false);
		expect(existsSync('src/lib/components/world')).toBe(false);
		expect(existsSync('src/routes/dev/varldsstadier')).toBe(false);
	});

	it('visar Balder som en stilla, dekorativ bild', () => {
		expect(page.match(/<CompanionAvatar/g)).toHaveLength(1);
		expect(page).toMatch(/<CompanionAvatar[^>]*decorative/);
		// Gäller överallt där han visas: ingen rörelse, inget tillstånd, inga anrop.
		const avatar = readFileSync('src/lib/components/CompanionAvatar.svelte', 'utf8');
		expect(avatar).not.toMatch(/animation|@keyframes|transition|:hover|fetch\(|supabase|Storage|setInterval|onMount|Date/);
	});

	it('skriver ingenting till kontot när sidan laddas', () => {
		expect(server).not.toMatch(/updateUser|insert\(|update\(|delete\(/);
	});

	it('behåller historiska följeslagardata i exporten', () => {
		expect(exporter).toContain("table: 'companion_daily_answers'");
		expect(exporter).toContain("table: 'companion_presence_weeks'");
	});
});
