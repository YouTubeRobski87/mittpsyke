import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringifySetCookie } from 'cookie';
import { describe, expect, it } from 'vitest';

// Alla kaknamn som servern själv bestämmer prövas mot det riktiga
// kakbiblioteket, som SvelteKit använder när svaret skickas.
function serverFiles(dir = 'src'): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return serverFiles(path);
		return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : [];
	});
}

const names = serverFiles().flatMap((file) =>
	[...readFileSync(file, 'utf8').matchAll(/_COOKIE(?:_NAME)?\s*=\s*['"]([^'"]+)['"]/g)].map((match) => match[1])
);

describe('kaknamn', () => {
	it('hittar de kakor som servern sätter', () => {
		expect(names.sort()).toEqual(['mittpsyke-angst-variant', 'mittpsyke_chat_consent', 'mittpsyke_sign_up_completed']);
	});

	it.each(names)('%s godtas av kakbiblioteket', (name) => {
		expect(stringifySetCookie({ name, value: '1', path: '/' })).toBe(`${name}=1; Path=/`);
	});

	// cookie 2 (SvelteKit 3) godtar tecken som cookie 0.7 avvisade, bland annat
	// kolon, som tidigare gav fel 500 vid registrering. Namnen prövas därför också
	// mot RFC 6265 (token enligt RFC 7230), oberoende av biblioteksversionen.
	const RFC_6265_TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

	it.each(names)('%s är ett giltigt kaknamn enligt RFC 6265', (name) => {
		expect(name).toMatch(RFC_6265_TOKEN);
	});

	it('RFC-kontrollen avvisar kolon, som tidigare gav fel 500 vid registrering', () => {
		expect('mittpsyke:sign-up-completed').not.toMatch(RFC_6265_TOKEN);
	});
});
