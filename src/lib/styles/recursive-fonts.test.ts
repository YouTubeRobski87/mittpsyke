import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Typsnitten är latinska delmängder (scripts/subset-recursive-fonts.py). Testet
// fäller bygget om en fil saknas, om en fil blir stor igen (hela
// teckenuppsättningen) eller om svenska tecken faller utanför teckenurvalet.

const ROOT = process.cwd();
const CSS_PATH = join(ROOT, 'src/lib/styles/recursive-fonts.css');
const css = readFileSync(CSS_PATH, 'utf8');
const faces = [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map((match) => match[1]);
const MAX_FILE_BYTES = 40 * 1024;

function rangesCover(range: string, codepoint: number) {
	return range.split(',').some((part) => {
		const [start, end] = part.trim().replace(/^U\+/i, '').split('-');
		const low = parseInt(start, 16);
		const high = end ? parseInt(end, 16) : low;
		return codepoint >= low && codepoint <= high;
	});
}

describe('Recursive-typsnitten', () => {
	it('har samma 38 varianter som tidigare (alla vikter och kursiv)', () => {
		expect(faces).toHaveLength(38);
		const families = new Set(faces.map((face) => face.match(/font-family:\s*'([^']+)'/)?.[1]));
		expect(families).toEqual(new Set(['Recursive T', 'Recursive H']));
	});

	it('pekar bara på små woff2-filer som finns', () => {
		for (const face of faces) {
			const url = face.match(/url\('([^']+)'\)/)?.[1] ?? '';
			expect(url).toMatch(/\.woff2$/);
			const file = join(ROOT, 'src/lib/styles', url);
			expect(existsSync(file), url).toBe(true);
			expect(statSync(file).size, url).toBeLessThan(MAX_FILE_BYTES);
			const bodyRegular =
				face.includes("'Recursive T'") &&
				face.includes('font-weight: 400;') &&
				face.includes('font-style: normal;');
			// Brödtexten behåller optional (ingen omflödning/CLS), övriga swap
			expect(face).toContain(bodyRegular ? 'font-display: optional' : 'font-display: swap');
		}
	});

	it('har exakt en variant med optional: brödtextens Recursive T 400 rak', () => {
		const optional = faces.filter((face) => face.includes('font-display: optional'));
		expect(optional).toHaveLength(1);
		expect(optional[0]).toContain('RecursiveT-Regular.woff2');
	});

	it('täcker svenska och typografiska tecken', () => {
		const text = 'åäöÅÄÖéüÉ–—“”„’…•€→✓★';
		for (const face of faces) {
			const range = face.match(/unicode-range:\s*([^;]+);/)?.[1] ?? '';
			for (const char of text) {
				expect(rangesCover(range, char.codePointAt(0) ?? 0), `${char} saknas i ${range}`).toBe(true);
			}
		}
	});

	it('laddas via appens CSS och inte längre från static', () => {
		expect(readFileSync(join(ROOT, 'src/app.css'), 'utf8')).toContain("@import './lib/styles/recursive-fonts.css'");
		expect(readFileSync(join(ROOT, 'src/app.html'), 'utf8')).not.toContain('assets/recursive');
	});
});
