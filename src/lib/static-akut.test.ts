import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CRISIS_CONTACTS } from '$lib/crisis-contacts';

// Den statiska reservsidan (static/akut.html, serveras som /akut) och SvelteKits
// statiska felsida (src/error.html) fungerar utan JavaScript, inloggning,
// samtycke, AI och Supabase. De ska innehålla samma kontaktvägar som Akut hjälp.
const root = new URL('../../', import.meta.url);
const akut = readFileSync(new URL('static/akut.html', root), 'utf8');
const errorPage = readFileSync(new URL('src/error.html', root), 'utf8');

describe.each([
	['static/akut.html', akut],
	['src/error.html', errorPage]
])('%s', (_name, html) => {
	it('innehåller alla kontaktvägar i Akut hjälp', () => {
		for (const contact of CRISIS_CONTACTS) {
			expect(html).toContain(`href="${contact.href}"`);
		}
	});

	it('har inga skript och inga externa resurser', () => {
		expect(html).not.toMatch(/<script/i);
		expect(html).not.toMatch(/<link[^>]+href="https?:/i);
		expect(html).not.toMatch(/<img[^>]+src="https?:/i);
		expect(html).not.toMatch(/@import|url\(/i);
	});

	it('nämner 112 före övriga kontaktvägar', () => {
		expect(html.indexOf('tel:112')).toBeLessThan(html.indexOf('tel:90101'));
		expect(html.indexOf('tel:90101')).toBeLessThan(html.indexOf('tel:116111'));
	});
});

describe('static/akut.html', () => {
	it('har en strikt CSP utan skript', () => {
		expect(akut).toMatch(/Content-Security-Policy" content="default-src 'none'/);
	});
});

describe('src/error.html', () => {
	it('använder SvelteKits platshållare för statuskod', () => {
		expect(errorPage).toContain('%sveltekit.status%');
	});
});
