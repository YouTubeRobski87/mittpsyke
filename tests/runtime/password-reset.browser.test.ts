// Lösenordsåterställning (MP-01) med appens riktiga Supabase-klient i Chromium.
//
// Auth-servern är syntetisk men följer Supabase Auth (GoTrue) för de delar
// återställningen använder, avläst i källkoden (supabase/auth, master 2026-12-22):
// - POST /recover sparar PKCE-utmaningen i ett flödestillstånd.
// - POST /token?grant_type=pkce: okänd kod -> 404 flow_state_not_found,
//   flöde äldre än 300 s räknat från /recover -> 422 flow_state_expired,
//   fel verifierare -> 400 bad_code_verifier. Lyckad växling raderar flödet,
//   så en kod går bara att använda en gång.
// - En utgången eller redan använd e-postlänk skickas tillbaka med
//   error_code=otp_expired både i adressen och i fragmentet.
// Inga riktiga konton, inga riktiga nätverksanrop.
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page, type Route } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createIsolatedKitServer, warmRoutes } from './support/isolated-kit-server';

const FRAGMENT_TOKEN = 'a'.repeat(56);
const AUTH_ORIGIN = 'https://reset-fixture.supabase.co';
const FLOW_STATE_EXPIRY_MS = 300_000;
const USER = { id: '00000000-0000-4000-8000-000000000001', email: 'test@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };

type FlowState = { challenge: string; createdAt: number; authCode: string | null };

// Syntetisk auth-server. Lever i testprocessen, så testet styr klockan.
const auth = {
	flows: [] as FlowState[],
	tokenCalls: 0,
	passwordUpdates: [] as string[],
	// Svarstid för kodväxlingen. Mot Supabase tar den en nätverksrunda; med 0 ms
	// hinner klienten växla koden innan sidan har monterats och felet döljs.
	tokenLatencyMs: 300,
	reset() { this.flows = []; this.tokenCalls = 0; this.passwordUpdates = []; this.tokenLatencyMs = 300; },
	// Motsvarar att användaren klickar på e-postlänken: /verify utfärdar en kod.
	issueCodeForLatestFlow() {
		const flow = this.flows.at(-1);
		if (!flow) throw new Error('Inget flöde: begär återställning först');
		flow.authCode = randomUUID();
		return flow.authCode;
	}
};

function base64url(value: string) {
	return Buffer.from(value).toString('base64url');
}

// Supabase Auth lägger inloggningsmetoden i amr; en kodväxling för återställning
// ger metoden "recovery" (AddClaimToSession i token.go).
function sessionBody(method: 'recovery' | 'password' = 'recovery') {
	const now = Math.floor(Date.now() / 1000);
	const payload = { sub: USER.id, email: USER.email, aud: 'authenticated', role: 'authenticated', exp: now + 3600, iat: now, amr: [{ method, timestamp: now }] };
	return {
		access_token: `${base64url('{"alg":"HS256","typ":"JWT"}')}.${base64url(JSON.stringify(payload))}.signatur`,
		token_type: 'bearer', expires_in: 3600, expires_at: now + 3600,
		refresh_token: randomUUID(), user: USER
	};
}

function apiError(route: Route, status: number, code: string, message: string) {
	return route.fulfill({ status, json: { code: status, error_code: code, msg: message } });
}

async function handleAuth(route: Route) {
	const request = route.request();
	const url = new URL(request.url());
	const path = url.pathname.replace('/auth/v1', '');
	if (path === '/recover' && request.method() === 'POST') {
		const body = request.postDataJSON() as { code_challenge?: string; code_challenge_method?: string };
		expect(body.code_challenge_method).toBe('s256');
		auth.flows.push({ challenge: body.code_challenge ?? '', createdAt: Date.now(), authCode: null });
		return route.fulfill({ json: {} });
	}
	if (path === '/token' && url.searchParams.get('grant_type') === 'pkce') {
		auth.tokenCalls += 1;
		await new Promise((resolve) => setTimeout(resolve, auth.tokenLatencyMs));
		const body = request.postDataJSON() as { auth_code?: string; code_verifier?: string };
		if (!body.auth_code || !body.code_verifier) return apiError(route, 400, 'validation_failed', 'invalid request');
		const flow = auth.flows.find((candidate) => candidate.authCode === body.auth_code);
		if (!flow) return apiError(route, 404, 'flow_state_not_found', 'invalid flow state, no valid flow state found');
		if (Date.now() > flow.createdAt + FLOW_STATE_EXPIRY_MS) return apiError(route, 422, 'flow_state_expired', 'invalid flow state, flow state has expired');
		const computed = createHash('sha256').update(body.code_verifier).digest('base64url');
		if (computed !== flow.challenge) return apiError(route, 400, 'bad_code_verifier', 'code challenge does not match previously saved code verifier');
		auth.flows = auth.flows.filter((candidate) => candidate !== flow);
		return route.fulfill({ json: sessionBody() });
	}
	if (path === '/user' && request.method() === 'GET') return route.fulfill({ json: USER });
	if (path === '/user' && request.method() === 'PUT') {
		const body = request.postDataJSON() as { password?: string };
		if (body.password) auth.passwordUpdates.push(body.password);
		return route.fulfill({ json: USER });
	}
	if (path === '/logout') return route.fulfill({ status: 204, body: '' });
	return route.fulfill({ status: 404, json: { code: 404, error_code: 'not_found', msg: 'fixture saknar ' + path } });
}

let browser: Browser;
let base = '';
let closeServer: () => Promise<void> = async () => {};
let savedEnv: { url?: string; key?: string } = {};

beforeAll(async () => {
	const tempDir = await mkdtemp(join(tmpdir(), 'mp-reset-'));
	// Klientens Supabase pekar på den syntetiska auth-servern. $env/dynamic/public
	// läses ur processen, så värdena sätts där och återställs efteråt.
	savedEnv = { url: process.env.PUBLIC_SUPABASE_URL, key: process.env.PUBLIC_SUPABASE_ANON_KEY };
	process.env.PUBLIC_SUPABASE_URL = AUTH_ORIGIN;
	process.env.PUBLIC_SUPABASE_ANON_KEY = 'fixture-anon-key';
	const kit = await createIsolatedKitServer({
		tempDir,
		optimizeEntries: ['src/routes/+layout.svelte', 'src/routes/login/+page.svelte', 'src/routes/aterstall-losenord/+page.svelte'],
		plugins: [{
			name: 'reset-fixture', enforce: 'pre',
			transform(_, id) {
				// Servern behöver ingen session för de här sidorna.
				if (id.replaceAll('\\', '/').endsWith('/src/hooks.server.ts')) return `
					let consumed = false;
					export const handle = ({ event, resolve }) => {
						event.locals.supabase = { auth: {
							verifyOtp: async ({ token_hash, type }) => {
								if (consumed || type !== 'recovery' || token_hash !== '${FRAGMENT_TOKEN}') {
									return { error: { code: 'otp_expired', status: 403 } };
								}
								consumed = true;
								return { data: { user: { id: '${USER.id}' } }, error: null };
							},
							updateUser: async () => ({ error: null }),
							signOut: async () => ({ error: null }),
							getUser: async () => ({ data: { user: null }, error: null }),
							getSession: async () => ({ data: { session: null }, error: null })
						} };
						return resolve(event);
					};`;
			}
		}]
	});
	base = kit.base;
	// Förbehandla sidornas moduler så att första sidladdningen inte tar slut på tiden.
	await warmRoutes(base, ['/login', '/aterstall-losenord']);
	closeServer = () => kit.server.close();
	browser = await chromium.launch({ executablePath: process.env.CHROME_BIN ?? (process.platform === 'win32'
		? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome') });
}, 120_000);

afterAll(async () => {
	await browser?.close();
	await closeServer();
	if (savedEnv.url === undefined) delete process.env.PUBLIC_SUPABASE_URL; else process.env.PUBLIC_SUPABASE_URL = savedEnv.url;
	if (savedEnv.key === undefined) delete process.env.PUBLIC_SUPABASE_ANON_KEY; else process.env.PUBLIC_SUPABASE_ANON_KEY = savedEnv.key;
});

async function newContext() {
	const context = await browser.newContext();
	await context.route(`${AUTH_ORIGIN}/**`, handleAuth);
	// Inget annat än appen och den syntetiska auth-servern får nås.
	await context.route(/^(?!https:\/\/reset-fixture\.supabase\.co)(?!http:\/\/127\.0\.0\.1)/, (route) => route.abort());
	return context;
}

async function requestReset(context: BrowserContext): Promise<Page> {
	const page = await context.newPage();
	await page.goto(base + '/login');
	// Knappen svarar först när sidan är hydrerad, så klicket upprepas tills panelen syns.
	const resetField = page.getByPlaceholder('Din e-postadress');
	for (let attempt = 0; attempt < 20 && !(await resetField.isVisible()); attempt++) {
		await page.getByRole('button', { name: 'Glömt lösenord?' }).click();
		await page.waitForTimeout(250);
	}
	await resetField.fill(USER.email);
	await page.getByRole('button', { name: 'Skicka återställningsmail' }).click();
	await expect.poll(() => page.getByText('Kolla din inkorg').count()).toBe(1);
	return page;
}

// Loggar in i webbläsaren med en vanlig lösenordssession, som när någon redan är
// inloggad på en delad dator. Använder appens egen klientinstans.
async function signInWithPassword(page: Page) {
	await page.goto(base + '/login');
	const session = sessionBody('password');
	// Som sträng, så att testmiljön inte skriver om import() i webbläsarkoden.
	const tokens = JSON.stringify({ access_token: session.access_token, refresh_token: session.refresh_token });
	await page.evaluate(`(async () => {
		const { supabase } = await import('/src/lib/supabase.ts');
		const { error } = await supabase.auth.setSession(${tokens});
		if (error) throw new Error(error.message);
	})()`);
}

async function heading(page: Page) {
	await expect.poll(() => page.getByText('Verifierar länk…').count(), { timeout: 10_000 }).toBe(0);
	return (await page.locator('h1').first().textContent())?.trim();
}

it('fragmentet når endast POST-kroppen efter ett aktivt val, även i en ny kontext', async () => {
	const url = base + '/aterstall-losenord#token_hash=' + FRAGMENT_TOKEN + '&type=recovery';
	const preview = await browser.newContext({ javaScriptEnabled: false });
	const previewPage = await preview.newPage();
	const previewResponse = await previewPage.goto(url);
	expect(previewResponse?.url()).toBe(base + '/aterstall-losenord');
	expect(await previewResponse?.text()).not.toContain(FRAGMENT_TOKEN);
	expect(await previewPage.locator('form').count()).toBe(0);
	expect(await previewPage.locator('body').innerText()).toContain('Aktivera JavaScript');
	expect(await previewPage.locator('body').innerText()).not.toContain('Verifierar länk');
	await preview.close();

	for (const expected of ['Lösenordet är uppdaterat', 'Länken har gått ut']) {
		const context = await newContext();
		try {
			const page = await context.newPage();
			const sensitiveRequests: string[] = [];
			const posts: string[] = [];
			page.on('request', (request) => {
				const headers = request.headers();
				if (request.url().includes(FRAGMENT_TOKEN) || JSON.stringify(headers).includes(FRAGMENT_TOKEN)) {
					sensitiveRequests.push('url or header');
				}
				if (request.postData()?.includes(FRAGMENT_TOKEN)) posts.push(request.method() + ' ' + request.url());
			});
			await page.goto(url);
			await expect.poll(() => page.url(), { timeout: 10000 }).toBe(base + '/aterstall-losenord');
			expect(await heading(page)).toBe('Välj nytt lösenord');
			expect(await page.content()).not.toContain(FRAGMENT_TOKEN);
			expect(posts).toEqual([]);
			await page.locator('[name=password]').fill('Syntetiskt-lösenord-42');
			await page.locator('[name=password2]').fill('Syntetiskt-lösenord-42');
			const result = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('?/reset'));
			await page.getByRole('button', { name: 'Spara nytt lösenord' }).click();
			expect(await (await result).text()).not.toContain(FRAGMENT_TOKEN);
			await expect.poll(() => heading(page)).toBe(expected);
			expect(sensitiveRequests).toEqual([]);
			expect(posts).toEqual(['POST ' + base + '/aterstall-losenord?/reset']);
		} finally {
			await context.close();
		}
	}
}, 60_000);

it('avbruten POST visar ett begripligt fel utan automatisk omsändning', async () => {
	const context = await newContext();
	try {
		const page = await context.newPage();
		let attempts = 0;
		await page.route(/aterstall-losenord\?\/reset$/, async route => {
			attempts++;
			await route.abort();
		});
		await page.goto(base + '/aterstall-losenord#token_hash=' + FRAGMENT_TOKEN + '&type=recovery');
		await page.locator('[name=password]').fill('Syntetiskt-lösenord-42');
		await page.locator('[name=password2]').fill('Syntetiskt-lösenord-42');
		await page.getByRole('button', { name: 'Spara nytt lösenord' }).click();
		await page.getByText('Kontrollera anslutningen och begär en ny länk.').waitFor({ timeout: 10000 });
		expect(attempts).toBe(1);
		expect(await page.locator('form').count()).toBe(0);
		expect(await page.content()).not.toContain(FRAGMENT_TOKEN);
	} finally {
		await context.close();
	}
}, 40_000);

it('en gammal query-länk avvisas utan att rendera ett formulär', async () => {
	const context = await newContext();
	try {
		const page = await context.newPage();
		await page.goto(base + '/aterstall-losenord?token_hash=' + FRAGMENT_TOKEN + '&type=recovery');
		await expect.poll(() => page.url(), { timeout: 10000 }).toBe(base + '/aterstall-losenord');
		expect(await heading(page)).toBe('Länken kan inte användas');
		expect(await page.locator('form').count()).toBe(0);
	} finally {
		await context.close();
	}
}, 40_000);

describe('lösenordsåterställning (MP-01)', { timeout: 40_000 }, () => {
	it('en giltig länk i samma webbläsare visar formuläret, växlar koden en gång och sparar lösenordet', async () => {
		auth.reset();
		const context = await newContext();
		const page = await requestReset(context);
		const code = auth.issueCodeForLatestFlow();
		await page.goto(`${base}/aterstall-losenord?code=${code}`);
		expect(await heading(page)).toBe('Välj nytt lösenord');
		expect(auth.tokenCalls).toBe(1);
		// Klienten tar bort koden ur adressen när den har använts.
		expect(new URL(page.url()).searchParams.has('code')).toBe(false);

		const fields = page.locator('input[type="password"]');
		await fields.nth(0).fill('Nytt-syntetiskt-1');
		await fields.nth(1).fill('Nytt-syntetiskt-1');
		await page.getByRole('button', { name: /spara|uppdatera/i }).click();
		await expect.poll(() => page.locator('h1').first().textContent()).toBe('Lösenordet är uppdaterat');
		expect(auth.passwordUpdates).toEqual(['Nytt-syntetiskt-1']);
		await context.close();
	});

	it('fungerar även när kodväxlingen svarar direkt', async () => {
		auth.reset();
		auth.tokenLatencyMs = 0;
		const context = await newContext();
		const page = await requestReset(context);
		const code = auth.issueCodeForLatestFlow();
		await page.goto(`${base}/aterstall-losenord?code=${code}`);
		expect(await heading(page)).toBe('Välj nytt lösenord');
		expect(auth.tokenCalls).toBe(1);
		await context.close();
	});

	it('en redan använd länk visas som använd, inte som ett formulär', async () => {
		auth.reset();
		const context = await newContext();
		const page = await requestReset(context);
		const code = auth.issueCodeForLatestFlow();
		await page.goto(`${base}/aterstall-losenord?code=${code}`);
		expect(await heading(page)).toBe('Välj nytt lösenord');

		// Samma länk igen, i samma webbläsare där sessionen nu finns.
		const again = await context.newPage();
		await again.goto(`${base}/aterstall-losenord?code=${code}`);
		expect(await heading(again)).toBe('Länken kan inte användas');
		await expect.poll(() => again.locator('input[type="password"]').count()).toBe(0);
		await context.close();
	});

	it('ett flöde äldre än 300 sekunder visas som utgånget', async () => {
		auth.reset();
		const context = await newContext();
		const page = await requestReset(context);
		const code = auth.issueCodeForLatestFlow();
		auth.flows[0].createdAt -= FLOW_STATE_EXPIRY_MS + 1_000;
		await page.goto(`${base}/aterstall-losenord?code=${code}`);
		expect(await heading(page)).toBe('Länken har gått ut');
		expect(auth.tokenCalls).toBe(1);
		await expect.poll(() => page.locator('input[type="password"]').count()).toBe(0);
		await context.close();
	});

	it('en utgången e-postlänk (otp_expired) visas som utgången', async () => {
		auth.reset();
		const context = await newContext();
		const page = await context.newPage();
		const params = 'error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
		await page.goto(`${base}/aterstall-losenord?${params}#${params}`);
		expect(await heading(page)).toBe('Länken har gått ut');
		expect(auth.tokenCalls).toBe(0);
		await context.close();
	});

	it('en länk som öppnas i en annan webbläsare förklarar varför den inte fungerar', async () => {
		auth.reset();
		const requester = await newContext();
		await requestReset(requester);
		const code = auth.issueCodeForLatestFlow();
		await requester.close();

		const otherBrowser = await newContext();
		const page = await otherBrowser.newPage();
		await page.goto(`${base}/aterstall-losenord?code=${code}`);
		expect(await heading(page)).toBe('Länken kan inte användas');
		await expect.poll(() => page.getByText('samma webbläsare').count()).toBeGreaterThan(0);
		await otherBrowser.close();
	});

	it('en vanlig inloggning utan kod visar inte formuläret', async () => {
		auth.reset();
		const context = await newContext();
		const page = await context.newPage();
		await signInWithPassword(page);
		await page.goto(`${base}/aterstall-losenord`);
		expect(await heading(page)).toBe('Länken kan inte användas');
		await expect.poll(() => page.locator('input[type="password"]').count()).toBe(0);
		await context.close();
	});

	it('en hash-länk (implicit flöde) med en tidigare session visar inte formuläret', async () => {
		auth.reset();
		const context = await newContext();
		const page = await context.newPage();
		await signInWithPassword(page);
		const fake = sessionBody('recovery');
		await page.goto(`${base}/aterstall-losenord#access_token=${fake.access_token}&refresh_token=${fake.refresh_token}&expires_in=3600&token_type=bearer&type=recovery`);
		expect(await heading(page)).toBe('Länken kan inte användas');
		await expect.poll(() => page.locator('input[type="password"]').count()).toBe(0);
		await context.close();
	});

	it('ett startfel utan felkod visar inte formuläret, även med en återställningssession', async () => {
		// Hash-länken avvisas av PKCE-klienten med ett fel utan code. Sessionen
		// från en tidigare lyckad återställning får inte släppa igenom formuläret.
		auth.reset();
		const context = await newContext();
		const page = await requestReset(context);
		const code = auth.issueCodeForLatestFlow();
		await page.goto(`${base}/aterstall-losenord?code=${code}`);
		expect(await heading(page)).toBe('Välj nytt lösenord');
		const fake = sessionBody('recovery');
		const hashLink = await context.newPage();
		await hashLink.goto(`${base}/aterstall-losenord#access_token=${fake.access_token}&refresh_token=${fake.refresh_token}&expires_in=3600&token_type=bearer&type=recovery`);
		expect(await heading(hashLink)).toBe('Länken kan inte användas');
		await expect.poll(() => hashLink.locator('input[type="password"]').count()).toBe(0);
		await context.close();
	});

	it('en utgången e-postlänk med en tidigare session visas som utgången', async () => {
		auth.reset();
		const context = await newContext();
		const page = await context.newPage();
		await signInWithPassword(page);
		const params = 'error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
		await page.goto(`${base}/aterstall-losenord?${params}#${params}`);
		expect(await heading(page)).toBe('Länken har gått ut');
		await context.close();
	});

	it('omladdning efter lyckad växling visar formuläret igen', async () => {
		auth.reset();
		const context = await newContext();
		const page = await requestReset(context);
		const code = auth.issueCodeForLatestFlow();
		await page.goto(`${base}/aterstall-losenord?code=${code}`);
		expect(await heading(page)).toBe('Välj nytt lösenord');
		await page.reload();
		expect(await heading(page)).toBe('Välj nytt lösenord');
		expect(auth.tokenCalls).toBe(1);
		await context.close();
	});

	it('utan kod och utan session visas länken som ogiltig', async () => {
		auth.reset();
		const context = await newContext();
		const page = await context.newPage();
		await page.goto(`${base}/aterstall-losenord`);
		expect(await heading(page)).toBe('Länken kan inte användas');
		await context.close();
	});
});
