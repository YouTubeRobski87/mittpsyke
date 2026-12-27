import { describe, expect, it } from 'vitest';
import { load as loadBlogArticle } from './[slug]/+page.server';
import { load as loadTopicArticle } from './amne/[collection]/[slug]/+page.server';
import { tools } from '$lib/data/seo-architecture';

// Sökresultatets titel och beskrivning får skilja sig från sidans rubrik och ingress.
type Loaded = { title: string; description: string; article: { title: string; excerpt?: string; description?: string } };

describe('separata sökresultatstexter', () => {
	it('artikel med bevarad bloggadress: ny söktitel, oförändrad rubrik', () => {
		const data = loadBlogArticle({ params: { slug: 'vad-sager-man-i-sorg' } } as never) as unknown as Loaded;
		expect(data.title).toBe('Vad säger man till någon som förlorat en närstående?');
		expect(data.description).toMatch(/^Exempel på vad du kan säga eller skriva till någon som har förlorat/);
		expect(data.article.title).toBe('Vad säger man till någon i sorg? Exempel på ord och sms');
		expect(data.article.excerpt).toMatch(/^Hitta exempel på vad du kan säga/);
	});

	it('artikel under ämne: ny söktitel, oförändrad rubrik och ingress', () => {
		const data = loadTopicArticle({
			params: { collection: 'oro-och-stress', slug: 'varfor-blir-man-overstimulerad' }
		} as never) as unknown as Loaded;
		expect(data.title).toBe('Överstimulerad: vad det betyder och hur du varvar ner');
		expect(data.article.title).toBe('Överstimulerad – vad betyder det och varför händer det?');
		expect(data.article.description).toMatch(/^Känn igen tecknen på att du är överstimulerad/);
	});

	it('artikel utan söktitel behåller sin vanliga titel', () => {
		const data = loadBlogArticle({ params: { slug: 'chatta-anonymt-utan-konto' } } as never) as unknown as Loaded;
		expect(data.title).toBe('Chatta anonymt utan konto – vad du bör tänka på');
	});

	it('övningen har egen söktitel men samma rubrik', () => {
		const tool = tools.find((item) => item.slug === 'grounding-5-4-3-2-1');
		expect(tool?.title).toBe('Grounding 5-4-3-2-1');
		expect(tool?.seoTitle).toBe('Grounding 5-4-3-2-1 – övningen steg för steg | MittPsyke');
	});

});
