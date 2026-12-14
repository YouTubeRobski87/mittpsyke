import { getToolBySlug } from '../data/seo-architecture';
import { describe, expect, it } from 'vitest';
import {
	findInvalidContentDateOrder,
	getDisplayContentDates,
	getGuideBySlugs,
	getPillarLandingBySlug,
	guides,
	pillarLandingPages,
	type SeoLandingPage
} from './content';

describe('innehållsdatum', () => {
	it('does not invent a publication date when only an update date is known', () => {
		expect(getDisplayContentDates({ updatedAt: '2026-03-14' })).toEqual({
			publishedAt: undefined,
			updatedAt: '2026-03-14'
		});
	});

	it('flags updatedAt before publishedAt with a clear error', () => {
		expect(
			findInvalidContentDateOrder([
				{ title: 'Testguide', pillarSlug: 'angest', slug: 'test', publishedAt: '2026-03-21', updatedAt: '2026-03-14' }
			])
		).toEqual(['angest/test: updatedAt (2026-03-14) is earlier than publishedAt (2026-03-21)']);
	});

	it('has no guide or pillar page updated before publication', () => {
		const landingPages = Object.values(pillarLandingPages).filter(
			(page): page is SeoLandingPage => Boolean(page)
		);
		expect(findInvalidContentDateOrder([...guides, ...landingPages])).toEqual([]);
	});
});

describe('källstöd för nedstämdhet och depression', () => {
	it('visar de vårdnära källorna vid rätt avsnitt i depressionsöversikten', () => {
		const page = getPillarLandingBySlug('depression')!;
		expect(page.reviewStatus).toBe('unverified');
		expect(page.sections[0].links).toEqual(expect.arrayContaining([
			expect.objectContaining({ href: expect.stringMatching(/1177\.se\/.*\/depression\/$/) })
		]));
		expect(page.sections[1].links).toEqual(expect.arrayContaining([
			expect.objectContaining({ href: expect.stringMatching(/1177\.se\/.*\/nedstamdhet\/$/) })
		]));
		expect(page.sections[2].links).toEqual(expect.arrayContaining([
			expect.objectContaining({ href: expect.stringMatching(/socialstyrelsen\.se\/.*\/depression-och-angest\/$/) })
		]));
	});

	it('bevarar fyra frågor och skiljer bedömning, stöd och akut hjälp i fördjupningen', () => {
		const guide = getGuideBySlugs('depression', 'nedstamdhet')!;
		expect(guide.reviewStatus).toBe('unverified');
		expect(guide.faqs).toHaveLength(4);
		expect(guide.faqs[0].answer).toContain('bedömas i vården');
		expect(guide.faqs[3].answer).toContain('Vid akut fara, ring 112');
		expect(guide.content).toContain('https://stodlinjer.se');
		expect(guide.relatedArticles).toHaveLength(4);
	});
});

describe('Kontextuella vägar från stödguider', () => {
	it.each([
		['kbt', 'kbt-tekniker-hemma', 'tankefallor-kartlaggning'],
		['sovproblem', 'kan-inte-sova-stress', 'dagens-avslut-reflektion'],
		['depression', 'sma-steg-vid-nedstamdhet', 'daglig-reflektionsmall']
	])('länkar från %s/%s till en befintlig övning', (pillar, slug, tool) => {
		expect(getToolBySlug(tool)?.slug).toBe(tool);
		expect(getGuideBySlugs(pillar, slug)?.content).toContain('href="/ovningar/' + tool + '"');
	});

	it('erbjuder fri skrivstart även utan reflektionsmall', () => {
		expect(getGuideBySlugs('depression', 'sma-steg-vid-nedstamdhet')?.content).toContain('href="/skriv"');
	});
});
