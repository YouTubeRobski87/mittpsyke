import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { build } from 'vite';
import { expect, it } from 'vitest';

it('queues only allowed QR sources and drops URL-encoded campaign markers', async () => {
	const fixture = [
		"import { initializeAnalytics, trackPageView, trackQrLandingView, trackQrCtaPrimaryClick, trackQrCtaSecondaryClick } from '$lib/analytics';",
		"localStorage.setItem('cookie-consent', 'accepted');",
		"const url = new URL(location.href);",
		"const src = new URLSearchParams(window.name || url.search).get('src');",
		"await initializeAnalytics();",
		"if (url.pathname === '/qr') trackPageView(url);",
		"trackQrLandingView(src);",
		"trackQrCtaPrimaryClick(src);",
		"trackQrCtaSecondaryClick(src);"
	].join('\n');
	const modules: Record<string, string> = {
		'f7a-qr-fixture': fixture,
		'$app/environment': 'export const browser = true, dev = false;',
		'$env/dynamic/public': "export const env = { PUBLIC_GA_MEASUREMENT_ID: 'G-SYNTHETIC' };"
	};
	const bundle = await build({
		configFile: false,
		logLevel: 'error',
		resolve: { alias: { '$lib': resolve('src/lib') } },
		plugins: [{
			name: 'f7a-qr',
			resolveId: id => id.endsWith('f7a-qr-fixture') ? '\0f7a-qr-fixture' : Object.hasOwn(modules, id) ? '\0' + id : undefined,
			load: id => modules[id.slice(1)]
		}],
		build: { write: false, target: 'esnext', lib: { entry: 'f7a-qr-fixture', formats: ['es'], fileName: 'fixture' } }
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
		const intercepted: string[] = [];
		await context.route('**/*', route => {
			const url = new URL(route.request().url());
			if (url.origin === 'https://mittpsyke.se' && ['/qr', '/guider'].includes(url.pathname)) {
				return route.fulfill({ contentType: 'text/html', body: '<!doctype html><script type="module" src="/fixture.js"></script>' });
			}
			if (url.origin === 'https://mittpsyke.se' && url.pathname === '/fixture.js') {
				return route.fulfill({ contentType: 'application/javascript', body: chunk.code });
			}
			intercepted.push(url.hostname);
			if (url.hostname === 'www.googletagmanager.com' && url.pathname === '/gtag/js') {
				return route.fulfill({ contentType: 'application/javascript', body: '' });
			}
			return route.abort();
		});
		const page = await context.newPage();
		for (const [query, expected] of [
			['src=f7%40synthetic.invalid&utm_campaign=f7%20encoded-marker', {}],
			['src=%66lyer&utm_source=qr', { src: 'flyer' }]
		] as const) {
			await page.goto('https://mittpsyke.se/qr?' + query);
			const events = async () => page.evaluate(() => {
				const layer = (window as unknown as { dataLayer?: IArguments[] }).dataLayer ?? [];
				return layer.map(item => Array.from(item));
			});
			expect(await events()).toEqual([]);
			expect(await page.locator('#mittpsyke-gtag, #mittpsyke-rampify').count()).toBe(0);
			// Kontrollera även saneringen när hjälpfunktionerna körs på en tillåten sida.
			await page.evaluate(value => window.name = value, query);
			await page.goto('https://mittpsyke.se/guider');
			await expect.poll(async () => (await events()).filter(row => String(row[1]).startsWith('qr_')).length).toBe(3);
			const queue = await events();
			const contextIndex = queue.findIndex(row => row[0] === 'set');
			const configIndex = queue.findIndex(row => row[0] === 'config');
			expect(contextIndex).toBeGreaterThan(-1);
			expect(configIndex).toBeGreaterThan(contextIndex);
			expect(queue.filter(row => String(row[1]).startsWith('qr_'))).toEqual([
				['event', 'qr_landing_view', expected],
				['event', 'qr_cta_primary_click', expected],
				['event', 'qr_cta_secondary_click', expected]
			]);
			expect(JSON.stringify(queue)).not.toMatch(/synthetic\.invalid|encoded-marker/);
		}
		expect(intercepted).toContain('www.googletagmanager.com');
		expect(intercepted).not.toContain('analytics.ahrefs.com');
		expect(intercepted).not.toContain('rampify.dev');
	} finally {
		await browser.close();
	}
}, 30000);
