import { resolve } from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright-core';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Låtsasskriptet gör samma sak som tracker.js från rampify.dev (läst
// 2026-12-18): sidvisning vid laddning, engagemang när sidan döljs, och
// trackConversion som skickar sessionen, sidans adress, etiketten och ett id.
// Det tar över window.rampify och spelar upp stubbens kö i ordning.
const FAKE_TRACKER = `(function(){
	var s = document.currentScript;
	if (!s || !s.getAttribute('data-site-id')) return;
	function post(body){ navigator.sendBeacon('https://www.rampify.dev/api/collect', JSON.stringify(body)); }
	post({ kind: 'pageview', url: location.href, title: document.title });
	document.addEventListener('visibilitychange', function(){
		if (document.visibilityState === 'hidden') post({ kind: 'engagement', url: location.href });
	});
	var api = window.rampify || {};
	api.trackConversion = function(opts){
		post({ kind: 'conversion', url: location.href, event_type: 'form_submit', label: (opts && opts.label) || null, cid: 'c1' });
	};
	api.ready = function(cb){ cb(api); };
	window.rampify = api;
	var queued = api.q;
	if (queued) {
		api.q = { push: function(c){ api[c[0]].apply(api, c[1]); } };
		for (var i = 0; i < queued.length; i++) api[queued[i][0]].apply(api, queued[i][1]);
	}
})();`;

type Collected = { kind: string; url: string; label?: string | null; [key: string]: unknown };

let chunkCode = '';
let browser: Awaited<ReturnType<typeof chromium.launch>>;

