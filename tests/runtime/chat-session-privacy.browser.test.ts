// Webbläsartest (Playwright, riktig Chromium) för att en tidigare användares
// chattinnehåll försvinner när sessionen avslutas: vanlig utloggning, andra
// flikar, kontobyte, utgången session, kontoradering, bakåtknappen och ett
// AI-svar som kommer efter utloggningen.
//
// Bara syntetiska användare och data. Supabase och AI-anropen är ersatta med
// lokala fejkar, och all trafik ut från webbläsaren är blockerad.
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { chromium, type Browser, type Page } from 'playwright-core';
import type { ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkChatWrite } from '$lib/server/chat-write-gate';
import { createIsolatedKitServer, warmRoutes } from './support/isolated-kit-server';

const chromePath = process.env.CHROME_BIN ?? '/usr/bin/google-chrome';
const CHAT = '/chat/samtal';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SECRET_A = 'SYNTETISK-HEMLIGHET-A';
const SECRET_B = 'SYNTETISK-HISTORIK-B';
const LATE_REPLY = 'SENT-AI-SVAR-EFTER-UTLOGGNING';
const BLOCKED_TURN = 'SYNTHETIC-BLOCKED-TURN';
const SAFETY_REPLY = 'SYNTHETIC-FIXED-SAFETY-REPLY';
const AI_DOWN_TURN = 'SYNTETISK-AI-NERE';
const AI_DOWN_ERROR = 'Svaret dröjde för länge, så vi avbröt.';

// Fejkad Supabase-klient för både server och webbläsare. Sessionen ligger i
// en cookie, så alla flikar i samma webbläsarkontext delar den. Auth-händelser
// skickas mellan flikar med BroadcastChannel, som den riktiga klienten gör.
// chat_history ligger i localStorage under en testnyckel (delas av flikarna).
const clientMock = `
	const consent = { accepted: true, type: 'health_data_processing', timestamp: '2026-01-01T00:00:00Z', policy_version: '2026-04-29' };
	const user = (id) => ({ id, email: id.slice(0, 1) + '@example.test', is_anonymous: false,
		user_metadata: { health_data_processing_consent: consent } });
	const readCookie = (source) => (source.match(/(?:^|; )test-user=([^;]+)/) || [])[1] || null;
	const sessionFor = (id) => (id ? { access_token: 'syntetisk-token-' + id, user: user(id) } : null);
	const DB_KEY = '__test_db_chat_history';
	// Observerbara händelser för testet (bara i den här fejken): auth-händelser
	// som nått lyssnarna, historikläsningar och sessionskontroller per sida.
	const record = (name, entry) => {
		if (typeof window === 'undefined') return;
		window[name] = (window[name] || []).concat([{ ...entry, at: performance.now() }]);
	};
	const readDb = () => JSON.parse(localStorage.getItem(DB_KEY) || '{}');
	const writeDb = (db) => localStorage.setItem(DB_KEY, JSON.stringify(db));
	if (typeof window !== 'undefined') {
		const networkFetch = window.fetch.bind(window);
		window.fetch = async (input, init) => {
			if (typeof input !== 'string' || !input.startsWith('/api/chat/history')) return networkFetch(input, init);
			const id = readCookie(document.cookie);
			if (!id || init.headers.Authorization !== 'Bearer syntetisk-token-' + id) {
				return new Response(null, {status: 401});
			}
			const method = init.method;
			if (method === 'GET') {
				record('__testHistoryReads', { user: id, phase: 'start' });
				try {
					return await historyApi(input, init, id, method);
				} finally {
					record('__testHistoryReads', { user: id, phase: 'done' });
				}
			}
			return historyApi(input, init, id, method);
		};
		const historyApi = async (input, init, id, method) => {
			const payload = method === 'PUT' ? { ...JSON.parse(init.body), user_id: id } : null;
			const topic = payload?.topic ?? new URL(input, location.origin).searchParams.get('topic');
			const key = id + ':' + topic;
			const generationKey = '__test_db_generation:' + key;
			if (method === 'GET') {
				await wait(delayFor('history'));
				if (localStorage.getItem('__test_fail_history') === '1') return new Response(null, {status: 503});
			}
			if (method === 'PUT') {
				window.__testPendingSync = true;
				await wait(delayFor('sync'));
				window.__testPendingSync = false;
				const fail = localStorage.getItem('__test_fail_sync');
				if (fail === 'network') throw new TypeError('Synthetic network failure');
				if (fail === '403' || fail === '503') return new Response(null, {status: Number(fail)});
			}
			const db = readDb();
			const initial = '00000000-0000-0000-0000-000000000000';
			const generation = localStorage.getItem(generationKey) || initial;
			const writeRevision = db[key]?.writeRevision ?? initial;
			if (method === 'GET') return Response.json({ generation, writeRevision, messages: db[key]?.messages ?? [] });
			if (method === 'DELETE') {
				const nextGeneration = crypto.randomUUID();
				delete db[key];
				writeDb(db);
				localStorage.setItem(generationKey, nextGeneration);
				return Response.json({ generation: nextGeneration, writeRevision: initial });
			}
			if (generation !== payload.generation) return Response.json({ code: 'CHAT_HISTORY_STALE' }, {status: 409});
			if (writeRevision !== payload.writeRevision) return Response.json({ code: 'CHAT_HISTORY_CONFLICT' }, {status: 409});
			const nextRevision = crypto.randomUUID();
			db[key] = { ...payload, writeRevision: nextRevision };
			writeDb(db);
			window.__testUpserts = (window.__testUpserts || []).concat([{ user_id: id, topic: payload.topic, at: Date.now() }]);
			return Response.json({ writeRevision: nextRevision });
		};
	}

	// Fördröjningar (ms) styrs från testet via localStorage, så att de gäller
	// även efter navigering: { history, conversation, session }.
	const delayFor = (kind) => {
		if (typeof window === 'undefined') return 0;
		try { return JSON.parse(localStorage.getItem('__test_delays') || '{}')[kind] || 0; } catch { return 0; }
	};
	const wait = (ms) => (ms ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
	const CONV_KEY = '__test_db_conversations';
	const readConversations = () => JSON.parse(localStorage.getItem(CONV_KEY) || '{}');

	function tableQuery(table) {
		const filters = {};
		let op = 'select';
		let payload = null;
		const run = async () => {
			if (typeof window === 'undefined') return { data: op === 'select' ? [] : null, error: null };
			if (table === 'conversations' || table === 'messages') {
				const reader = readCookie(document.cookie);
				record('__testConversationReads', { table, user: reader, phase: 'start' });
				await wait(delayFor('conversation'));
				record('__testConversationReads', { table, user: reader, phase: 'done' });
				const conversations = readConversations();
				if (table === 'conversations') {
					const row = conversations[filters.id];
					return { data: row && row.user_id === filters.user_id ? { id: filters.id } : null, error: null };
				}
				const row = conversations[filters.conversation_id];
				return { data: row ? row.messages : [], error: null };
			}
			if (table !== 'chat_history') return { data: op === 'select' ? [] : null, error: null };
			const db = readDb();
			if (op === 'upsert') {
				db[payload.user_id + ':' + payload.topic] = payload;
				writeDb(db);
				window.__testUpserts = (window.__testUpserts || []).concat([{ user_id: payload.user_id, topic: payload.topic, at: Date.now() }]);
				return { data: null, error: null };
			}
			if (op === 'delete') {
				delete db[filters.user_id + ':' + filters.topic];
				writeDb(db);
				return { data: null, error: null };
			}
			await wait(delayFor('history'));
			// Läsfel som testet slår på via localStorage (gäller även efter navigering)
			if (localStorage.getItem('__test_fail_history') === '1') {
				return { data: null, error: { code: 'XX000', message: 'syntetiskt läsfel' } };
			}
			const row = readDb()[filters.user_id + ':' + filters.topic] || null;
			return { data: row, error: null };
		};
		const query = {
			select: () => query,
			eq: (column, value) => { filters[column] = value; return query; },
			in: () => query, gte: () => query, lt: () => query, order: () => query, limit: () => query,
			upsert: (row) => { op = 'upsert'; payload = row; return query; },
			delete: () => { op = 'delete'; return query; },
			insert: () => query, update: () => query,
			maybeSingle: () => run(),
			single: () => run(),
			then: (resolve, reject) => run().then((result) => resolve({ ...result, data: result.data ?? [], count: 0 }), reject)
		};
		return query;
	}

	export function fixtureClient(cookieSource) {
		const listeners = new Set();
		const isBrowser = typeof window !== 'undefined';
		const current = () => sessionFor(readCookie(isBrowser ? document.cookie : cookieSource || ''));
		const notify = (event) => {
			const session = current();
			for (const cb of listeners) cb(event, session);
			record('__testAuthEvents', { event, user: session?.user.id ?? null, listeners: listeners.size });
		};
		let channel = null;
		if (isBrowser) {
			channel = new BroadcastChannel('test-auth');
			channel.onmessage = (message) => notify(message.data);
			window.__testAuth = {
				switchTo(id) { document.cookie = 'test-user=' + id + '; path=/'; notify('SIGNED_IN'); channel.postMessage('SIGNED_IN'); },
				expire() { document.cookie = 'test-user=; path=/; max-age=0'; notify('SIGNED_OUT'); channel.postMessage('SIGNED_OUT'); }
			};
		}
		return {
			auth: {
				getUser: async () => ({ data: { user: current()?.user ?? null }, error: null }),
				getSession: async () => {
					// Sessionen läses när anropet görs, och svaret kan dröja
					const session = current();
					record('__testSessionChecks', { user: session?.user.id ?? null, phase: 'start' });
					await wait(delayFor('session'));
					record('__testSessionChecks', { user: session?.user.id ?? null, phase: 'done' });
					return { data: { session }, error: null };
				},
				onAuthStateChange: (cb) => {
					listeners.add(cb);
					queueMicrotask(() => cb('INITIAL_SESSION', current()));
					if (isBrowser) window.testHydrated = true;
					return { data: { subscription: { unsubscribe() { listeners.delete(cb); } } } };
				},
				signOut: async () => {
					document.cookie = 'test-user=; path=/; max-age=0';
					notify('SIGNED_OUT');
					channel?.postMessage('SIGNED_OUT');
					return { error: null };
				},
				updateUser: async () => ({ data: { user: current()?.user ?? null }, error: null })
			},
			from: (table) => tableQuery(table),
			rpc: async () => ({ data: null, error: null })
		};
	}
	export const supabase = fixtureClient();
`;

