import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Läs vidare-länkarna pekar på samma route. Med onMount räknades bara den
// första artikeln när man klickade vidare. Sändningen och samtycket
// verifieras i webbläsare; här säkras att anropet körs om per artikel.
const source = readFileSync(fileURLToPath(new URL('./+page.svelte', import.meta.url)), 'utf8');

describe('/blogg/[slug] article_view', () => {
	it('skickar article_view med artikelns slug', () => {
		expect(source).toMatch(/article_slug: article\.slug, category: 'blogg'/);
	});

	it('spårar i en effekt som bara beror på artikeln, inte i onMount', () => {
		expect(source).not.toMatch(/onMount\(/);
		expect(source).toMatch(/\$effect\(\(\) => \{[\s\S]*?untrack\(\(\) => trackArticleView\(params\)\)/);
	});
});
