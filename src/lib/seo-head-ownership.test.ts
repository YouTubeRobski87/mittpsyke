import { describe, expect, it } from 'vitest';
import { getPageHeadOwnership } from './seo-head-ownership';

const pages = import.meta.glob<string>('/src/routes/**/+page.svelte', {
	eager: true, import: 'default', query: '?raw'
});
const components = import.meta.glob<string>('/src/lib/components/{ChatPage,SocialText,SeoHead,SeoSupportPage,landing/AnxietyLandingPage}.svelte', {
	eager: true, import: 'default', query: '?raw'
});

function ownedFields(source: string): Set<string> {
	const fields = new Set<string>();
	for (const match of source.matchAll(/<svelte:head>([\s\S]*?)<\/svelte:head>/g)) {
		if (/<title\b/.test(match[1])) fields.add('title');
		for (const tag of match[1].matchAll(/<meta\s+(?:name|property)="([^"]+)"/g)) fields.add(tag[1]);
	}
	for (const [file, component] of Object.entries(components)) {
		const name = file.split('/').at(-1)!.replace('.svelte', '');
		if (new RegExp(`<${name}(?:\\s|/|>)`).test(source)) {
			for (const field of ownedFields(component)) fields.add(field);
		}
	}
	return fields;
}

describe('page head ownership', () => {
	it('keeps the root fallback complementary to the head blocks used by every page template', () => {
		for (const [file, source] of Object.entries(pages)) {
			const route = file.slice('/src/routes'.length).replace(/\/\+page\.svelte$/, '') || '/';
			const fields = ownedFields(source);
			const actual = getPageHeadOwnership(route);
			expect(actual, route).toMatchObject({
				title: fields.has('title'),
				description: fields.has('description'),
				ogText: fields.has('og:title'),
				ogType: fields.has('og:type'),
				ogUrl: fields.has('og:url'),
				twitterCard: fields.has('twitter:card'),
				twitterText: fields.has('twitter:title')
			});
			expect(actual.ogText, route).toBe(fields.has('og:description'));
			expect(actual.twitterText, route).toBe(fields.has('twitter:description'));
		}
	});

	it.each(['/new-page', '/new-section/[slug]', '/new-section/[...path]'])(
		'leaves fallback metadata to the root layout for %s',
		(route) => {
			expect(getPageHeadOwnership(route)).toEqual({
				title: false,
				description: false,
				ogText: false,
				ogType: false,
				ogUrl: false,
				twitterCard: false,
				twitterText: false,
				robots: false
			});
		}
	);
});