let server: ViteDevServer | undefined;
let browser: Browser | undefined;
let profile: string | undefined;
let base = '';

/** AI-svar som testet släpper fram när det vill. */
let pendingChat: { response: ServerResponse; message: string }[] = [];
let holdChatReplies = false;
let receivedContext: unknown;

// API-fejkar i Vite-servern (inte via Playwright-routing, som stänger av
// webbläsarens bakåt-cache och då skulle dölja ett av scenarierna).
function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
	return new Promise((resolve) => {
		let raw = '';
		req.on('data', (chunk) => (raw += chunk));
		req.on('end', () => resolve(raw ? JSON.parse(raw) : {}));
	});
}

function sendJson(res: ServerResponse, body: unknown) {
	res.writeHead(res.statusCode, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
}

function apiFixtures(req: IncomingMessage, res: ServerResponse, next: () => void) {
	const url = req.url ?? '';
	if (!url.startsWith('/api/')) return next();
	if (url.startsWith('/api/consent/chat-ai')) return sendJson(res, { status: 'granted' });
	if (url === '/api/account/delete') return sendJson(res, { success: true });
	if (url === '/api/chat' && req.method === 'POST') {
		const protocol = req.headers['x-mittpsyke-chat-protocol'];
		const rejection = checkChatWrite(new Request('http://localhost/api/chat', {
			method: 'POST', headers: typeof protocol === 'string' ? { 'x-mittpsyke-chat-protocol': protocol } : {}
		}));
		if (rejection) {
			res.statusCode = rejection.status;
			void rejection.json().then((body) => sendJson(res, body));
			return;
		}
		void readJson(req).then((body) => {
			const message = String(body.message ?? '');
			receivedContext = body.contextMessages;
			if (message === BLOCKED_TURN) return sendJson(res, { reply: SAFETY_REPLY, crisis: true });
			if (message === AI_DOWN_TURN) {
				res.statusCode = 504;
				return sendJson(res, { error: AI_DOWN_ERROR });
			}
			if (holdChatReplies) pendingChat.push({ response: res, message });
			else sendJson(res, { reply: `Svar på: ${message}`, conversationId: null });
		});
		return;
	}
	return sendJson(res, {});
}

// Navigeringsvakt. Varje ny dokumentladdning i en flik (sidbyte, omladdning)
// registreras. Navigeringar som testet själv gör eller väntar på (goto,
// goBack, reload, utloggning, kontoradering) sker inom intended(). Allt annat,
// till exempel en omladdning från utvecklingsservern, gör att testet fallerar.
// Ett negativt integritetstest kan då aldrig bli grönt bara för att sidan
// laddades om och tömdes.
type NavigationGuard = { page: Page; intended: number; unexpected: string[] };
let guards: NavigationGuard[] = [];
// Sätts av vakttestet längst ned för att bevisa att vakten fungerar
let guardSelfTest = false;

function watchNavigations(page: Page) {
	const guard: NavigationGuard = { page, intended: 0, unexpected: [] };
	guards.push(guard);
	page.on('request', (request) => {
		if (!request.isNavigationRequest() || request.frame() !== page.mainFrame()) return;
		if (guard.intended === 0) guard.unexpected.push(request.url());
	});
}

function guardFor(page: Page) {
	const guard = guards.find((entry) => entry.page === page);
	if (!guard) throw new Error('Fliken saknar navigeringsvakt (skapa den via newContext)');
	return guard;
}

/** Kör en navigering som testet avser. Navigeringen måste vara klar när action är klar. */
async function intended<T>(page: Page, action: () => Promise<T>): Promise<T> {
	const guard = guardFor(page);
	guard.intended += 1;
	try {
		return await action();
	} finally {
		guard.intended -= 1;
	}
}

function unexpectedNavigations(page?: Page) {
	return guards.filter((guard) => !page || guard.page === page).flatMap((guard) => guard.unexpected);
}

function expectNoUnexpectedNavigation(page?: Page) {
	expect(unexpectedNavigations(page), 'oväntad omladdning eller navigering under testet').toEqual([]);
}

const gotoPage = (page: Page, path: string) => intended(page, () => page.goto(base + path));

async function newContext(userId: string | null) {
	const context = await browser!.newContext({ viewport: { width: 390, height: 844 } });
	// Visar om en sida kom tillbaka från bakåt-cachen
	await context.addInitScript(() => {
		window.addEventListener('pageshow', (event) => {
			(window as unknown as { __fromBfcache?: boolean }).__fromBfcache = event.persisted;
		});
	});
	context.on('page', watchNavigations);
	if (userId) await context.addCookies([{ name: 'test-user', value: userId, url: base }]);
	return context;
}

// Observerbara tillstånd från fejken i webbläsaren
type Observed = { user?: string | null; phase?: string; event?: string; listeners?: number; table?: string };
const observed = (page: Page, name: string) =>
	page.evaluate((key) => ((window as unknown as Record<string, Observed[] | undefined>)[key] ?? []), name);
const count = async (page: Page, name: string, match: Observed) =>
	(await observed(page, name)).filter((entry) =>
		Object.entries(match).every(([key, value]) => entry[key as keyof Observed] === value)).length;

/** Väntar tills sidans historikläsning för användaren har avslutats (minst `times` gånger). */
async function historyReadDone(page: Page, user: string, times = 1) {
	await expect.poll(() => count(page, '__testHistoryReads', { user, phase: 'done' }), { timeout: 15_000 })
		.toBeGreaterThanOrEqual(times);
}

/** Väntar tills auth-händelsen har nått sidans lyssnare (chattens inräknad). */
async function authEventHandled(page: Page, event: string, before = 0) {
	await expect.poll(() => count(page, '__testAuthEvents', { event }), { timeout: 15_000 })
		.toBeGreaterThan(before);
	await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

/**
 * Positiva förutsättningar före en negativ kontroll: samma dokument som
 * testet öppnade (ingen oväntad omladdning), sidan är hydrerad och chatten
 * visas. Annars kunde "syns inte" bero på en tom eller trasig sida.
 */
async function expectIntactChatView(page: Page) {
	expectNoUnexpectedNavigation(page);
	expect(await page.evaluate(() => location.pathname)).toMatch(/^\/chat/);
	expect(await page.evaluate(() => (window as unknown as { testHydrated?: boolean }).testHydrated)).toBe(true);
	expect(await page.locator('textarea').first().isVisible()).toBe(true);
}

/**
 * Bevakar dokumentet från och med nu: om texten någon gång finns i sidan, även
 * en kort stund eller dold, registreras det. Fångar en blixt av fel kontos
 * innehåll som en kontroll i efterhand skulle missa.
 */
async function watchForText(page: Page, text: string) {
	await page.evaluate((needle) => {
		const state = window as unknown as { __textSeen?: boolean };
		const check = () => {
			if (document.documentElement.textContent?.includes(needle)) state.__textSeen = true;
		};
		state.__textSeen = false;
		check();
		new MutationObserver(check).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
	}, text);
}
const textSeen = (page: Page) => page.evaluate(() => (window as unknown as { __textSeen?: boolean }).__textSeen);

async function openChat(page: Page, path = CHAT) {
	await gotoPage(page, path);
	await page.waitForFunction(() => (window as unknown as { testHydrated?: boolean }).testHydrated === true);
	await page.locator('textarea').first().waitFor({ state: 'visible' });
	await expect.poll(() => page.locator('textarea').first().isEnabled()).toBe(true);
	// Inloggad: vänta tills chatten har läst kontots historik
	const user = await page.evaluate(() => (document.cookie.match(/(?:^|; )test-user=([^;]+)/) || [])[1] || null);
	if (user) await historyReadDone(page, user);
}

async function sendMessage(page: Page, text: string) {
	const field = page.locator('textarea').first();
	await field.fill(text);
	await page.getByRole('button', { name: 'Skicka meddelandet' }).click();
}

const bodyText = (page: Page) => page.evaluate(() => document.body.innerText);
const chatKeys = (page: Page) =>
	page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('chat_history_')));

