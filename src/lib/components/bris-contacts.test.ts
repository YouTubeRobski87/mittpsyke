import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { supportLines } from '$lib/data/support-lines';

// Bris 116 111 kontrollerat mot bris.se 2026-12-26. Ytorna nedan ska visa samma
// kontaktvägar som serverns krissvar (crisis-responses.ts).
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('Bris för unga på akutytorna', () => {
	it('chattens akutpanel har en ring-länk till Bris', () => {
		expect(read('./ChatWindow.svelte')).toContain('href="tel:116111"');
	});

	it('samtyckesrutan visar akutinfon före AI-minnet och med synliga länkar', () => {
		const gate = read('./ConsentGate.svelte');
		const emergency = gate.indexOf('class="consent-emergency');
		expect(emergency).toBeGreaterThan(-1);
		expect(emergency).toBeLessThan(gate.indexOf('class="consent-memory'));
		for (const href of ['tel:112', 'tel:90101', 'tel:116111']) {
			expect(gate).toContain(`href="${href}"`);
		}
		expect(gate).toMatch(/\.consent-emergency a\s*\{[^}]*text-decoration:\s*underline/);
	});

	it('stödlinjelistan innehåller Bris mellan Mind och 1177', () => {
		const slugs = supportLines.map((line) => line.slug);
		expect(slugs.indexOf('bris')).toBeGreaterThan(slugs.indexOf('mind-sjalvmordslinjen'));
		expect(slugs.indexOf('bris')).toBeLessThan(slugs.indexOf('1177'));
	});
});