beforeAll(async () => {
	const fixture = [
		"import { trackRampifyConversion, trackPageView, disableAnalytics, installTrackerPrivacyBoundary, isTrackerLoaded } from '$lib/analytics';",
		'installTrackerPrivacyBoundary();',
		'window.__signup = () => trackRampifyConversion("signup");',
		'window.__pageView = () => trackPageView(new URL(location.href));',
		'window.__withdraw = () => { localStorage.setItem("cookie-consent", "declined"); disableAnalytics(); };',
		'window.__isTrackerLoaded = () => isTrackerLoaded();',
		'window.__ready = true;'
	].join('\n');
	const modules: Record<string, string> = {
		'rampify-conversion-fixture': fixture,
		'$app/environment': 'export const browser = true, dev = false;',
		'$env/dynamic/public': "export const env = { PUBLIC_GA_MEASUREMENT_ID: 'G-SYNTHETIC' };"
	};
	const bundle = await build({
		configFile: false,
		logLevel: 'error',
		resolve: { alias: { '$lib': resolve('src/lib') } },
		plugins: [{
			name: 'rampify-conversion',
			resolveId: id => id.endsWith('rampify-conversion-fixture') ? '\0rampify-conversion-fixture' : Object.hasOwn(modules, id) ? '\0' + id : undefined,
			load: id => modules[id.slice(1)]
		}],
		build: { write: false, target: 'esnext', lib: { entry: 'rampify-conversion-fixture', formats: ['es'], fileName: 'fixture' } }
	});
	const output = Array.isArray(bundle) ? bundle[0] : bundle;
	if (!('output' in output)) throw new Error('Missing fixture bundle');
	const chunk = output.output.find(item => item.type === 'chunk');
	if (!chunk || chunk.type !== 'chunk') throw new Error('Missing fixture script');
	chunkCode = chunk.code;

	browser = await chromium.launch({
		executablePath: process.env.CHROME_BIN ?? (process.platform === 'win32'
			? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome')
	});
}, 60000);

afterAll(async () => {
	await browser?.close();
});

/**
 * Öppnar en sida med fixturen. Med holdTracker svarar tracker.js först när
 * releaseTracker anropas, som när skriptet ännu inte hunnit laddas.
 */
async function open(path: string, consent: 'accepted' | 'declined' | null, holdTracker = false) {
	const context: BrowserContext = await browser.newContext();
	const collected: Collected[] = [];
	const trackerRequests: string[] = [];
	let releaseTracker: () => void = () => {};
	const trackerReleased = new Promise<void>(done => { releaseTracker = done; });

	if (consent) {
		await context.addInitScript(value => localStorage.setItem('cookie-consent', value), consent);
	}
	await context.route('**/*', async route => {
		const request = route.request();
		const url = new URL(request.url());
		if (url.origin === 'https://mittpsyke.se' && url.pathname === '/fixture.js') {
			return route.fulfill({ contentType: 'application/javascript', body: chunkCode });
		}
		if (url.origin === 'https://mittpsyke.se') {
			return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Kvällstugan – MittPsyke</title><script type="module" src="/fixture.js"></script>' });
		}
		if (url.hostname === 'www.rampify.dev' && url.pathname === '/tracker.js') {
			trackerRequests.push(url.href);
			if (holdTracker) await trackerReleased;
			return route.fulfill({ contentType: 'application/javascript', body: FAKE_TRACKER });
		}
		if (url.hostname === 'www.rampify.dev') {
			collected.push(JSON.parse(request.postData() ?? '{}') as Collected);
			return route.fulfill({ status: 204, body: '' });
		}
		if (url.hostname === 'www.googletagmanager.com') {
			return route.fulfill({ contentType: 'application/javascript', body: '' });
		}
		return route.abort();
	});
	const page: Page = await context.newPage();
	await page.goto(`https://mittpsyke.se${path}`);
	await page.waitForFunction(() => '__ready' in window);
	return { context, page, collected, trackerRequests, releaseTracker };
}

const call = (page: Page, name: '__signup' | '__pageView' | '__withdraw') =>
	page.evaluate(fn => (window as unknown as Record<string, () => void>)[fn](), name);

describe('Rampifys signup-konvertering', () => {
	it('skickar ingenting och köar ingenting utan analyssamtycke', async () => {
		for (const consent of [null, 'declined'] as const) {
			const { context, page, collected, trackerRequests } = await open('/dashboard/kvallsstugan', consent);
			await call(page, '__signup');
			await page.waitForTimeout(300);

			expect(await page.evaluate(() => 'rampify' in window)).toBe(false);
			expect(await page.evaluate(() => document.getElementById('mittpsyke-rampify'))).toBeNull();
			expect(trackerRequests).toEqual([]);
			expect(collected).toEqual([]);
			await context.close();
		}
	}, 30000);

	it('skickar en konvertering med bara etiketten när samtycke finns', async () => {
		const { context, page, collected } = await open('/dashboard/kvallsstugan', 'accepted');
		await call(page, '__signup');

		await expect.poll(() => collected.filter(body => body.kind === 'conversion').length).toBe(1);
		const conversion = collected.find(body => body.kind === 'conversion');
		expect(conversion).toEqual({
			kind: 'conversion',
			url: 'https://mittpsyke.se/dashboard/kvallsstugan',
			event_type: 'form_submit',
			label: 'signup',
			cid: 'c1'
		});
		// Skriptet laddas en gång även när sidvisningen följer direkt efter.
		await call(page, '__pageView');
		await page.waitForTimeout(200);
		expect(await page.evaluate(() => document.querySelectorAll('#mittpsyke-rampify').length)).toBe(1);
		expect(collected.filter(body => body.kind === 'conversion')).toHaveLength(1);
		await context.close();
	}, 30000);

	it('laddar aldrig Rampify och skickar ingenting från en känslig sida', async () => {
		for (const path of ['/chat/angest', '/sok?q=hemlig-sokfras', '/qr?src=affisch']) {
			const { context, page, collected, trackerRequests } = await open(path, 'accepted');
			await call(page, '__signup');
			await call(page, '__pageView');
			await page.waitForTimeout(300);

			expect(await page.evaluate(() => 'rampify' in window)).toBe(false);
			expect(trackerRequests).toEqual([]);
			expect(collected).toEqual([]);
			await context.close();
		}
	}, 30000);

	it('en köad konvertering skickas aldrig om samtycket återkallas innan skriptet laddats', async () => {
		const { context, page, collected, releaseTracker } = await open('/dashboard/kvallsstugan', 'accepted', true);
		await call(page, '__signup');
		expect(await page.evaluate(() => (window as unknown as { rampify: { q: unknown[] } }).rampify.q.length)).toBe(1);

		await call(page, '__withdraw');
		expect(await page.evaluate(() => (window as unknown as { rampify: { q: unknown[] } }).rampify.q.length)).toBe(0);

		releaseTracker();
		await page.waitForTimeout(500);
		expect(collected.filter(body => body.kind === 'conversion')).toEqual([]);
		await context.close();
	}, 30000);

	it('ett skript som redan körs får inte skicka engagemang efter återkallat samtycke', async () => {
		const { context, page, collected } = await open('/dashboard/kvallsstugan', 'accepted');
		await call(page, '__pageView');
		await expect.poll(() => collected.some(body => body.kind === 'pageview')).toBe(true);

		await call(page, '__withdraw');
		await page.evaluate(() => {
			Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
			document.dispatchEvent(new Event('visibilitychange'));
		});
		await page.waitForTimeout(300);

		expect(collected.filter(body => body.kind === 'engagement')).toEqual([]);
		expect(await page.evaluate(() => (window as unknown as { __isTrackerLoaded: () => boolean }).__isTrackerLoaded())).toBe(true);
		await context.close();
	}, 30000);
});