async function logoutViaMenu(page: Page) {
	await page.getByRole('button', { name: /meny/i }).first().click();
	await intended(page, async () => {
		await page.getByRole('button', { name: 'Logga ut' }).first().click();
		await page.waitForURL('**/login');
	});
}

// Sidorna som testerna besöker. Deras beroenden förbehandlas och de laddas en
// gång i beforeAll, så att varken kompilering eller beroendeoptimering sker
// under ett test.
const WARM_ROUTES = [CHAT, '/login', '/dashboard/installningar', '/integritet', '/'];

beforeAll(async () => {
	expect(existsSync(chromePath), 'Set CHROME_BIN to a local Chrome installation').toBe(true);
	profile = await mkdtemp(join(tmpdir(), 'mittpsyke-chat-privacy-'));
	({ server, base } = await createIsolatedKitServer({
		tempDir: profile,
		optimizeEntries: [
			'src/routes/+layout.svelte', 'src/routes/+page.svelte', 'src/routes/chat/[category]/+page.svelte',
			'src/routes/login/+page.svelte', 'src/routes/dashboard/installningar/+page.svelte',
			'src/routes/integritet/+page.svelte'
		],
		plugins: [{
			name: 'chat-privacy-fixtures',
			enforce: 'pre',
			load(id) {
				const path = id.replaceAll('\\', '/');
				if (path.endsWith('/src/lib/supabase.ts')) return clientMock;
				if (path.endsWith('/src/hooks.server.ts')) {
					return `import { fixtureClient } from './lib/supabase';
						export const handle = ({ event, resolve }) => {
							const id = event.cookies.get('test-user');
							event.locals.supabase = fixtureClient(id ? 'test-user=' + id : '');
							return resolve(event);
						};`;
				}
			},
			configureServer(vite) {
				vite.middlewares.use(apiFixtures);
			}
		}]
	}));
	browser = await chromium.launch({
		executablePath: chromePath,
		// Playwright stänger normalt av bakåt-cachen. Den behövs för bakåtknappstestet.
		ignoreDefaultArgs: ['--disable-back-forward-cache'],
		// All trafik utom den lokala servern blockeras
		args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']
	});
	// Förvärmning. Först kompileras sidorna och deras moduler från Node, sedan
	// laddas varje sida en gång i webbläsaren, som inloggad och som gäst.
	await warmRoutes(base, WARM_ROUTES, { cookie: `test-user=${USER_A}` });
	for (const userId of [USER_A, null]) {
		const context = await newContext(userId);
		const page = await context.newPage();
		for (const path of WARM_ROUTES) {
			// Alla moduler som sidan begär är hämtade och kompilerade
			await intended(page, () => page.goto(base + path, { waitUntil: 'networkidle' }));
		}
		await context.close();
	}
	guards = [];
}, 120_000);

afterAll(async () => {
	await browser?.close();
	await server?.close();
	if (profile?.includes('mittpsyke-chat-privacy-')) await rm(profile, { recursive: true, force: true });
}, 30_000);

