import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createIsolatedKitServer, warmRoutes } from './support/isolated-kit-server';
import { chromium, type Page } from 'playwright-core';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { HEALTH_CONSENT_STORAGE_KEY, SENSITIVE_CONSENT_HEADER, SENSITIVE_CONSENT_VERSION, createHealthConsentRecord } from '$lib/consent';
import { buildProgressAnalysis } from '$lib/server/progress-analysis';
import { parseProgressPeriod } from '$lib/server/progress-rows';

async function exerciseReflections(page: Page) {
	// Inställningsfliken öppnades sist. Testa interaktion i den aktiva fliken.
	await page.bringToFront();
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const card = page.getByTestId('period-summary');
	const button = (name: string) => card.getByRole('button', { name, exact: true });
	const identity = {
		summary_id: '10000000-0000-4000-8000-000000000001', generated_at: '2026-08-15T12:00:00Z',
		first_date: '2026-08-01', last_date: '2026-08-05'
	};
	const basis = { entryCount: 5, availableCount: 5, firstDate: identity.first_date, lastDate: identity.last_date };
	const context = { ai_summary: 'Testtext', ai_question: 'Vad vill du minnas?' };
	let saved: { content: string; ai_summary: string | null; ai_question: string | null } | null = null;
	const methods: string[] = [];
	await page.route('**/api/diary/insights/period-summary', route => route.fulfill({
		json: route.request().method() === 'GET' ? {
			...basis, snapshotId: 'snapshot', entries: Array.from({ length: 5 }, (_, i) => ({
				ref: i + 1, entryId: 'item-' + i, date: '2026-08-0' + (i + 1), mood: null, text: 'Syntetisk anteckning ' + i
			}))
		} : { identity, basis, context, paragraphs: [[{ text: 'Testtext' }]], question: 'Vad vill du minnas?' }
	}));
	await page.route('**/api/diary/insights/reflections**', route => {
		const request = route.request();
		const method = request.method();
		methods.push(method);
		if (method === 'GET') return route.fulfill({ json: { items: saved ? [saved] : [], more: false } });
		const data = request.postDataJSON();
		expect(data.summary_id).toBe(identity.summary_id);
		expect(data).not.toHaveProperty('question');
		const optedIn = methods.filter(m => m === 'POST').length === 2;
		if (method === 'POST') expect(data).toEqual({ ...identity, content: 'Syntetiskt svar',
			...(optedIn ? { context: { save: true, ...context } } : {}) });
		if (data.remove_context) expect(data).toEqual({ summary_id: identity.summary_id, remove_context: true });
		saved = method === 'DELETE' ? null : { ...identity, content: data.content ?? saved?.content,
			...(data.remove_context || !optedIn ? { ai_summary: null, ai_question: null } : context) };
		return route.fulfill({ json: saved ?? {} });
	});

	const original = page.viewportSize()!;
	await page.setViewportSize({ width: 320, height: 720 });
	await card.getByTestId('period-summary-start').click();
	// Urvalet och godkännandet är två steg: godkännandet ligger inte bakom listan.
	await button('Granska urval').click();
	await card.getByRole('checkbox', { name: /Jag har granskat urvalet/ }).check();
	await button('Skriv texten').click();
	const field = card.getByRole('textbox', { name: 'Min egen reflektion' });
	await field.fill('Syntetiskt svar');
	expect(await field.evaluate(e => e.getBoundingClientRect().right <= innerWidth)).toBe(true);
	const choice = card.getByRole('checkbox', { name: /Spara även/ });
	expect(await choice.isChecked()).toBe(false);
	expect(methods).toEqual([]);
	await button('Spara reflektion').click();
	await card.getByText('Reflektionen är sparad.').waitFor();
	const savedText = card.getByText('Syntetiskt svar', { exact: true });
	await savedText.waitFor();
	expect(await card.getByRole('link', { name: 'Visa alla mina reflektioner' }).getAttribute('href')).toBe('/dashboard/reflektioner');
	expect(await savedText.evaluate(el => document.activeElement === el)).toBe(true);
	expect(await field.count()).toBe(0);
	await button('Redigera').click();
	expect(await field.inputValue()).toBe('Syntetiskt svar');
	await field.fill('Mobilredigering');
	await button('Spara reflektion').click();
	await card.getByText('Mobilredigering', { exact: true }).waitFor();
	await button('Radera').click();
	await button('Ja, radera').click();
	await field.waitFor();
	expect(await field.inputValue()).toBe('');
	expect(await card.getByText('Mobilredigering', { exact: true }).count()).toBe(0);
	await field.fill('Syntetiskt svar');
	expect(await choice.isChecked()).toBe(false);
	await choice.check();
	await button('Spara reflektion').click();
	await savedText.waitFor();
	await button('Dölj texten').click();
	await page.setViewportSize(original);
	await button('Mina sparade reflektioner').click();
	await card.getByRole('button', { name: /Återblick.*2026/ }).click();
	await card.getByText('Syntetiskt svar').waitFor();
	await card.getByText(context.ai_question).waitFor();
	const summary = card.locator('details').filter({ hasText: 'AI:s återblick' });
	expect(await summary.locator('p').isVisible()).toBe(false);
	await summary.locator('summary').press('Enter');
	await summary.getByText(context.ai_summary).waitFor();
	await summary.locator('summary').press('Enter');
	await button('Redigera').click();
	await field.fill('Ändrat svar');
	await button('Spara reflektion').click();
	await card.getByText('Ändrat svar').waitFor();
	await button('Radera AI-sammanhang').click();
	await button('Ja, radera sammanhanget').click();
	await card.getByText(/finns inte sparade/).waitFor();
	expect(await card.getByText(context.ai_question).count()).toBe(0);
	expect(await card.getByText('Ändrat svar').isVisible()).toBe(true);
	await button('Radera').click();
	await button('Avbryt').click();
	await button('Radera').click();
	await button('Ja, radera').click();
	await card.getByText('Du har inga sparade reflektioner.').waitFor();
	expect(methods).toEqual(['POST', 'PATCH', 'DELETE', 'POST', 'GET', 'PATCH', 'PATCH', 'DELETE']);
	await button('Dölj sparade reflektioner').click();
}

