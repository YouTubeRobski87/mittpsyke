import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Scenbilderna rensades i renodling 2027. Testet ser till att inget pekar på en
// bild som saknas och att oanvända bilder inte samlas på hög igen.

const SCENES = 'static/images/scenes';
/** Inga källbilder kvar: startsidans sjöbild togs bort 2026-12-26. */
const SOURCE_IMAGES: string[] = [];

function sourceFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return sourceFiles(path);
		return /\.(svelte|ts|js|css|html|md|json)$/.test(name) && !name.includes('.test.') ? [path] : [];
	});
}

const references = new Set(
	sourceFiles('src').flatMap((file) =>
		[...readFileSync(file, 'utf8').matchAll(/\/images\/scenes\/([\w./-]+\.(?:webp|png|jpe?g|avif))/g)].map(
			(match) => match[1]
		)
	)
);

describe('scenbilder', () => {
	// Sedan 2026-12-26 finns inga scenbilder kvar (stugbilderna och sjöbilden på
	// startsidan togs bort). Testet ser till att ingen referens pekar på en bild
	// som saknas och att mappen inte fylls på med oanvända bilder igen.
	it('finns för varje referens i koden', () => {
		for (const name of references) expect(existsSync(join(SCENES, name)), name).toBe(true);
	});

	it('används allihop', () => {
		const files = existsSync(SCENES) ? readdirSync(SCENES) : [];
		const unused = files.filter((name) => !references.has(name) && !SOURCE_IMAGES.includes(name));
		expect(unused).toEqual([]);
	});
});