beforeEach(() => {
	pendingChat = [];
	holdChatReplies = false;
	receivedContext = undefined;
	guards = [];
	guardSelfTest = false;
});

// Gäller varje test: en oväntad omladdning fäller testet även om alla
// assertions råkade gå igenom.
afterEach(() => {
	const unexpected = unexpectedNavigations();
	guards = [];
	if (guardSelfTest) return;
	expect(unexpected, 'oväntad omladdning eller navigering under testet').toEqual([]);
});

describe('chattinnehåll efter avslutad session', () => {
	it('vanlig utloggning tömmer andra öppna flikar, minnet och lagringen men inte gästdagbok eller inställningar', async () => {
		const context = await newContext(USER_A);
		const tab1 = await context.newPage();
		const tab2 = await context.newPage();
		await openChat(tab1);
		await tab1.evaluate(() => {
			localStorage.setItem('mittpsyke_guest_entry', 'Gästdagbok som ska finnas kvar');
			localStorage.setItem('mittpsyke:chat-send-with-enter', 'false');
		});
		await sendMessage(tab1, SECRET_A);
		await expect.poll(() => bodyText(tab1)).toContain(`Svar på: ${SECRET_A}`);
		await expect.poll(() => chatKeys(tab1)).toContain(`chat_history_allmant_${USER_A}`);

		await openChat(tab2);
		await expect.poll(() => bodyText(tab2)).toContain(SECRET_A);

		await logoutViaMenu(tab1);

		// Utloggningen har nått den andra flikens lyssnare innan vyn bedöms
		await authEventHandled(tab2, 'SIGNED_OUT');
		await expect.poll(() => bodyText(tab2)).not.toContain(SECRET_A);
		await expectIntactChatView(tab2);
		expect(await tab2.locator('textarea').first().inputValue()).toBe('');
		expect(await chatKeys(tab2)).toEqual([]);
		expect(await tab2.evaluate(() => localStorage.getItem('mittpsyke_guest_entry'))).toBe('Gästdagbok som ska finnas kvar');
		expect(await tab2.evaluate(() => localStorage.getItem('mittpsyke:chat-send-with-enter'))).toBe('false');
		await context.close();
	}, 90_000);

	it('ett AI-svar som kommer efter utloggningen visas aldrig och sparas inte', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await openChat(tab);
		holdChatReplies = true;
		await sendMessage(tab, SECRET_A);
		await expect.poll(() => pendingChat.length).toBe(1);
		await expect.poll(() => bodyText(tab)).toContain(SECRET_A);

		await tab.evaluate(() => (window as unknown as { __testAuth: { expire(): void } }).__testAuth.expire());
		await authEventHandled(tab, 'SIGNED_OUT');
		await expect.poll(() => bodyText(tab)).not.toContain(SECRET_A);

		// Svaret släpps fram först nu. Begäran är avbruten, och även om svaret
		// skulle nå fram ska det inte visas.
		const late = pendingChat[0].response;
		if (!late.writableEnded && !late.destroyed) sendJson(late, { reply: LATE_REPLY, conversationId: null });
		// Servern har skickat eller avbrutit svaret. Därefter en observationsperiod.
		await expect.poll(() => late.writableEnded || late.destroyed).toBe(true);
		await tab.waitForTimeout(800);
		await expectIntactChatView(tab);
		const text = await bodyText(tab);
		expect(text).not.toContain(LATE_REPLY);
		expect(text).not.toContain(SECRET_A);
		expect(await chatKeys(tab)).toEqual([]);
		expect(await tab.locator('textarea').first().inputValue()).not.toContain(SECRET_A);
		await context.close();
	}, 90_000);

	it('kontobyte visar inte förra kontots samtal och laddar det nya kontots egen historik', async () => {
		const context = await newContext(USER_A);
		const seed = await context.newPage();
		await gotoPage(seed, '/integritet');
		await seed.evaluate(([b, secret]) => {
			localStorage.setItem('__test_db_chat_history', JSON.stringify({
				[`${b}:allmant`]: { user_id: b, topic: 'allmant', messages: [{ role: 'user', content: secret }, { role: 'assistant', content: 'Syntetiskt svar till B' }] }
			}));
		}, [USER_B, SECRET_B]);
		const tab = await context.newPage();
		await openChat(tab);
		await sendMessage(tab, SECRET_A);
		await expect.poll(() => bodyText(tab)).toContain(`Svar på: ${SECRET_A}`);

		await tab.evaluate((b) => (window as unknown as { __testAuth: { switchTo(id: string): void } }).__testAuth.switchTo(b), USER_B);

		await authEventHandled(tab, 'SIGNED_IN');
		await historyReadDone(tab, USER_B);
		await expect.poll(() => bodyText(tab)).toContain(SECRET_B);
		await expect.poll(() => bodyText(tab)).not.toContain(SECRET_A);
		await expectIntactChatView(tab);
		expect(await chatKeys(tab)).not.toContain(`chat_history_allmant_${USER_A}`);
		// B:s sparade historik skrevs inte över av den tömda vyn
		const db = await tab.evaluate(() => JSON.parse(localStorage.getItem('__test_db_chat_history') || '{}'));
		expect(JSON.stringify(db[`${USER_B}:allmant`])).toContain(SECRET_B);
		await context.close();
	}, 90_000);

	it('utgången session i en annan flik tömmer vyn', async () => {
		const context = await newContext(USER_A);
		const tab1 = await context.newPage();
		const tab2 = await context.newPage();
		await openChat(tab1);
		await sendMessage(tab1, SECRET_A);
		await expect.poll(() => bodyText(tab1)).toContain(`Svar på: ${SECRET_A}`);
		await openChat(tab2);
		await expect.poll(() => bodyText(tab2)).toContain(SECRET_A);
		await tab2.evaluate(() => (window as unknown as { __testAuth: { expire(): void } }).__testAuth.expire());

		await authEventHandled(tab1, 'SIGNED_OUT');
		await authEventHandled(tab2, 'SIGNED_OUT');
		await expect.poll(() => bodyText(tab1)).not.toContain(SECRET_A);
		await expect.poll(() => bodyText(tab2)).not.toContain(SECRET_A);
		await expectIntactChatView(tab1);
		await expectIntactChatView(tab2);
		expect(await chatKeys(tab1)).toEqual([]);
		await context.close();
	}, 90_000);

	it('kontoradering tömmer chatten i en annan öppen flik', async () => {
		const context = await newContext(USER_A);
		const chat = await context.newPage();
		await openChat(chat);
		await sendMessage(chat, SECRET_A);
		await expect.poll(() => bodyText(chat)).toContain(`Svar på: ${SECRET_A}`);

		const settings = await context.newPage();
		await gotoPage(settings, '/dashboard/installningar');
		await settings.waitForFunction(() => (window as unknown as { testHydrated?: boolean }).testHydrated === true);
		await settings.locator('#delete-confirm').fill('RADERA');
		// Sidan skickar användaren till startsidan efter raderingen
		await intended(settings, async () => {
			await settings.getByRole('button', { name: 'Radera mitt konto' }).click();
			await settings.waitForURL((url) => url.pathname === '/', { waitUntil: 'commit' });
		});

		await authEventHandled(chat, 'SIGNED_OUT');
		await expect.poll(() => bodyText(chat)).not.toContain(SECRET_A);
		await expectIntactChatView(chat);
		expect(await chatKeys(chat)).toEqual([]);
		await context.close();
	}, 90_000);

	it('bakåtknappen efter utloggning visar inte det tidigare samtalet', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await openChat(tab);
		await sendMessage(tab, SECRET_A);
		await expect.poll(() => bodyText(tab)).toContain(`Svar på: ${SECRET_A}`);
		await logoutViaMenu(tab);

		// Vid återställning ur bakåt-cachen kommer ingen load-händelse
		await intended(tab, async () => {
			await tab.goBack({ waitUntil: 'commit' });
			await tab.waitForFunction(() => location.pathname.startsWith('/chat'));
		});
		// Direkt efter återställningen (ingen blixt av gammalt innehåll) och en stund senare
		const immediately = await bodyText(tab);
		await tab.waitForTimeout(500);
		await expectIntactChatView(tab);
		const fromBfcache = await tab.evaluate(() => (window as unknown as { __fromBfcache?: boolean }).__fromBfcache);
		console.info(`bakåtknapp: ${fromBfcache ? 'sidan kom från bakåt-cachen' : 'sidan laddades om'}`);
		expect(await bodyText(tab)).not.toContain(SECRET_A);
		expect(immediately).not.toContain(SECRET_A);
		expect(await chatKeys(tab)).toEqual([]);
		await context.close();
	}, 90_000);

	it('återinloggning med samma konto behåller den egna historiken', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await openChat(tab);
		await sendMessage(tab, SECRET_A);
		await expect.poll(() => bodyText(tab)).toContain(`Svar på: ${SECRET_A}`);
		// Samma användare loggar in igen (till exempel efter tokenförnyelse)
		await tab.evaluate((a) => (window as unknown as { __testAuth: { switchTo(id: string): void } }).__testAuth.switchTo(a), USER_A);
		await authEventHandled(tab, 'SIGNED_IN');
		// Observationsperiod efter att händelsen hanterats: historiken ska ligga kvar
		await tab.waitForTimeout(400);
		await expectIntactChatView(tab);
		expect(await bodyText(tab)).toContain(SECRET_A);
		await context.close();
	}, 90_000);

	it('kontobyte medan historiken laddas: det förra kontots samtal visas aldrig och sparas inte på det nya kontot', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await gotoPage(tab, '/integritet');
		await tab.evaluate(([a, b, secretA, secretB]) => {
			localStorage.setItem('__test_db_chat_history', JSON.stringify({
				[`${a}:allmant`]: { user_id: a, topic: 'allmant', messages: [{ role: 'user', content: secretA }, { role: 'assistant', content: 'Svar till A' }] },
				[`${b}:allmant`]: { user_id: b, topic: 'allmant', messages: [{ role: 'user', content: secretB }, { role: 'assistant', content: 'Svar till B' }] }
			}));
			localStorage.setItem('__test_delays', JSON.stringify({ history: 2500 }));
		}, [USER_A, USER_B, SECRET_A, SECRET_B]);
		await gotoPage(tab, CHAT);
		await tab.waitForFunction(() => (window as unknown as { testHydrated?: boolean }).testHydrated === true);
		// A:s historikläsning har börjat men inte blivit klar. Kontot byts nu.
		await expect.poll(() => count(tab, '__testHistoryReads', { user: USER_A, phase: 'start' })).toBe(1);
		expect(await count(tab, '__testHistoryReads', { user: USER_A, phase: 'done' })).toBe(0);
		await watchForText(tab, SECRET_A);
		expect(await textSeen(tab), 'A:s historik ska inte visas innan läsningen är klar').toBe(false);
		await tab.evaluate((b) => (window as unknown as { __testAuth: { switchTo(id: string): void } }).__testAuth.switchTo(b), USER_B);
		expect(await count(tab, '__testHistoryReads', { user: USER_A, phase: 'done' }), 'bytet ska ske medan A:s läsning pågår').toBe(0);

		await authEventHandled(tab, 'SIGNED_IN');
		await historyReadDone(tab, USER_B);
		await expect.poll(() => bodyText(tab), { timeout: 15_000 }).toContain(SECRET_B);
		// A:s fördröjda svar har kommit fram. Därefter en observationsperiod.
		await historyReadDone(tab, USER_A);
		await tab.waitForTimeout(1000);
		await expectIntactChatView(tab);
		expect(await bodyText(tab)).toContain(SECRET_B);
		expect(await bodyText(tab)).not.toContain(SECRET_A);
		expect(await textSeen(tab), 'A:s historik fanns i sidan någon gång efter kontobytet').toBe(false);
		const db = await tab.evaluate(() => JSON.parse(localStorage.getItem('__test_db_chat_history') || '{}'));
		expect(JSON.stringify(db[`${USER_B}:allmant`])).not.toContain(SECRET_A);
		expect(JSON.stringify(db[`${USER_B}:allmant`])).toContain(SECRET_B);
		expect(await chatKeys(tab)).not.toContain(`chat_history_allmant_${USER_A}`);
		await context.close();
	}, 90_000);

	it('samtal från adressen (?id=): kontobyte under laddningen visar inte det förra kontots samtal', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await gotoPage(tab, '/integritet');
		await tab.evaluate(([a, b, secretA, secretB]) => {
			localStorage.setItem('__test_db_conversations', JSON.stringify({
				c1: { user_id: a, messages: [{ role: 'user', content: secretA }, { role: 'assistant', content: 'Svar till A' }] }
			}));
			localStorage.setItem('__test_db_chat_history', JSON.stringify({
				[`${b}:allmant`]: { user_id: b, topic: 'allmant', messages: [{ role: 'user', content: secretB }] }
			}));
			localStorage.setItem('__test_delays', JSON.stringify({ conversation: 1500 }));
		}, [USER_A, USER_B, SECRET_A, SECRET_B]);
		await gotoPage(tab, CHAT + '?id=c1');
		await tab.waitForFunction(() => (window as unknown as { testHydrated?: boolean }).testHydrated === true);
		// Samtalet läses i webbläsaren och läsningen pågår när kontot byts
		await expect.poll(() => count(tab, '__testConversationReads', { user: USER_A, phase: 'start' }))
			.toBeGreaterThanOrEqual(1);
		const readsDoneBefore = await count(tab, '__testConversationReads', { phase: 'done' });
		const readsStarted = await count(tab, '__testConversationReads', { phase: 'start' });
		expect(readsDoneBefore, 'bytet ska ske medan samtalet läses').toBeLessThan(readsStarted);
		await watchForText(tab, SECRET_A);
		expect(await textSeen(tab), 'samtalet ska inte visas innan läsningen är klar').toBe(false);
		await tab.evaluate((b) => (window as unknown as { __testAuth: { switchTo(id: string): void } }).__testAuth.switchTo(b), USER_B);

		await authEventHandled(tab, 'SIGNED_IN');
		await historyReadDone(tab, USER_B);
		await expect.poll(() => bodyText(tab), { timeout: 15_000 }).toContain(SECRET_B);
		// Alla påbörjade samtalsläsningar är klara. Därefter en observationsperiod.
		await expect.poll(async () => (await count(tab, '__testConversationReads', { phase: 'done' })) -
			(await count(tab, '__testConversationReads', { phase: 'start' })), { timeout: 15_000 }).toBe(0);
		await tab.waitForTimeout(1000);
		await expectIntactChatView(tab);
		expect(await bodyText(tab)).not.toContain(SECRET_A);
		expect(await textSeen(tab), 'A:s samtal fanns i sidan någon gång efter kontobytet').toBe(false);
		const db = await tab.evaluate(() => JSON.parse(localStorage.getItem('__test_db_chat_history') || '{}'));
		expect(JSON.stringify(db)).not.toContain(SECRET_A);
		await context.close();
	}, 90_000);

	it('samtal från adressen visas för rätt användare (kontroll av att ändringen inte stänger av funktionen)', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await gotoPage(tab, '/integritet');
		await tab.evaluate(([a, secretA]) => {
			localStorage.setItem('__test_db_conversations', JSON.stringify({
				c1: { user_id: a, messages: [{ role: 'user', content: secretA }, { role: 'assistant', content: 'Svar till A' }] }
			}));
		}, [USER_A, SECRET_A]);
		await gotoPage(tab, CHAT + '?id=c1');
		await expect.poll(() => bodyText(tab), { timeout: 15_000 }).toContain(SECRET_A);
		await context.close();
	}, 90_000);

	it('bakåt-cachen med fördröjd sessionskontroll: det förra kontots samtal syns inte ens en kort stund', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await openChat(tab);
		await sendMessage(tab, SECRET_A);
		await expect.poll(() => bodyText(tab)).toContain(`Svar på: ${SECRET_A}`);

		// Vanlig navigering bort. Chatten hamnar i bakåt-cachen med samtalet kvar.
		await gotoPage(tab, '/integritet');
		await tab.waitForFunction(() => (window as unknown as { testHydrated?: boolean }).testHydrated === true);
		// Sessionen byts utan att någon händelse når den cachade sidan (en händelse
		// via BroadcastChannel skulle få webbläsaren att kasta cachen och ladda om).
		await tab.evaluate((b) => {
			localStorage.setItem('__test_delays', JSON.stringify({ session: 2000 }));
			document.cookie = 'test-user=' + b + '; path=/';
		}, USER_B);

		await intended(tab, async () => {
			await tab.goBack({ waitUntil: 'commit' });
			await tab.waitForFunction(() => location.pathname.startsWith('/chat'));
		});
		const visibleText = () =>
			tab.evaluate(() => {
				const log = document.querySelector('.chat-messages') as HTMLElement | null;
				return log && getComputedStyle(log).visibility !== 'hidden' ? log.innerText : '';
			});
		const samples: string[] = [];
		for (let i = 0; i < 12; i += 1) {
			samples.push(await visibleText());
			await tab.waitForTimeout(250);
		}
		const fromBfcache = await tab.evaluate(() => (window as unknown as { __fromBfcache?: boolean }).__fromBfcache);
		expect(fromBfcache, 'sidan ska komma från bakåt-cachen för att testet ska pröva rätt sak').toBe(true);
		// Kontrollen efter återställningen är klar: sessionen har lästs som konto B,
		// B:s historik är läst och vyn visas igen. Först då bedöms det sista provet.
		await expect.poll(() => count(tab, '__testSessionChecks', { user: USER_B, phase: 'done' }), { timeout: 15_000 })
			.toBeGreaterThanOrEqual(1);
		await historyReadDone(tab, USER_B);
		await expect.poll(() => tab.locator('textarea').first().isVisible(), { timeout: 15_000 }).toBe(true);
		samples.push(await visibleText());
		await expectIntactChatView(tab);
		for (const sample of samples) expect(sample).not.toContain(SECRET_A);
		await context.close();
	}, 90_000);

	it('bakåt-cachen med samma användare: samtalet visas igen efter kontrollen', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await openChat(tab);
		await sendMessage(tab, SECRET_A);
		await expect.poll(() => bodyText(tab)).toContain(`Svar på: ${SECRET_A}`);
		await gotoPage(tab, '/integritet');
		await intended(tab, async () => {
			await tab.goBack({ waitUntil: 'commit' });
			await tab.waitForFunction(() => location.pathname.startsWith('/chat'));
		});
		await expect
			.poll(() =>
				tab.evaluate(() => {
					const log = document.querySelector('.chat-messages') as HTMLElement | null;
					return log && getComputedStyle(log).visibility !== 'hidden' ? log.innerText : '';
				})
			, { timeout: 10_000 })
			.toContain(SECRET_A);
		await context.close();
	}, 90_000);
});

