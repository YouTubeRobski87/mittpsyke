import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';
import { chromium, type Browser } from 'playwright-core';
import { createServer } from 'vite';
import { expect, it } from 'vitest';

const sharingPages = [
	'/anonyma-berattelser',
	'/ansvar',
	'/ansvarsfull-ai',
	'/feedback',
	'/for-organisationer',
	'/integritet',
	'/om-skaparen',
	'/redaktionell-metod',
	'/sa-hanterar-chatten-kriser',
	'/tillganglighet',
	'/4-7-8-andning-ovning',
	'/andningsovningar-mot-angest',
	'/anonym-dagbok-online',
	'/digital-dagbok-for-maende',
	'/exponering-ovningar-mot-angest',
	'/guider/anonym-dagbok-online',
	'/guider/dagbok-och-reflektion',
	'/hjalp-vid-angest-online',
	'/humorsparning',
	'/journalforing',
	'/samtalsstod-utan-vantetid/samtalsstod-vid-trauma'
];

const pages = [
	'/', '/guider', '/guider/angest', '/guider/angest/angest-pa-kvallen',
	'/blogg', '/blogg/anonym-dagbok-online',
	'/blogg/amne/medicin-och-halsa/adhd-lakemedel-och-dodlighet',
	'/anonym-dagbok-online', '/dagbok', '/skriv', '/journalforing', '/ovningar', '/psykiskt-stod-online',
	'/kontakt', '/chat', '/chat/angest', '/guider', '/login', '/',
	'/share?streak=3', '/qr', '/guider'
];

const privatePages = ['/dagbok/checkin', '/dashboard/installningar', '/dashboard/kvallsstugan'];

const robots: Record<string, string> = {
	'/chat': 'noindex, follow',
	'/chat/angest': 'noindex, follow',
	'/login': 'noindex, nofollow',
	'/dagbok/checkin': 'noindex, nofollow',
	'/dashboard/installningar': 'noindex, nofollow',
	'/dashboard/kvallsstugan': 'noindex, nofollow',
	'/share?streak=3': 'noindex',
	'/qr': 'noindex, nofollow'
};

function metadata(doc: Document) {
	const entries: Record<string, string[]> = {};
	for (const node of doc.head.querySelectorAll('title, link[rel="canonical"], meta, script[type="application/ld+json"]')) {
		const key = node.getAttribute('name') ?? node.getAttribute('property') ?? node.localName;
		if (!/^(?:title|link|description|robots|script|og:.+|twitter:.+)$/.test(key)) continue;
		(entries[key] ??= []).push(node.getAttribute('content') ?? node.getAttribute('href') ?? node.textContent ?? '');
	}
	return entries;
}

