import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { build } from 'vite';
import { expect, it } from 'vitest';

// Rampify skickar sidvisning vid popstate och engagemang vid pagehide och
// visibilitychange, med window.location.href. Vid bakåt in i sökningen är
// adressen redan /sok?q=<söktext> när händelserna kommer. Låtsasskriptet nedan
// lyssnar på samma händelser på samma sätt som tracker.js och skickar adressen.
const FAKE_TRACKER = `(function(){
	var s = document.currentScript;
	if (!s || !s.getAttribute('data-site-id')) return;
	function send(kind){ navigator.sendBeacon('https://www.rampify.dev/api/collect', JSON.stringify({ kind: kind, url: location.href })); }
	send('load');
	window.addEventListener('popstate', function(){ setTimeout(function(){ send('popstate'); }, 10); });
	window.addEventListener('pagehide', function(){ send('pagehide'); });
	document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'hidden') send('hidden'); });
})();`;

it('Rampify får aldrig söktexten när besökaren går bakåt in i /sok', async () => {
	const fixture = [
		"import { initializeAnalytics, trackPageView, needsTrackerFreeNavigation, installTrackerPrivacyBoundary } from '$lib/analytics';",
		"localStorage.setItem('cookie-consent', 'accepted');",
		'installTrackerPrivacyBoundary();',
		"window.needsNewDocument = () => needsTrackerFreeNavigation(new URL('/dashboard/reflektioner', location.href));",
		'await initializeAnalytics();',
		"if (location.pathname !== '/guider') trackPageView(new URL(location.href));",
		"window.__goPublic = () => { history.pushState({}, '', '/guider/stress'); trackPageView(new URL(location.href)); };"
	].join('\n');
	const modules: Record<string, string> = {
		'rampify-history-fixture': fixture,
		'$app/environment': 'export const browser = true, dev = false;',
		'$env/dynamic/public': "export const env = { PUBLIC_GA_MEASUREMENT_ID: 'G-SYNTHETIC' };"
	};
	const bundle = await build({
		configFile: false,
		logLevel: 'error',
		resolve: { alias: { '$lib': resolve('src/lib') } },
		plugins: [{
			name: 'rampify-history',
			resolveId: id => id.endsWith('rampify-history-fixture') ? '\0rampify-history-fixture' : Object.hasOwn(modules, id) ? '\0' + id : undefined,
			load: id => modules[id.slice(1)]
		}],
		build: { write: false, target: 'esnext', lib: { entry: 'rampify-history-fixture', formats: ['es'], fileName: 'fixture' } }
	});
	const output = Array.isArray(bundle) ? bundle[0] : bundle;
	if (!('output' in output)) throw new Error('Missing fixture bundle');
	const chunk = output.output.find(item => item.type === 'chunk');
	if (!chunk || chunk.type !== 'chunk') throw new Error('Missing fixture script');

	const browser = await chromium.launch({
		executablePath: process.env.CHROME_BIN ?? (process.platform === 'win32'
			? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome')
	});
	try {
		const context = await browser.newContext();
		const collected: string[] = [];
		let documentLoads = 0;
		let session = false;
		await context.route('**/*', route => {
			const request = route.request();
			const url = new URL(request.url());
			if (url.origin === 'https://mittpsyke.se' && url.pathname === '/fixture.js') {
				return route.fulfill({ contentType: 'application/javascript', body: chunk.code });
			}
			if (url.origin === 'https://mittpsyke.se') {
				documentLoads++;
				return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html' + (session ? ' data-private-session' : '') + '><title>t</title><script type="module" src="/fixture.js"></script>' });
			}
			if (url.hostname === 'www.rampify.dev' && url.pathname === '/tracker.js') {
				return route.fulfill({ contentType: 'application/javascript', body: FAKE_TRACKER });
			}
			if (url.hostname === 'www.rampify.dev') {
				collected.push(request.postData() ?? '');
				return route.fulfill({ status: 204, body: '' });
			}
			if (url.hostname === 'www.googletagmanager.com') {
				return route.fulfill({ contentType: 'application/javascript', body: '' });
			}
			return route.abort();
		});
		const page = await context.newPage();

		for (const path of ['/dashboard/reflektioner', '/framsteg', '/login', '/register', '/registrera',
			'/aterstall-losenord?code=test', '/auth/callback', '/dashboard/installningar',
			'/dagbok', '/guider?email=test', '/#access_token=test', '/chat', '/sok?q=test']) {
			await page.goto('https://mittpsyke.se' + path);
			await page.waitForFunction(() => '__goPublic' in window);
			expect(await page.locator('#mittpsyke-rampify, #mittpsyke-gtag').count()).toBe(0);
		}

		// Besöket börjar på sökningen: där laddas Rampify inte alls.
		await page.goto('https://mittpsyke.se/sok?q=hemlig-sokfras');
		await page.waitForFunction(() => 'goPublic' in window || '__goPublic' in window);
		expect(await page.evaluate(() => document.getElementById('mittpsyke-rampify'))).toBeNull();

		expect(await page.locator('#mittpsyke-gtag').count()).toBe(0);
		// Enbart GA4 har startat på den publika sidan.
		await page.goto('https://mittpsyke.se/guider');
		await page.waitForFunction(() => '__goPublic' in window);
		expect(await page.locator('#mittpsyke-gtag').count()).toBe(1);
		expect(await page.locator('#mittpsyke-rampify').count()).toBe(0);
		expect(await page.evaluate('window.needsNewDocument()')).toBe(true);
		await page.goto('https://mittpsyke.se/sok?q=hemlig-sokfras');
		await page.waitForFunction(() => '__goPublic' in window);
		// En publik sida inom appen laddar Rampify, som skickar sin sidvisning.
		await page.evaluate(() => (window as unknown as { __goPublic: () => void }).__goPublic());
		await expect.poll(() => collected.some(body => body.includes('/guider/stress'))).toBe(true);
		const loadsBeforeBack = documentLoads;

		// Bakåt: adressen blir /sok?q=… innan popstate. Sidan ska laddas om utan
		// att Rampify hinner skicka något.
		await page.evaluate(() => history.back());
		await expect.poll(() => documentLoads).toBeGreaterThan(loadsBeforeBack);
		await page.waitForFunction(() => '__goPublic' in window);
		await page.waitForTimeout(300);

		expect(page.url()).toBe('https://mittpsyke.se/sok?q=hemlig-sokfras');
		expect(await page.evaluate(() => document.getElementById('mittpsyke-rampify'))).toBeNull();
		expect(collected.join('\n')).not.toContain('hemlig-sokfras');
		expect(collected.join('\n')).not.toContain('/sok');

		// Även en redan öppen publik flik måste sluta mäta när servern
		// identifierar en session i ett annat dokument.
		await page.goto('https://mittpsyke.se/guider/stress');
		await page.waitForFunction(() => '__goPublic' in window);
		const scripts = '#mittpsyke-gtag, #mittpsyke-rampify';
		expect(await page.locator(scripts).count()).toBe(2);
		await context.addCookies([{ name: 'sb-test', value: 'test', url: page.url(), httpOnly: true }]);
		session = true;
		const signedIn = await context.newPage();
		await signedIn.goto(page.url());
		await signedIn.waitForFunction(() => '__goPublic' in window);
		expect(await signedIn.evaluate(() => document.cookie)).not.toContain('sb-test');
		expect(await signedIn.locator(scripts).count()).toBe(0);
		await page.waitForFunction(() => document.documentElement.hasAttribute('data-private-session') && '__goPublic' in window);
		expect(await page.locator(scripts).count()).toBe(0);
	} finally {
		await browser.close();
	}
}, 30000);