// P3B-01: när kontots sparade historik inte gick att läsa (och ingen lokal
// kopia fanns) blev listan tom, och autosparningen raderade då historiken på
// servern. Ett nytt meddelande skrev dessutom över den. Testerna nedan fäller
// den tidigare implementationen.
describe('läsfel i chatthistoriken (P3B-01)', () => {
	const serverRow = (page: Page, id: string) =>
		page.evaluate((key) => JSON.parse(localStorage.getItem('__test_db_chat_history') || '{}')[key] ?? null, `${id}:allmant`);

	async function seedHistory(page: Page, rows: Record<string, string>, failing: boolean) {
		await gotoPage(page, '/integritet');
		await page.evaluate(([entries, fail]) => {
			const db: Record<string, unknown> = {};
			for (const [id, secret] of Object.entries(entries as Record<string, string>)) {
				db[`${id}:allmant`] = { user_id: id, topic: 'allmant', messages: [{ role: 'user', content: secret }, { role: 'assistant', content: 'Sparat svar' }] };
			}
			localStorage.setItem('__test_db_chat_history', JSON.stringify(db));
			if (fail) localStorage.setItem('__test_fail_history', '1');
			else localStorage.removeItem('__test_fail_history');
		}, [rows, failing] as const);
	}

	it('läsfel vid start raderar inte kontots sparade historik och ett nytt meddelande skriver inte över den', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await seedHistory(tab, { [USER_A]: SECRET_A }, true);
		// openChat väntar tills den misslyckade läsningen är klar. Därefter en
		// observationsperiod där autosparningen inte får radera något.
		await openChat(tab);
		await tab.waitForTimeout(1000);
		expect(JSON.stringify(await serverRow(tab, USER_A))).toContain(SECRET_A);

		await sendMessage(tab, 'NYTT-MEDDELANDE-EFTER-LASFEL');
		await expect.poll(() => bodyText(tab)).toContain('Svar på: NYTT-MEDDELANDE-EFTER-LASFEL');
		await tab.getByRole('status').filter({ hasText: 'Vi kunde inte bekräfta' }).waitFor();
		await tab.waitForTimeout(800);
		expect(JSON.stringify(await serverRow(tab, USER_A))).toContain(SECRET_A);

		// När läsningen fungerar igen visas den sparade historiken
		await tab.evaluate(() => localStorage.removeItem('__test_fail_history'));
		await openChat(tab);
		await expect.poll(() => bodyText(tab), { timeout: 15_000 }).toContain(SECRET_A);
		await context.close();
	}, 90_000);

	it('läsfel vid kontobyte raderar inte det nya kontots sparade historik', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await seedHistory(tab, { [USER_B]: SECRET_B }, false);
		await openChat(tab);
		await sendMessage(tab, SECRET_A);
		await expect.poll(() => bodyText(tab)).toContain(`Svar på: ${SECRET_A}`);

		await tab.evaluate((b) => {
			localStorage.setItem('__test_fail_history', '1');
			(window as unknown as { __testAuth: { switchTo(id: string): void } }).__testAuth.switchTo(b);
		}, USER_B);
		// B:s (misslyckade) historikläsning är klar. Därefter en observationsperiod.
		await authEventHandled(tab, 'SIGNED_IN');
		await historyReadDone(tab, USER_B);
		await expect.poll(() => bodyText(tab)).not.toContain(SECRET_A);
		await tab.waitForTimeout(1000);
		await expectIntactChatView(tab);
		expect(JSON.stringify(await serverRow(tab, USER_B))).toContain(SECRET_B);
		expect(JSON.stringify(await serverRow(tab, USER_B))).not.toContain(SECRET_A);
		await context.close();
	}, 90_000);

	it('efter läsfel och en bekräftad rensning sparas nya meddelanden på servern igen', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await seedHistory(tab, { [USER_A]: SECRET_A }, true);
		await openChat(tab);
		await sendMessage(tab, 'MEDDELANDE-FORE-RENSNING');
		await expect.poll(() => bodyText(tab)).toContain('Svar på: MEDDELANDE-FORE-RENSNING');

		// Anslutningen fungerar igen. Användaren rensar historiken själv.
		await tab.evaluate(() => localStorage.removeItem('__test_fail_history'));
		await tab.getByRole('button', { name: 'Rensa den laddade chatthistoriken' }).click();
		await expect.poll(async () => serverRow(tab, USER_A)).toBeNull();

		await sendMessage(tab, 'MEDDELANDE-EFTER-RENSNING');
		await expect.poll(async () => JSON.stringify(await serverRow(tab, USER_A))).toContain('Svar på: MEDDELANDE-EFTER-RENSNING');
		await context.close();
	}, 90_000);

	it('utan läsfel sparas nya meddelanden som förut (kontroll av att autosparningen fungerar)', async () => {
		const context = await newContext(USER_A);
		const tab = await context.newPage();
		await seedHistory(tab, { [USER_A]: SECRET_A }, false);
		await openChat(tab);
		await expect.poll(() => bodyText(tab), { timeout: 15_000 }).toContain(SECRET_A);
		await sendMessage(tab, 'NYTT-SPARAT-MEDDELANDE');
		await expect.poll(async () => JSON.stringify(await serverRow(tab, USER_A))).toContain('Svar på: NYTT-SPARAT-MEDDELANDE');
		expect(JSON.stringify(await serverRow(tab, USER_A))).toContain(SECRET_A);
		await context.close();
	}, 90_000);
});

