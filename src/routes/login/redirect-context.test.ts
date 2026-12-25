import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const loginSource = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');

describe('redirect-kontext på inloggningen', () => {
	it('lovar ingen återkomst till Kvällsstugan efter inloggning (fas 2)', () => {
		expect(loginSource).not.toContain('isEveningCabinRedirect');
		expect(loginSource).not.toContain('Du kommer tillbaka dit efter inloggningen');
	});

	it('behåller de befintliga returvägarna för lösenord, Google och registrering', () => {
		expect(loginSource).toContain("safeInternalRedirect(page.url.searchParams.get('redirect'))");
		expect(loginSource).toContain(
			"getStableOAuthCallbackUrl(safeInternalRedirect(page.url.searchParams.get('redirect')))"
		);
		expect(loginSource).toContain(
			"withSafeRedirect('/register', page.url.searchParams.get('redirect'))"
		);
	});

	it('lägger inte till någon generell kontext för andra login-mål', () => {
		expect(loginSource).not.toMatch(/redirect.*startsWith|redirect.*includes|redirect.*match/i);
	});
});
