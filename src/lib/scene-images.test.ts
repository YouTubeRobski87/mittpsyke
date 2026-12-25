import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Scenbilderna rensades i renodling 2027. Testet ser till att inget pekar på en
// bild som saknas och att oanvända bilder inte samlas på hög igen.

const SCENES = 'static/images/scenes';
/** Källbild som scripts/scene-relight.py gör startsidans dagvariant av. */
const SOURCE_IMAGES = ['progress-lake.webp'];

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
	it('finns för varje referens i koden', () => {
		expect(references.size).toBeGreaterThan(0);
		for (const name of references) expect(existsSync(join(SCENES, name)), name).toBe(true);
	});

	it('används allihop', () => {
		const unused = readdirSync(SCENES).filter((name) => !references.has(name) && !SOURCE_IMAGES.includes(name));
		expect(unused).toEqual([]);
	});
});