it.each(['network', '403', '503'])('visar obekräftad historiksynk (%s) tills servern accepterar en senare synk', async (failure) => {
	const context = await newContext(USER_A);
	try {
		const tab = await context.newPage();
		await tab.setViewportSize({ width: 360, height: 800 });
		await openChat(tab);
		await tab.evaluate((mode) => localStorage.setItem('__test_fail_sync', mode), failure);
		await sendMessage(tab, 'Syntetiskt innehåll vid synkfel');
		const notice = tab.getByRole('status').filter({ hasText: 'Vi kunde inte bekräfta' });
		await notice.waitFor();
		expect(await notice.innerText()).toContain('sparades på ditt konto');
		expect(await bodyText(tab)).toContain('Svar på: Syntetiskt innehåll vid synkfel');
		expect(await tab.evaluate(() => localStorage.getItem('__test_db_chat_history'))).toBeNull();
		expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

		await tab.evaluate(() => localStorage.removeItem('__test_fail_sync'));
		const input = tab.getByLabel('Skriv ditt meddelande');
		await input.fill('Syntetiskt innehåll efter återhämtning');
		await input.press('Tab');
		expect(await tab.evaluate(() => document.activeElement?.matches(':focus-visible'))).toBe(true);
		await sendMessage(tab, 'Syntetiskt innehåll efter återhämtning');
		await notice.waitFor({ state: 'hidden' });
		await expect.poll(() => tab.evaluate(() => localStorage.getItem('__test_db_chat_history')))
			.toContain('Syntetiskt innehåll efter återhämtning');
	} finally {
		await context.close();
	}
}, 60_000);

