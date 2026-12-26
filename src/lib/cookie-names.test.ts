import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serialize } from 'cookie';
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
		expect(names.sort()).toEqual([
			'mittpsyke-angst-variant',
			'mittpsyke_chat_consent',
			'mittpsyke_recovery_verified',
			'mittpsyke_sign_up_completed'
		]);
	});

	it.each(names)('%s godtas av kakbiblioteket', (name) => {
		expect(serialize(name, '1', { path: '/' })).toBe(`${name}=1; Path=/`);
	});

	it('biblioteket avvisar kolon, som tidigare gav fel 500 vid registrering', () => {
		expect(() => serialize('mittpsyke:sign-up-completed', '1')).toThrow('argument name is invalid');
	});
});
