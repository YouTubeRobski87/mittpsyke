import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// GA4-granskningen 2026-11-28 (M-02): ämnessidornas artiklar skickade
// page_view men aldrig article_view. Sändningen och samtyckeskontrollen
// verifieras i webbläsare; här säkras att anropet finns kvar och körs om
// när man klickar vidare till en annan artikel i samma route.
const source = readFileSync(fileURLToPath(new URL('./+page.svelte', import.meta.url)), 'utf8');

describe('/blogg/amne/[collection]/[slug] article_view', () => {
	it('skickar article_view med artikelns slug och ämne', () => {
		expect(source).toMatch(/import \{ trackArticleView \} from '\$lib\/analytics'/);
		expect(source).toMatch(/article_slug: article\.slug/);
		expect(source).toMatch(/category: article\.collection/);
	});

	it('spårar i en effekt som bara beror på artikeln, inte i onMount', () => {
		expect(source).not.toMatch(/onMount\(/);
		expect(source).toMatch(/\$effect\(\(\) => \{[\s\S]*?untrack\(\(\) => trackArticleView\(params\)\)/);
	});
});