it.each(['bytt konto', 'utloggad'])('ignorerar svar från en pågående synk efter %s', async (change) => {
	const context = await newContext(USER_A);
	try {
		const tab = await context.newPage();
		await openChat(tab);
		await tab.evaluate(() => {
			localStorage.setItem('__test_fail_sync', '503');
			localStorage.setItem('__test_delays', JSON.stringify({ sync: 2500 }));
		});
		await sendMessage(tab, SECRET_A);
		await tab.waitForFunction(() => (window as unknown as { __testPendingSync?: boolean }).__testPendingSync);
		await tab.evaluate(({ change, otherUser }) => {
			const auth = (window as unknown as { __testAuth: { switchTo(id: string): void; expire(): void } }).__testAuth;
			if (change === 'bytt konto') auth.switchTo(otherUser);
			else auth.expire();
		}, { change, otherUser: USER_B });
		await expect.poll(() => bodyText(tab)).not.toContain(SECRET_A);
		await tab.waitForFunction(() => !(window as unknown as { __testPendingSync?: boolean }).__testPendingSync);
		expect(await tab.getByRole('status').filter({ hasText: 'Vi kunde inte bekräfta' }).count()).toBe(0);
	} finally {
		await context.close();
	}
}, 60_000);

it('behåller ett konfliktdrabbat samtal utan att skriva över den andra flikens historik', async () => {
	const context = await newContext(USER_A);
	try {
		const first = await context.newPage();
		const second = await context.newPage();
		await openChat(first);
		await openChat(second);
		await sendMessage(first, 'Syntetisk tur i första fliken');
		const stored = () => first.evaluate(() => localStorage.getItem('__test_db_chat_history'));
		await expect.poll(stored).toContain('Syntetisk tur i första fliken');
		const saved = await stored();
		await sendMessage(second, 'Syntetisk tur i andra fliken');
		const notice = second.getByRole('status').filter({ hasText: 'Chatthistoriken på ditt konto har ändrats' });
		await notice.waitFor();
		expect(await bodyText(second)).toContain('Svar på: Syntetisk tur i andra fliken');
		await sendMessage(second, 'Fortsättning i andra fliken');
		await expect.poll(() => bodyText(second)).toContain('Svar på: Fortsättning i andra fliken');
		expect(await notice.isVisible()).toBe(true);
		expect(await stored()).toBe(saved);
	} finally {
		await context.close();
	}
}, 60_000);

