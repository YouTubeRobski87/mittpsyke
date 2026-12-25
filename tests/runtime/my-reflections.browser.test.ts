import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright-core';
import { expect, it } from 'vitest';
import { createHealthConsentRecord, HEALTH_CONSENT_STORAGE_KEY } from '$lib/consent';
import { createIsolatedKitServer } from './support/isolated-kit-server';

it('söker lokalt över flera sidor, visar laddning, tål förskjutna sidor, redigerar, raderar och tömmer vid kontobyte', async () => {
	const tempDir = await mkdtemp(join(tmpdir(), 'mp-reflections-'));
	const user = { id: 'synthetic', user_metadata: { health_data_processing_consent: createHealthConsentRecord() } };
	const { server, base } = await createIsolatedKitServer({
		tempDir, optimizeEntries: ['src/routes/+layout.svelte', 'src/routes/dashboard/reflektioner/+page.svelte'],
		plugins: [{
			name: 'reflection-fixture', enforce: 'pre',
			transform(_, id) {
				const file = id.replaceAll('\\', '/');
				if (file.endsWith('/src/hooks.server.ts')) return `
					export const handle = ({ event, resolve }) => {
						event.locals.supabase = { auth: { getUser: async () => ({ data: { user: ${JSON.stringify(user)} } }) } };
						return resolve(event);
					};`;
				if (file.endsWith('/src/lib/supabase.ts')) return `
					const user = ${JSON.stringify(user)};
					const listeners = new Set();
					export const supabase = { from: () => ({ select: () => ({ eq: () => ({
							maybeSingle: async () => ({ data: null, error: null })
						}) }) }), auth: {
						getUser: async () => ({ data: { user } }),
						getSession: async () => ({ data: { session: { user, access_token: 'fixture' } } }),
						onAuthStateChange: fn => {
							listeners.add(fn);
							window.switchAccount = () => {
								user.id = 'other';
								for (const notify of listeners) notify('SIGNED_IN', { user });
							};
							return { data: { subscription: { unsubscribe: () => listeners.delete(fn) } } };
						}
					} };`;
			}
		}]
	});
	let browser: Browser | undefined;
	try {
		browser = await chromium.launch({ executablePath: process.env.CHROME_BIN ?? (process.platform === 'win32'
			? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome') });
		const page = await browser.newPage();
		const errors: string[] = [];
		page.on('pageerror', e => errors.push(e.message));
		const calls: string[] = [];
		const leaks: string[] = [];
		const items = Array.from({ length: 120 }, (_, i) => ({
			ai_summary: i === 99 ? 'Vinterpromenad' : null, ai_question: i === 99 ? 'Skogsstig?' : null,
			summary_id: String(i), content: i === 10 ? 'Önsketanke' : 'Testtext ' + i,
			generated_at: new Date(Date.UTC(2026, 8, 15) - i * 3600000).toISOString(),
			first_date: '2026-08-01', last_date: '2026-08-31'
		}));
		let releaseSecondPage = () => {};
		const secondPage = new Promise<void>(done => { releaseSecondPage = done; });
		await page.route('**/*', async route => {
			const request = route.request();
			const url = new URL(request.url());
			if (/rampify|googletagmanager|google-analytics/.test(url.hostname) ||
				(url.pathname.startsWith('/api/diary/') && url.pathname !== '/api/diary/insights/reflections') ||
				/ÖNSKET|Önsketanke|skogsstig|vinterpromenad/i.test(decodeURI(request.url()) + request.postData())) leaks.push(url.pathname);
			if (url.origin !== base) return route.abort();
			if (url.pathname === '/api/diary/insights/reflections') {
				calls.push(request.method() + url.search);
				if (request.method() === 'GET') {
					const offset = Number(url.searchParams.get('offset'));
					const limit = Number(url.searchParams.get('limit'));
					// Andra sidan väntar tills laddningsstatusen är kontrollerad.
					if (offset > 0 && offset < 60) await secondPage;
					// Sidorna efter den första börjar en rad tidigare, som när en ny
					// reflektion sparats i en annan flik under hämtningen.
					const from = offset === 0 ? 0 : offset - 1;
					return route.fulfill({ json: { items: items.slice(from, offset + limit), more: offset + limit < items.length } });
				}
				const body = request.postDataJSON();
				expect(body.summary_id).toBe('10');
				return route.fulfill({ json: { ...items[10], ...body } });
			}
			if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
			return route.continue();
		});
		await page.addInitScript(({ key, record }) => {
			localStorage.setItem(key, JSON.stringify(record));
			localStorage.setItem('cookie-consent', 'accepted');
		}, { key: HEALTH_CONSENT_STORAGE_KEY, record: user.user_metadata.health_data_processing_consent });
		await page.goto(base + '/dashboard/reflektioner', { timeout: 60000 });
		const search = page.getByRole('searchbox', { name: 'Sök i mina reflektioner' });
		await page.getByText('Hämtar fler reflektioner… 50 hämtade hittills. Sökningen gäller de hämtade.', { exact: true })
			.waitFor({ timeout: 45000 });
		releaseSecondPage();
		await page.getByText('120 reflektioner', { exact: true }).waitFor({ timeout: 45000 });
		expect(await page.locator('head meta[name=robots]').allTextContents()).toHaveLength(1);
		expect(await page.locator('head meta[name=robots]').getAttribute('content')).toContain('noindex');
		const entries = page.locator('.reflections .entry');
		expect(await entries.first().innerText()).toContain('Testtext 0');
		for (const width of [320, 390, 1024, 1280]) {
			await page.setViewportSize({ width, height: 800 });
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
		}
		for (const term of ['skogsstig', 'vinterpromenad']) {
			await search.fill(term);
			await page.getByText('1 reflektion', { exact: true }).waitFor();
			expect(await entries.first().innerText()).toContain('Testtext 99');
		}
		await entries.first().press('Enter');
		await page.getByText('Skogsstig?').waitFor();
		await page.getByRole('button', { name: 'Tillbaka till alla reflektioner' }).click();
		await search.fill('ÖNSKET');
		await page.getByText('1 reflektion', { exact: true }).waitFor();
		expect(await entries.count()).toBe(1);
		expect(await entries.first().innerText()).toMatch(/1.*31 augusti 2026/);
		// Den förskjutna sidan ger en dubblett som filtreras bort; 120 unika återstår.
		expect(calls).toEqual(['GET?offset=0&limit=50', 'GET?offset=50&limit=50', 'GET?offset=100&limit=50']);
		expect(leaks).toEqual([]);
		expect(page.url()).toBe(base + '/dashboard/reflektioner');
		await entries.first().press('Enter');
		const button = (name: string) => page.getByRole('button', { name, exact: true });
		await page.getByText(/finns inte sparade/).waitFor();
		await button('Redigera').click();
		await page.getByRole('textbox', { name: 'Min egen reflektion' }).fill('Nytt svar');
		await button('Spara reflektion').click();
		await page.getByText('Nytt svar', { exact: true }).waitFor();
		await button('Radera').click();
		await button('Ja, radera').click();
		await page.getByText('Ingen reflektion matchar din sökning.').waitFor();
		await search.fill('');
		await entries.first().waitFor();
		await page.evaluate('window.switchAccount()');
		await entries.first().waitFor({ state: 'detached' });
		expect(calls.slice(3)).toEqual(['PATCH', 'DELETE']);
		expect(leaks).toEqual([]);
		expect(errors).toEqual([]);
	} finally {
		await browser?.close();
		await server.close();
		await rm(tempDir, { recursive: true, force: true });
	}
}, 120000);