it('sparar, visar, redigerar och raderar ett svar från en genererad återblick',
	() => runProgressScenario('reflection'), 90000);

it('tömmer Återblick i den gamla fliken och läser den igen först efter nytt samtycke',
	() => runProgressScenario('withdrawal'), 90000);

// Håll kall Vite-kompilering utanför scenariots tidsgräns. Varje test får
// fortfarande en egen server, nytt samtyckestillstånd och en ny webbläsare.
type Scenario = 'reflection' | 'withdrawal';
let runProgressScenario: (scenario: Scenario) => Promise<void>;
let cleanup: (() => Promise<void>) | undefined;

beforeEach(async () => {
	const fixture = await prepareProgressFixture();
	cleanup = fixture.close;
	await warmRoutes(fixture.base, ['/framsteg?tab=insights']);
	runProgressScenario = fixture.run;
}, 120_000);

afterEach(async () => {
	const close = cleanup;
	cleanup = undefined;
	await close?.();
}, 30_000);

async function prepareProgressFixture() {
	let consent: ReturnType<typeof createHealthConsentRecord> | null = null;
	const timelineReads: unknown[] = [];
	let pending = false;
	let holdNextRead = false;
	let releaseRead = () => {};
	const account = { id: 'synthetic-account', user_metadata: {} };
	let feedback = false;
	let recognized = false;
	let writes = 0;
	const authorizedResponse = (period: ReturnType<typeof parseProgressPeriod>) => ({
		analysis: buildProgressAnalysis([
			{ id: 'm1', created_at: '2026-07-22T10:00:00Z', mood: 6, text: '', tags: [] },
			{ id: 's1', created_at: '2026-07-21T10:00:00Z', mood: 4, text: 'Har sovit dåligt i natt.', tags: ['mp:helpful:v1:music'] },
			{ id: 's2', created_at: '2026-07-29T10:00:00Z', mood: null, text: 'Jag var trött hela förmiddagen.', tags: [] },
			{ id: 's3', created_at: '2026-08-06T10:00:00Z', mood: 7, text: 'Somnade tidigt för en gångs skull.', tags: ['mp:helpful:v1:music'] }
		], period, new Date('2026-08-15T12:00:00Z')),
		lighterDays: feedback ? {
			periodDays: period, hiddenThemes: [], lowConfidence: false, themes: [],
			helpfulPatterns: { ready: true, themes: [{
				id: 'Motion', label: 'Promenader', recognized, count: 4, base: 6, otherCount: 1, otherBase: 8,
				evidence: [], note: 'Fyra anteckningar.', comparison: 'En annan anteckning.'
			}] }
		} : null, support: null
	});

	const fixtureDir = await mkdtemp(join(tmpdir(), 'mittpsyke-progress-consent-'));
	const { server, base } = await createIsolatedKitServer({
		tempDir: fixtureDir,
		optimizeEntries: ['src/routes/+layout.svelte', 'src/routes/framsteg/+page.svelte'],
		plugins: [{
			name: 'progress-health-consent-fixture',
			enforce: 'pre',
			load(id) {
				const file = id.replaceAll('\\', '/');
				if (file.endsWith('/src/lib/supabase.ts')) return `
					const user = ${JSON.stringify(account)};
					const listeners = new Set();
					const session = { user, access_token: 'synthetic-token' };
					export const supabase = { auth: {
						getUser: async () => ({ data: { user: { ...user, user_metadata: {
							health_data_processing_consent: await fetch('/fixture/consent').then(r => r.json())
						} } }, error: null }),
						getSession: async () => ({ data: { session } }),
						updateUser: async ({ data }) => {
							await fetch('/fixture/consent', { method: 'PUT', body: JSON.stringify(data.health_data_processing_consent) });
							return { error: null };
						},
						onAuthStateChange: (listener) => {
							listeners.add(listener);
							window.changeAccount = id => {
								user.id = id;
								for (const notify of listeners) notify(id ? 'SIGNED_IN' : 'SIGNED_OUT', id ? session : null);
							};
							window.progressFixtureHydrated = true;
							return { data: { subscription: { unsubscribe() { listeners.delete(listener); } } } };
						}
					}, from: () => ({ select: () => ({ eq: () => ({
						maybeSingle: async () => ({ data: null, error: null })
					}) }) }) };
				`;
				if (file.endsWith('/src/hooks.server.ts')) return `
					export const handle = ({ event, resolve }) => {
						event.locals.supabase = { auth: { getUser: async () => ({ data: { user: ${JSON.stringify(account)} }, error: null }) } };
						return resolve(event);
					};
				`;
				if (file.endsWith('/src/routes/framsteg/+page.server.ts')) return `
					export const load = () => ({ isAnonymous: false, entriesStatus: 'ready',
						helpfulReminderAccount: { id: 'synthetic-account', reminders: [] }, entryCount: 6 });
				`;
			},
			configureServer(vite) {
				vite.middlewares.use(async (req, res, next) => {
					const url = new URL(req.url ?? '/', 'http://localhost');
					if (url.pathname === '/fixture/settings') {
						res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Inställningar</title>');
					} else if (url.pathname === '/fixture/consent') {
						if (req.method === 'PUT') {
							const chunks: Buffer[] = [];
							for await (const chunk of req) chunks.push(chunk);
							consent = JSON.parse(Buffer.concat(chunks).toString());
						}
						res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(consent));
					} else if (url.pathname === '/api/diary/stats-timeline') {
						timelineReads.push(req.headers[SENSITIVE_CONSENT_HEADER]);
						res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
							success: true, truncated: false, data: [{ date: '2026-08-06', mood: '6' }],
							evening: { rows: [], status: 'complete' }
						}));
					} else if (url.pathname === '/api/diary/insights') {
						if (req.method === 'PUT') {
							const chunks: Buffer[] = [];
							for await (const chunk of req) chunks.push(chunk);
							const change = JSON.parse(Buffer.concat(chunks).toString());
							writes++;
							recognized = change.action === 'recognize';
							res.writeHead(200, { 'content-type': 'application/json' }).end('{"saved":true}');
							return;
						}
						if (holdNextRead) {
							holdNextRead = false;
							pending = true;
							await new Promise<void>((resolve) => { releaseRead = resolve; });
						}
						const data = authorizedResponse(parseProgressPeriod(url.searchParams.get('period')));
						res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(data));
					} else if (url.pathname.startsWith('/api/')) {
						res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
					} else next();
				});
			}
		}]
	});
	let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
	async function run(scenario: Scenario) {
		browser = await chromium.launch({
			executablePath: process.env.CHROME_BIN ?? (process.platform === 'win32'
				? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome')
		});
		const context = await browser.newContext();
		await context.route('**/*', (route) =>
			new URL(route.request().url()).origin === base ? route.continue() : route.abort());
		const insights = await context.newPage();
		const pageErrors: string[] = [];
		insights.on('pageerror', (error) => pageErrors.push(error.message));
		insights.on('console', (message) => {
			if (message.type() === 'error') pageErrors.push(message.text());
		});
		const settings = await context.newPage();
		await settings.goto(`${base}/fixture/settings`);
		await settings.evaluate(({ key, record }) => localStorage.setItem(key, JSON.stringify(record)),
			{ key: HEALTH_CONSENT_STORAGE_KEY, record: createHealthConsentRecord() });
		await insights.goto(`${base}/framsteg?tab=insights`, { waitUntil: 'commit', timeout: 60000 });
		const grant = insights.getByRole('dialog', { name: 'Se analys av dina mönster' }).getByRole('button');
		const card = insights.getByTestId('lighter-days');
		await expect.poll(async () => ({
			hydrated: await insights.evaluate('window.progressFixtureHydrated === true'), errors: pageErrors
		}), { timeout: 45000 }).toMatchObject({ hydrated: true });
		await grant.waitFor();
		const observations = insights.getByTestId('period-observations');
		expect(await observations.count()).toBe(0);
		expect(await card.count()).toBe(0);
		expect(timelineReads).toEqual([]);
		// Utan samtycke ska ingen flik vara tom.
		await insights.getByRole('tab', { name: 'Min utveckling' }).click();
		await insights.getByTestId('development-consent').waitFor({ state: 'visible' });
		await insights.getByRole('tab', { name: 'Mina insikter' }).click();
		await grant.click();
		await expect.poll(() => consent?.accepted).toBe(true);
		await card.waitFor();
		if (scenario === 'reflection') {
			await exerciseReflections(insights);
			expect(pageErrors).toEqual([]);
			return;
		}

		const evenings = insights.getByTestId('evening-patterns');
		await evenings.waitFor({ state: 'attached' });
		expect(timelineReads).toEqual([SENSITIVE_CONSENT_VERSION]);
		await observations.waitFor();
		expect(await observations.locator('ol li span').allTextContents()).toEqual(['5,0 av 10', 'Inga svar', '7,0 av 10']);
		expect(await observations.locator('ol small').first().innerText()).toContain('4,0 till 6,0');
		const saved = observations.getByTestId('saved-helpful');
		await saved.locator('summary').press('Enter');
		expect(await saved.innerText()).toContain('Musik · 2 inlägg');
		expect(await saved.locator('li b').allTextContents()).toEqual(['1 inlägg', '1 inlägg']);
		const sleep = observations.locator('summary').filter({ hasText: /^Sömn$/ });
		const help = observations.locator('summary').filter({ hasText: 'hjälpsamt' });
		await help.focus();
		await help.press('Enter');
		for (const date of [0, 2]) {
			const group = observations.locator('details details').nth(date);
			await group.locator('summary').press('Enter');
			const option = group.getByRole('checkbox', { name: 'Musik' });
			await option.focus();
			await option.press('Space');
			expect(await option.isChecked()).toBe(true);
			expect(await option.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none')).toBe(true);
		}
		expect(await observations.locator('[aria-live]').innerText()).toContain('2 av 3 delar');
		await sleep.press('Enter');
		expect(await sleep.locator('..').locator('ul li b').allTextContents()).toEqual(['1 av 1', '1 av 1', '1 av 1']);
		const theme = insights.getByTestId('recurring-theme').first();
		const toggle = theme.getByRole('button');
		await toggle.waitFor();
		for (const width of [320, 390, 1440]) {
			await insights.setViewportSize({ width, height: 812 });
			expect(await observations.evaluate(node => node.scrollWidth <= node.clientWidth && node.getBoundingClientRect().right <= innerWidth)).toBe(true);
			expect(await theme.locator('blockquote').count()).toBe(2);
			await toggle.press('Enter');
			expect(await theme.locator('blockquote').count()).toBe(3);
			expect(await theme.locator('a[href*="anteckning="]').count()).toBe(3);
			expect(await theme.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
			await toggle.press('Space');
			expect(await toggle.getAttribute('aria-expanded')).toBe('false');
		}

		await insights.setViewportSize({ width: 390, height: 844 });
		const periods = insights.locator('[aria-label="Välj tidsperiod"] button');
		await periods.nth(2).press('Enter');
		await observations.getByText('Observationer utan AI · 180 dagar').waitFor();
		expect(await observations.locator('ol li').count()).toBe(6);
		expect(await saved.innerText()).toContain('Musik · 2 inlägg');
		expect(await observations.locator('input:checked').count()).toBe(0);
		expect(await observations.evaluate(node => node.getBoundingClientRect().right <= innerWidth)).toBe(true);

		holdNextRead = true;
		await insights.locator('[aria-label="Välj tidsperiod"] button').nth(1).click();
		await expect.poll(() => pending).toBe(true);
		const abortedRead = insights.waitForEvent('requestfailed', {
			predicate: (request) => new URL(request.url()).pathname === '/api/diary/insights'
		});
		await settings.evaluate(async (key) => {
			await fetch('/fixture/consent', { method: 'PUT', body: 'null' });
			localStorage.removeItem(key);
		}, HEALTH_CONSENT_STORAGE_KEY);
		await grant.waitFor();
		await abortedRead;
		expect(await evenings.count()).toBe(0);
		expect(timelineReads).toEqual([SENSITIVE_CONSENT_VERSION]);
		expect(await theme.count()).toBe(0);
		expect(await observations.count()).toBe(0);
		releaseRead();
		expect(await card.count()).toBe(0);
		await grant.click();
		await card.waitFor();
		await expect.poll(() => consent?.accepted).toBe(true);

		await observations.waitFor();
		expect(await observations.locator('input:checked').count()).toBe(0);
		expect(await observations.innerText()).toContain('90 dagar');

		// Även en redan mottagen svarskropp kan bli färdig efter återkallelsen,
		// trots att AbortController har avbrutit själva nätverksanropet.
		await insights.evaluate(() => {
			const request = window.fetch.bind(window);
			window.fetch = async (input, init) => {
				const response = await request(input, init);
				if (typeof input !== 'string' || !input.startsWith('/api/diary/insights?')) return response;
				window.fetch = request;
				const read = response.json.bind(response);
				response.json = async () => {
					const payload = await read();
					await new Promise<void>((resume) => {
						document.addEventListener('release-insights-body', () => resume(), { once: true });
						document.body.dataset.insightsBodyPending = 'true';
					});
					document.body.dataset.insightsBodyDelivered = 'true';
					return new Proxy(payload, {
						get(target, property) {
							if (property === 'analysis') document.body.dataset.staleAnalysisRead = 'true';
							return Reflect.get(target, property);
						}
					});
				};
				return response;
			};
		});
		await insights.locator('[aria-label="Välj tidsperiod"] button').first().click();
		await insights.locator('body[data-insights-body-pending="true"]').waitFor();
		await settings.evaluate(async (key) => {
			await fetch('/fixture/consent', { method: 'PUT', body: 'null' });
			localStorage.removeItem(key);
		}, HEALTH_CONSENT_STORAGE_KEY);
		await grant.waitFor();
		await insights.evaluate(() => document.dispatchEvent(new Event('release-insights-body')));
		await insights.locator('body[data-insights-body-delivered="true"]').waitFor();
		expect(await insights.locator('body[data-stale-analysis-read="true"]').count()).toBe(0);
		expect(await card.count()).toBe(0);
		// En redan avkodad tidslinje får inte återställa kvällarna heller.
		await insights.evaluate(() => {
			const original = window.fetch.bind(window);
			window.fetch = async (input, init) => {
				const response = await original(input, init);
				if (input !== '/api/diary/stats-timeline') return response;
				window.fetch = original;
				const read = response.json.bind(response);
				response.json = async () => {
					const payload = await read();
					await new Promise<void>(resolve => {
						document.addEventListener('release-timeline', () => resolve(), { once: true });
						document.body.dataset.timelinePending = 'true';
					});
					document.body.dataset.timelineDelivered = 'true';
					return payload;
				};
				return response;
			};
		});
		await grant.click();
		await insights.locator('body[data-timeline-pending="true"]').waitFor();
		await settings.evaluate(async key => {
			await fetch('/fixture/consent', { method: 'PUT', body: 'null' });
			localStorage.removeItem(key);
		}, HEALTH_CONSENT_STORAGE_KEY);
		await grant.waitFor();
		await insights.evaluate(() => document.dispatchEvent(new Event('release-timeline')));
		await insights.locator('body[data-timeline-delivered="true"]').waitFor();
		expect(await evenings.count()).toBe(0);
		expect(await card.count()).toBe(0);
		expect(pageErrors).toEqual([]);

		// Samma riktiga sida med enbart syntetiska temauppgifter.
		insights.setDefaultTimeout(6000);
		feedback = true;
		await grant.click();
		const positive = card.getByRole('button', { name: 'Det känns igen' });
		const undo = card.getByRole('button', { name: 'Ångra bekräftelse' });
		const confirmed = card.getByText('Du känner igen det här');
		await card.getByText('Promenader', { exact: true }).waitFor();
		await insights.setViewportSize({ width: 390, height: 900 });
		await positive.waitFor();
		const checkLayout = async () => {
			for (const width of [320, 375, 390, 430, 768, 1280]) {
				await insights.setViewportSize({ width, height: 900 });
				for (const size of ['100%', '200%']) {
					await insights.evaluate(size => document.documentElement.style.fontSize = size, size);
					const fits = await card.evaluate(el => {
						const buttons = [...el.querySelectorAll('button')];
						const box = el.getBoundingClientRect();
						return box.right <= innerWidth + 1 && box.left >= 0 && el.scrollWidth <= el.clientWidth + 1 &&
							buttons.every((button, index) => {
								const a = button.getBoundingClientRect();
								return button.scrollWidth <= button.clientWidth + 1 && buttons.slice(index + 1).every(other => {
									const b = other.getBoundingClientRect();
									return a.right <= b.left || a.bottom <= b.top || b.right <= a.left || b.bottom <= a.top;
								});
							});
					});
					expect(fits, width + ' ' + size).toBe(true);
				}
			}
			await insights.evaluate(() => document.documentElement.style.fontSize = '');
			await insights.setViewportSize({ width: 390, height: 900 });
		};
		await checkLayout();
		if (process.env.FEEDBACK_IMAGES) await card.screenshot({ path: 'docs/screenshots/aterblick/efter.png' });
		expect(await card.ariaSnapshot()).toContain('button "Det här stämmer inte"');
		await positive.focus();
		await insights.keyboard.press('Tab');
		expect(await insights.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Det här stämmer inte');
		await insights.keyboard.press('Shift+Tab');
		expect(await positive.evaluate(el => getComputedStyle(el).outlineStyle)).toBe('solid');
		// Håll svaret öppet så att även det korta spartillståndet kan kontrolleras.
		let releaseSave!: () => void;
		const heldSave = new Promise<void>(resolve => { releaseSave = resolve; });
		let attempts = 0;
		await insights.route('**/api/diary/insights', async route => {
			attempts++;
			await heldSave;
			await route.continue();
		});
		try {
			await insights.keyboard.press('Enter');
			await card.getByText('Sparar…').waitFor();
			expect(await positive.evaluate(el => el.matches(':disabled'))).toBe(true);
			expect(await card.getByRole('button', { name: 'Det här stämmer inte' }).isDisabled()).toBe(true);
			expect(await card.ariaSnapshot()).toContain('button "Det känns igen" [disabled]');
			expect(await confirmed.count()).toBe(0);
			await positive.evaluate(el => { if (el instanceof HTMLButtonElement) { el.click(); el.click(); } });
			await insights.keyboard.press('Space');
			await insights.keyboard.press('Enter');
		} finally {
			releaseSave();
		}
		await confirmed.waitFor();
		expect(writes).toBe(1);
		expect(attempts).toBe(1);
		await insights.unroute('**/api/diary/insights');
		expect(await undo.evaluate(el => el === document.activeElement)).toBe(true);
		await checkLayout();
		for (const light of [false, true]) {
			const contrast = await undo.evaluate((el, light) => {
				const root = document.documentElement;
				if (light) {
					root.style.setProperty('--surface', '0 0% 100%');
					root.style.setProperty('--foreground', '222 26% 9%');
				}
				const luminance = (rgb: string) => rgb.match(/\d+/g)!.reduce((sum, channel, i) => {
					const c = Number(channel) / 255;
					return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
				}, 0);
				const fg = luminance(getComputedStyle(el).color);
				const bg = luminance(getComputedStyle(el).backgroundColor);
				return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
			}, light);
			expect(contrast).toBeGreaterThanOrEqual(4.5);
			if (light) await checkLayout();
		}
		await insights.evaluate(() => {
			document.documentElement.style.removeProperty('--surface');
			document.documentElement.style.removeProperty('--foreground');
		});
		if (process.env.FEEDBACK_IMAGES) await card.screenshot({ path: 'docs/screenshots/aterblick/bekraftat.png' });
		await insights.reload({ waitUntil: 'domcontentloaded' });
		await undo.waitFor();
		await insights.route('**/api/diary/insights', route => route.abort(), { times: 1 });
		await undo.click();
		await card.getByRole('alert').waitFor();
		expect(await card.getByRole('alert').innerText()).toContain('Det gick inte att bekräfta att ändringen sparades. Försök igen.');
		expect(await undo.isEnabled()).toBe(true);
		expect(await confirmed.isVisible()).toBe(true);
		await undo.press('Enter');
		await positive.waitFor();
		await positive.press('Space');
		await confirmed.waitFor();
		await insights.evaluate('window.changeAccount("other-account")');
		await card.waitFor({ state: 'detached' });
		expect(await confirmed.count()).toBe(0);
		await insights.reload({ waitUntil: 'domcontentloaded' });
		await confirmed.waitFor();
		await insights.evaluate('window.changeAccount(null)');
		await card.waitFor({ state: 'detached' });
		expect(await confirmed.count()).toBe(0);
	}
	async function close() {
		releaseRead();
		await browser?.close();
		await server.close();
		if (dirname(resolve(fixtureDir)) !== resolve(tmpdir())) throw new Error('Unexpected fixture directory');
		await rm(fixtureDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 });
	}
	return { base, run, close };
}
