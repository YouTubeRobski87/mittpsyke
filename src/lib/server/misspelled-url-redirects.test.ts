import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import {
	getMisspelledUrlRedirect,
	legacyBlogRedirects,
	mergedGuideRedirects,
	misspelledUrlRedirects
} from './legacy-redirects';

vi.mock('$env/dynamic/public', () => ({ env: {} }));

const { legacyPathRedirects, legacyPageRedirects } = await import('../../hooks.server');
const { GET: sitemapGet } = await import('../../routes/sitemap.xml/+server');

function requestEvent(pathname: string) {
	return { url: new URL(`http://localhost${pathname}`) } as never;
}

// Adresserna som Search Console rapporterade (Rampify-spec ba1b7276), exakt
// procentkodade som Google begärde dem.
const reportedPaths = [
	'/chatt-anonymt',
	'/blogg/nar-en-van-mar-daligt-vad-can-du-saga',
	'/guider/stress/hur-aterhamtar-man-man-mentalt',
	'/blogg/amne/oro-och-stress/angest-nar-man-lagga-sig',
	'/blogg/amne/oro-och-stress/vaknar-panik-pa-natten',
	'/blogg/amne/oro-och-stress/angest-nar-man-slagga-sig',
	'/blogg/vadd-sager-man-i-sorg',
	'/guider/stress/grounding-%C3%B6vning-vid-stress',
	'/blogg/amne/Psykv%C3%A5rden/samsjuklighetsreformen-vad-innebar-den',
	'/blogg/hjalp-mit-bostad-av-socialen',
	'/blogg/hjalp-med-bostad-of-socialen',
	'/blogg/amne/oro-och-stress/ar-du-hogkanslighet',
	'/guider/stress/grounding-ovning-vids-stress',
	'/blogg/skriva-av-samtal-kanslor',
	'/blogg/amne/oro-och-stress/angest-nar-man-skallagga-sig',
	'/blogg/hogkanslighet',
	'/blogg/amne/oro-och-stress/angest-nar-man-slags-sig',
	'/blogg/amne/oro-oro-och-stress/aterhamtning-efter-manga-intryck',
	'/blogg/amne/Psykv%C5%A5rden/samsjuklighetsreformen-vad-innebar-den-for-den',
	'/blogg/amne/sjalvkansla-sjalvbild/prestationsbaserad-sjalvkansla',
	'/blogg/amne/oro-och-stress/vaknar-du-med-panik-pa-natten',
	'/chatta-anonymt-borttaget',
	'/ovningar/tankef%C3%A4llor-kartlaggning',
	'/blogg/hjalp-med-bostad-av-soc',
	'/blogg/amne/sjalvkansla-och-sjalvbild/sjalvkritik-och-sjalvbild',
	'/blogg/amne/oro-stress/varfor-blir-man-overstimulerad',
	'/blogg/amne/oro-och-stress/angest-nar-man-skalaggia-sig',
	'/guider/sjalvkansla/jamfor-mig-varkna',
	'/blogg/amne/oro-och-stress/vaknar-panik-natten',
	'/blogg/amne/oro-och-stress/hjartklappning-pas-kvallen',
	'/blogg/amne/oro-och-stress/satta-granser-nar-daligt-samvete',
	'/blogg/hjalp-med-bostad-sv-socialen',
	'/guider/stress/varfor-orkar-ingenting',
	'/blogg/amne/sjalvkansla-och-sjalvbild/sjalvkansla-och-sjalvkritik',
	'/exponningar-ovningar-mot-angest'
];

describe('felstavade adresser från Search Console', () => {
	it('täcker alla 35 rapporterade adresser och inga andra', () => {
		expect(reportedPaths).toHaveLength(35);
		expect(new Set(reportedPaths.map((path) => decodeURIComponent(path)))).toEqual(
			new Set(Object.keys(misspelledUrlRedirects))
		);
	});

	it.each(reportedPaths)('%s svarar 301 via hooken utan att nå sidan', async (path) => {
		const resolve = vi.fn(async () => new Response('unused'));
		await expect(
			legacyPathRedirects({ event: requestEvent(path), resolve } as never)
		).rejects.toMatchObject({ status: 301, location: getMisspelledUrlRedirect(path) });
		expect(resolve).not.toHaveBeenCalled();
	});

	it('matchar oavsett procentkodning, gemener i kodningen och avslutande snedstreck', () => {
		const target = '/ovningar/tankefallor-kartlaggning';
		expect(getMisspelledUrlRedirect('/ovningar/tankef%C3%A4llor-kartlaggning')).toBe(target);
		expect(getMisspelledUrlRedirect('/ovningar/tankef%c3%a4llor-kartlaggning')).toBe(target);
		expect(getMisspelledUrlRedirect('/ovningar/tankefällor-kartlaggning')).toBe(target);
		expect(getMisspelledUrlRedirect('/%E0%A4%A')).toBeNull();
	});

	it('bildar inga kedjor med de andra omdirigeringskartorna', () => {
		const otherSources = new Set([
			...Object.keys(legacyBlogRedirects),
			...Object.keys(mergedGuideRedirects),
			...Object.keys(legacyPageRedirects),
			...Object.keys(misspelledUrlRedirects)
		]);
		for (const target of Object.values(misspelledUrlRedirects)) {
			expect(otherSources.has(decodeURIComponent(target)), target).toBe(false);
			expect(otherSources.has(target), target).toBe(false);
		}
	});

	it('pekar bara på sidor som sitemapen annonserar som indexerbara', async () => {
		const response = await sitemapGet({} as never);
		const doc = new JSDOM(await response.text(), { contentType: 'application/xml' }).window.document;
		const paths = new Set(
			[...doc.querySelectorAll('url > loc')].map((loc) => new URL(loc.textContent!).pathname)
		);
		for (const [source, target] of Object.entries(misspelledUrlRedirects)) {
			expect(paths.has(target), `${source} -> ${target}`).toBe(true);
		}
	}, 30_000);
});
