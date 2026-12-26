import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const route = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');
const successBlock = route.slice(
	route.indexOf('{#if draftSuccess && !draftText}'),
	route.indexOf('{#if loadError}')
);

describe('dagbokens sparbekräftelse', () => {
	it('bekräftar sparandet och förklarar kopplingen till Återblick', () => {
		expect(successBlock).toContain('Inlägget är sparat');
		expect(successBlock).toContain('Din text är nu en del av underlaget i Återblick.');
		expect(successBlock).toContain('När något faktiskt återkommer eller');
		expect(successBlock).toContain('förändras visas det där – inte innan.');
		// Säger när något kan synas, med samma trösklar som analysen.
		expect(successBlock).toContain('{RECURRING_THEME_TIMING_COPY}');
	});

	it('gör Återblick till primär handling och behåller lugna alternativ', () => {
		expect(successBlock).toContain('<a href="/framsteg" class="auth-button primary">Gå till Återblick</a>');
		expect(successBlock).toContain('Se inlägget');
		expect(successBlock).toContain('Skriv igen');
		expect(successBlock).not.toContain('Se dina senaste inlägg');
	});

	it('påstår inte att en insikt eller ett mönster redan har hittats', () => {
		expect(successBlock).not.toMatch(/har hittat|vi ser att|ditt mående har|beror på/i);
	});

	it('har ingen milstolpe eller belöning efter sparandet (beslut 2026-12-26)', () => {
		// Milstolpen "Första ordet" var död kod: ingen kod köade den, och den
		// sparades bara tyst i webbläsaren. Den är borttagen i sin helhet.
		expect(route).not.toMatch(/Milestone|milestone|Första ordet/);
	});
});