it('keeps one owner for each singleton field in SSR and during client navigation', async () => {
	const profile = await mkdtemp(join(tmpdir(), 'mittpsyke-metadata-'));
	const vite = await createServer({
		envDir: profile,
		cacheDir: join(profile, 'vite-cache'),
		logLevel: 'error',
		server: { host: '127.0.0.1', port: 0, hmr: false },
		// Discover dependencies before navigation so Vite does not reload the document.
		optimizeDeps: { entries: ['src/routes/**/*.svelte'] },
		plugins: [{
			name: 'metadata-auth-fixture',
			enforce: 'pre',
			resolveId(id) {
				if (id === 'virtual:metadata-auth') return '\0metadata-auth';
			},
			load(id) {
				if (id !== '\0metadata-auth') return;
				return `
					const user = { id: 'metadata-fixture', email: 'metadata@example.test', user_metadata: {} };
					function client(signedIn) {
						const session = signedIn ? { user } : null;
						const query = new Proxy({}, { get: (_, key) => key === 'then'
							? (next) => Promise.resolve({ data: [], count: 0, error: null }).then(next)
							: () => query });
						return {
							auth: {
								getUser: async () => ({ data: { user: session?.user ?? null }, error: null }),
								getSession: async () => ({ data: { session }, error: null }),
								onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
							},
							from: () => query
						};
					}
					export const createServerClient = (_, __, options) =>
						client(options.cookies.getAll().some(cookie => cookie.name === 'metadata-fixture'));
					export const supabase = client(typeof document !== 'undefined' && document.cookie.includes('metadata-fixture='));
				`;
			},
			transform(code, id) {
				const path = id.replaceAll('\\', '/');
				if (path.endsWith('/src/hooks.server.ts')) return code.replace("'@supabase/ssr'", "'virtual:metadata-auth'");
				if (path.endsWith('/src/lib/supabase.ts')) return "export { supabase } from 'virtual:metadata-auth';";
			}
		}]
	});
	let browser: Browser | undefined;
	try {
		await vite.listen();
		const address = vite.httpServer?.address();
		if (!address || typeof address === 'string') throw new Error('Missing local server');
		const base = 'http://127.0.0.1:' + address.port;
		const sitemap = await fetch(base + '/sitemap.xml');
		expect(sitemap.status).toBe(200);
		const xml = new JSDOM(await sitemap.text(), { contentType: 'application/xml' });
		const paths = [...xml.window.document.querySelectorAll('url > loc')].map((loc) => new URL(loc.textContent!).pathname);
		xml.window.close();
		expect(new Set(paths).size).toBe(paths.length);
		// Exercise other instances of the same dynamic page components using the current catalog.
		const staticGuidePaths = new Set(['/guider/anonym-dagbok-online', '/guider/dagbok-och-reflektion']);
		const siblingRoutes = [/^\/guider\/[^/]+$/, /^\/guider\/angest\/[^/]+$/, /^\/ovningar\/[^/]+$/].map((family) => {
			const path = paths.find((path) => family.test(path) && !pages.includes(path) && !staticGuidePaths.has(path));
			expect(path, String(family)).toBeDefined();
			return path!;
		});
		const journey = [...pages, ...sharingPages, ...siblingRoutes, '/chat', '/'];
		const snapshots = new Map<string, ReturnType<typeof metadata>>();
		for (const path of new Set([...journey, ...privatePages])) {
			const response = await fetch(base + path, {
				redirect: 'manual',
				headers: privatePages.includes(path) ? { cookie: 'metadata-fixture=yes' } : {}
			});
			expect(response.status, path).toBe(200);
			const dom = new JSDOM(await response.text(), { virtualConsole: new VirtualConsole() });
			const fields = metadata(dom.window.document);
			const placeholder = dom.window.document.head.querySelector('[data-deduped-description]');
			dom.window.close();
			for (const key of ['title', 'description', 'og:title', 'og:description', 'og:type', 'og:url',
				'og:site_name', 'og:image', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) {
				expect(fields[key], path + ' ' + key).toHaveLength(1);
				expect(fields[key][0], path + ' ' + key).toBeTruthy();
			}
			expect(placeholder, path).toBeNull();
			if (path === '/dashboard/kvallsstugan') expect(fields.title).toEqual(['Kvällstugan – MittPsyke']);
			expect(fields.robots ?? [], path).toEqual(robots[path] ? [robots[path]] : (path.startsWith('/guider') && !staticGuidePaths.has(path)) || path.startsWith('/ovningar/') ||
				['/ovningar', '/psykiskt-stod-online'].includes(path) ? ['index, follow'] : []);
			expect(fields.link ?? [], path).toEqual(['https://mittpsyke.se' + path.split('?')[0]]);
			// Sajtens noder ligger i ett gemensamt @graph; plocka ut dem som egna block.
			const structuredData = fields.script.flatMap((item) => {
				const parsed = JSON.parse(item);
				return Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
			});
			const types = structuredData.map((item) => item['@type']);
			expect(types, path).toContain('Organization');
			expect(types.filter((type) => type === 'WebSite'), path).toHaveLength(path === '/' ? 1 : 0);
			expect(fields['twitter:image'], path).toEqual(fields['og:image']);
			if (fields['og:type'][0] === 'article') {
				const article = structuredData.find((item) => item['@type'] === 'BlogPosting');
				expect(article, path).toBeDefined();
				expect(fields['og:image'], path).toEqual([article.image]);
			}
			if (path === '/skriv') {
				for (const key of ['title', 'og:title', 'twitter:title']) {
					expect(fields[key], key).toEqual(['Skriv lokalt eller chatta med AI | MittPsyke']);
				}
			}
			if (sharingPages.includes(path)) {
				expect(fields.robots ?? [], path).toEqual([]);
				expect(fields['twitter:title'], path).toEqual(fields['og:title']);
				expect(fields['og:title'], path).not.toContain('MittPsyke – Psykiskt stöd online');
				for (const key of ['og:description', 'twitter:description']) {
					expect(fields[key][0], path).not.toContain('Digitalt stöd för att skriva, reflektera och se mönster över tid.');
				}
			}
			if (path.startsWith('/chat')) {
				expect(fields['twitter:title']).toEqual(fields['og:title']);
				expect(fields['twitter:description']).toEqual(fields['og:description']);
				expect(fields['og:title']).toEqual(fields.title);
			}
			snapshots.set(path, fields);
		}

		const executable = process.env.CHROME_BIN ?? (process.platform === 'win32'
			? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome');
		browser = await chromium.launch({
			executablePath: executable,
			args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']
		});
		const context = await browser.newContext();

		const page = await context.newPage();
		const hydrationIssues: string[] = [];
		const recordHydrationIssue = (message: string) => {
			if (/hydration[_ ](?:mismatch|failed)|error while hydrating/i.test(message)) {
				hydrationIssues.push(message);
			}
		};
		page.on('console', (message) => recordHydrationIssue(message.text()));
		page.on('pageerror', (error) => recordHydrationIssue(error.message));

		async function verify(path: string) {
			await page.waitForURL(base + path, { timeout: 15000 });
			await expect.poll(() => page.evaluate('(' + metadata.toString() + ')(document)'), { timeout: 10000 })
				.toEqual(snapshots.get(path));
		}

		async function navigate(path: string, documentStart: number) {
			const link = page.getByRole('link', { name: 'F5 testlänk', exact: true });
			await page.evaluate((href) => {
				const anchor = document.createElement('a');
				anchor.href = href;
				anchor.textContent = 'F5 testlänk';
				anchor.style.cssText = 'position:fixed;left:8px;top:8px;z-index:2147483647';
				document.body.append(anchor);
			}, path);
			await link.click();
			await verify(path);
			await expect(page.evaluate(() => performance.timeOrigin), path).resolves.toBe(documentStart);
			await link.evaluate((element) => element.remove());
		}

		await page.goto(base + pages[0]);
		await page.waitForFunction(() => document.documentElement.hasAttribute('data-smooth-scroll'), undefined, { timeout: 25000 });
		await verify(pages[0]);
		const documentStart = await page.evaluate(() => performance.timeOrigin);
		for (const path of journey.slice(1)) await navigate(path, documentStart);

		await context.addCookies([{ name: 'metadata-fixture', value: 'yes', url: base }]);
		await page.goto(base + '/dagbok/checkin');
		await page.waitForFunction(() => document.documentElement.hasAttribute('data-smooth-scroll'), undefined, { timeout: 25000 });
		await verify('/dagbok/checkin');
		const privateDocumentStart = await page.evaluate(() => performance.timeOrigin);
		for (const path of privatePages.slice(1)) await navigate(path, privateDocumentStart);
		await navigate('/kontakt', privateDocumentStart);
		await navigate('/dagbok/checkin', privateDocumentStart);
		expect(hydrationIssues).toEqual([]);
	} finally {
		await browser?.close();
		await vite.close();
		await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
	}
}, 180000);
