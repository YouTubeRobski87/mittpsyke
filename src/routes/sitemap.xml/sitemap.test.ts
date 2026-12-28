import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { getPublishedArticles, validateArticleFiles } from '$lib/server/article-content';
import { replaceRedirectedSitemapPath } from '$lib/server/sitemap-redirects';
import { legacyBlogRedirects } from '$lib/server/legacy-redirects';
import manifest from '../../../docs/audits/soro-migration-manifest-2026-12-04.json';
import { GET } from './+server';

const catalog = vi.hoisted(() => ({ validate: vi.fn() }));
vi.mock('$lib/server/article-content', async (original) => {
	const actual = await original<typeof import('$lib/server/article-content')>();
	return { ...actual, validateArticleFiles: () => catalog.validate() ?? actual.validateArticleFiles() };
});

describe('sitemap.xml', () => {
	it('bygger giltig XML med samtliga publika artiklar och utan legacy, privata sidor eller utkast', async () => {
		const remote = vi.fn();
		const response = await GET({ fetch: remote } as never);
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toContain('application/xml');
		const doc = new JSDOM(await response.text(), { contentType: 'application/xml' }).window.document;
		expect(doc.documentElement.namespaceURI).toBe('http://www.sitemaps.org/schemas/sitemap/0.9');
		const urls = [...doc.querySelectorAll('url > loc')].map((loc) => new URL(loc.textContent!));
		const paths = urls.map((url) => url.pathname);
		expect(remote).not.toHaveBeenCalled();
		expect(urls.every((url) => url.origin === 'https://mittpsyke.se')).toBe(true);
		expect(new Set(paths).size).toBe(paths.length);
		const locations = new Set(paths);
		expect(getPublishedArticles().map(({ url }) => new URL(url, urls[0]).pathname).filter((path) => !locations.has(path))).toEqual([]);
		for (const [source, target] of Object.entries(legacyBlogRedirects)) {
			expect(replaceRedirectedSitemapPath(source)).toBe(target);
			expect(paths).not.toContain(new URL(source, urls[0]).pathname);
		}
		// Indexerbara kontaktsidor ska finnas i sitemap.
		expect(paths).toEqual(expect.arrayContaining(['/kontakt', '/kontakt-och-villkor']));
		expect(paths).not.toContain('/blogg/ta-forsta-hjalpsamma-steget-i-lugn-takt');
		expect(paths.some((path) => /^\/(login|register|dashboard|portal|api|sok)(\/|$)/.test(path))).toBe(false);
	}, 60000);
	it('har bara giltiga lastmod-datum och utelämnar dem hellre än att gissa', async () => {
		const response = await GET({} as never);
		const doc = new JSDOM(await response.text(), { contentType: 'application/xml' }).window.document;
		const today = new Date().toISOString().slice(0, 10);
		const entries = [...doc.querySelectorAll('url')];
		expect(entries.length).toBeGreaterThan(100);
		for (const entry of entries) {
			const nodes = entry.querySelectorAll('lastmod');
			expect(nodes.length).toBeLessThanOrEqual(1);
			if (nodes.length === 1) {
				const value = nodes[0].textContent!;
				expect(value, entry.querySelector('loc')!.textContent!).toMatch(/^\d{4}-\d{2}-\d{2}$/);
				expect(value <= today).toBe(true);
			}
		}
		// Hårdkodade datum utan koppling till innehållet får inte komma tillbaka.
		const blogTopics = entries.filter((entry) => /\/blogg\/amne\/[^/]+$/.test(entry.querySelector('loc')!.textContent!));
		expect(blogTopics.length).toBeGreaterThan(0);
		expect(blogTopics.every((entry) => entry.querySelector('lastmod') === null)).toBe(true);
	}, 60000);
	it('svarar 503 och no-store när en godkänd artikel saknas i den lokala katalogen', async () => {
		const expected = manifest.records.find((row) => row.outcome === 'published')!;
		catalog.validate.mockReturnValueOnce(validateArticleFiles().filter((file) => !file.path.endsWith(expected.file!)));
		const response = await GET({} as never);
		expect(response.status).toBe(503);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(await response.text()).not.toContain('<urlset');
	});
});