it.each([null, USER_A])('old chat requests are rejected and the loaded client can send (account: %s)', async (userId) => {
	const context = await newContext(userId);
	try {
		const tab = await context.newPage();
		await gotoPage(tab, CHAT);
		const old = await tab.evaluate(async () => {
			const res = await fetch('/api/chat', {
				method: 'POST', headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ message: 'Gammal syntetisk klient' })
			});
			return { status: res.status, body: await res.json() };
		});
		expect(old.status).toBe(409);
		expect(old.body.code).toBe('CHAT_RELOAD_REQUIRED');
		expect(receivedContext).toBeUndefined();
		await tab.waitForFunction(() => (window as unknown as { testHydrated?: boolean }).testHydrated === true);
		const field = tab.locator('textarea').first();
		await expect.poll(() => field.isEnabled()).toBe(true);
		await sendMessage(tab, 'Ny syntetisk klient');
		await expect.poll(() => bodyText(tab)).toContain('Svar på: Ny syntetisk klient');
	} finally {
		await context.close();
	}
}, 30_000);

it('active clear fences a pending sync from another tab and preserves that tab’s draft', async () => {
	const context = await newContext(USER_A);
	try {
		const sender = await context.newPage();
		await openChat(sender);
		await sendMessage(sender, 'Syntetisk historik före rensning');
		await expect.poll(() => bodyText(sender)).toContain('Svar på: Syntetisk historik före rensning');
		const clearer = await context.newPage();
		await openChat(clearer);
		await expect.poll(() => bodyText(clearer)).toContain('Syntetisk historik före rensning');
		await sender.evaluate(() => localStorage.setItem('__test_delays', JSON.stringify({ sync: 2500 })));
		await sendMessage(sender, 'Försenad syntetisk synk');
		await sender.waitForFunction(() => (window as unknown as { __testPendingSync?: boolean }).__testPendingSync);
		await sender.locator('textarea').first().fill('Oskickat syntetiskt utkast');
		await clearer.getByRole('button', { name: 'Rensa den laddade chatthistoriken' }).click();
		await expect.poll(() => bodyText(sender)).not.toContain('Försenad syntetisk synk');
		await sender.waitForFunction(() => !(window as unknown as { __testPendingSync?: boolean }).__testPendingSync);
		expect(await sender.locator('textarea').first().inputValue()).toBe('Oskickat syntetiskt utkast');
		expect(await sender.evaluate((key) => JSON.parse(localStorage.getItem('__test_db_chat_history') ?? '{}')[key], USER_A + ':allmant')).toBeUndefined();
	} finally {
		await context.close();
	}
}, 30_000);

it('F10A: shows blocked turns without sending or storing them as resume history', async () => {
	const context = await newContext(USER_A);
	try {
		const page = await context.newPage();
		await openChat(page);
		const historySnapshot = () => page.evaluate((key) => ({
			local: localStorage.getItem(key),
			sync: localStorage.getItem('__test_db_chat_history')
		}), `chat_history_allmant_${USER_A}`);
		await sendMessage(page, 'Syntetisk tillåten inledning');
		await page.getByText('Svar på: Syntetisk tillåten inledning', { exact: true }).waitFor();
		await expect.poll(async () => (await historySnapshot()).sync).toContain('Syntetisk tillåten inledning');
		const before = await historySnapshot();

		await sendMessage(page, BLOCKED_TURN);
		await page.getByText(SAFETY_REPLY, { exact: true }).waitFor();
		expect(await page.getByText(BLOCKED_TURN, { exact: true }).count()).toBe(1);
		expect(await historySnapshot()).toEqual(before);

		await sendMessage(page, 'Syntetisk tillåten fortsättning');
		await page.getByText('Svar på: Syntetisk tillåten fortsättning', { exact: true }).waitFor();
		expect(JSON.stringify(receivedContext)).toContain('Syntetisk tillåten inledning');
		expect(JSON.stringify(receivedContext)).not.toContain(BLOCKED_TURN);
		expect(JSON.stringify(receivedContext)).not.toContain(SAFETY_REPLY);
		await expect.poll(async () => (await historySnapshot()).sync).toContain('Syntetisk tillåten fortsättning');
		for (const serialized of Object.values(await historySnapshot())) {
			expect(serialized).not.toContain(BLOCKED_TURN);
			expect(serialized).not.toContain(SAFETY_REPLY);
		}

		await intended(page, () => page.reload());
		await page.getByText('Svar på: Syntetisk tillåten fortsättning', { exact: true }).waitFor();
		expect(await page.getByText(BLOCKED_TURN, { exact: true }).count()).toBe(0);
		expect(await page.getByText(SAFETY_REPLY, { exact: true }).count()).toBe(0);
	} finally {
		await context.close();
	}
});

// Vakten själv: en omladdning som testet inte begärt (här location.reload(),
// som när utvecklingsservern laddar om sidan) ska registreras och fälla de
// negativa kontrollerna. Utan det här testet kunde vakten tyst sluta fungera.
it('navigeringsvakten upptäcker en omladdning som testet inte begärt', async () => {
	guardSelfTest = true;
	const context = await newContext(USER_A);
	try {
		const tab = await context.newPage();
		await openChat(tab);
		expect(unexpectedNavigations(tab)).toEqual([]);
		// Avsiktlig navigering räknas inte
		await intended(tab, () => tab.reload());
		expect(unexpectedNavigations(tab)).toEqual([]);
		// Oavsiktlig omladdning från sidan själv
		await tab.evaluate(() => setTimeout(() => location.reload(), 0));
		await expect.poll(() => unexpectedNavigations(tab).length).toBe(1);
		expect(unexpectedNavigations(tab)[0]).toBe(base + CHAT);
		await tab.waitForFunction(() => (window as unknown as { testHydrated?: boolean }).testHydrated === true);
		await expect(expectIntactChatView(tab)).rejects.toThrow('oväntad omladdning');
	} finally {
		await context.close();
	}
}, 60_000);

describe('när AI-tjänsten inte svarar', () => {
	const support = (page: Page) => page.getByRole('group', { name: 'Stöd av en människa' });

	it('visar gästen vägar till mänskligt stöd och behåller texten', async () => {
		const context = await newContext(null);
		const page = await context.newPage();
		await openChat(page);
		expect(await support(page).count()).toBe(0);

		await sendMessage(page, AI_DOWN_TURN);
		await expect.poll(() => bodyText(page)).toContain(AI_DOWN_ERROR);
		expect(await page.locator('textarea').first().inputValue()).toBe(AI_DOWN_TURN);
		await support(page).waitFor({ state: 'visible', timeout: 5_000 });
		const links = await support(page).getByRole('link').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
		expect(links).toEqual(['tel:112', 'tel:90101', 'https://stodlinjer.se']);

		// Stödet försvinner när ett nytt svar kommer
		await sendMessage(page, 'Nytt försök');
		await expect.poll(() => bodyText(page)).toContain('Svar på: Nytt försök');
		expect(await support(page).count()).toBe(0);
		await context.close();
	}, 60_000);

	it('visar svensk text och samma stöd när servern inte går att nå', async () => {
		const context = await newContext(null);
		const page = await context.newPage();
		await openChat(page);
		await context.setOffline(true);
		await sendMessage(page, 'Hej');
		await expect.poll(() => bodyText(page), { timeout: 5_000 }).toContain('Något gick fel. Försök igen om en stund.');
		await support(page).waitFor({ state: 'visible', timeout: 5_000 });
		expect(await bodyText(page)).not.toContain('Failed to fetch');
		await context.close();
	}, 60_000);
});
