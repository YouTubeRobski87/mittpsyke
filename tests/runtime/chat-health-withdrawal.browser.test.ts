import { once } from 'node:events';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { expect, it, vi } from 'vitest';
import { createHealthConsentRecord, SENSITIVE_CONSENT_HEADER, SENSITIVE_CONSENT_VERSION } from '$lib/consent';
import { CHAT_PROTOCOL_HEADER, CHAT_PROTOCOL_VERSION } from '$lib/chat/chat-protocol';
import { POST as chat } from '../../src/routes/api/chat/+server';

const mocks = vi.hoisted(() => ({
	generate: vi.fn(),
	getUser: vi.fn(),
	insert: vi.fn(),
	createClient: vi.fn()
}));

vi.mock('@supabase/supabase-js', async (original) => ({
	...await original<typeof import('@supabase/supabase-js')>(),
	createClient: mocks.createClient
}));
vi.mock('$env/dynamic/private', () => ({
	env: { SUPABASE_URL: 'https://supabase.invalid', SUPABASE_ANON_KEY: 'test-fixture' }
}));
vi.mock('$lib/server/chat-ai-consent', async (original) => ({
	...await original<typeof import('$lib/server/chat-ai-consent')>(),
	hasChatAiConsent: async () => true
}));
vi.mock('$lib/server/supabase-admin', async (original) => ({
	...await original<typeof import('$lib/server/supabase-admin')>(),
	createServiceClient: () => ({})
}));
vi.mock('$lib/server/funnel-events', () => ({
	recordMeaningfulReflectionMilestones: async () => {}
}));
vi.mock('$lib/server/ai/text-generation', async (original) => ({
	...await original<typeof import('$lib/server/ai/text-generation')>(),
	generateAIText: mocks.generate, hasConfiguredTextProvider: () => true
}));

it('rejects new AI work from an old tab after health consent is withdrawn', async () => {
	let consent: ReturnType<typeof createHealthConsentRecord> | null = createHealthConsentRecord();
	mocks.getUser.mockImplementation(async () => ({
		data: { user: { id: 'fixture-account', user_metadata: { health_data_processing_consent: consent } } },
		error: null
	}));
	const history = { order: () => history, limit: async () => ({ data: [], error: null }) };
	mocks.insert.mockResolvedValue({ error: null });
	mocks.createClient.mockReturnValue({
		auth: { getUser: mocks.getUser },
		from: (table: string) => {
			if (table === 'conversations') {
				return { select: () => ({ eq: () => ({ eq: () => ({
					maybeSingle: async () => ({ data: { id: '11111111-1111-4111-8111-111111111111', category: 'A' }, error: null })
				}) }) }) };
			}
			if (table === 'messages') return { select: () => ({ eq: () => history }), insert: mocks.insert };
			return { select: () => ({ eq: () => ({ order: () => history }) }) };
		}
	});

	let complete: (result: { text: string }) => void = () => {};
	mocks.generate.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
	mocks.generate.mockResolvedValue({ text: 'Syntetiskt svar efter nytt val.' });

	const server = createServer(async (req, res) => {
		try {
			if (req.url === '/fixture/withdraw' && req.method === 'POST') {
				consent = null;
				res.writeHead(204).end();
				return;
			}
			if (req.url === '/fixture/grant' && req.method === 'POST') {
				consent = createHealthConsentRecord(new Date(Date.now() + 1000).toISOString());
				res.writeHead(204).end();
				return;
			}
			if (req.url !== '/api/chat') {
				res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Fixture</title>');
				return;
			}

			const chunks: Buffer[] = [];
			for await (const chunk of req) chunks.push(chunk);
			const response = await chat({
				request: new Request('http://localhost/api/chat', {
					method: 'POST',
					headers: new Headers(req.headers as Record<string, string>),
					body: Buffer.concat(chunks).toString()
				}),
				getClientAddress: () => '127.0.0.1'
			} as Parameters<typeof chat>[0]);
			res.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text());
		} catch {
			res.writeHead(500).end();
		}
	});
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');
	const address = server.address();
	if (!address || typeof address === 'string') throw new Error('Missing fixture address');
	const base = 'http://127.0.0.1:' + address.port;
	const browser = await chromium.launch({
		executablePath: process.env.CHROME_BIN ?? (process.platform === 'win32'
			? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome')
	});
	try {
		const context = await browser.newContext();
		await context.route('**/*', (route) =>
			new URL(route.request().url()).origin === base ? route.continue() : route.abort());
		const oldTab = await context.newPage();
		const settingsTab = await context.newPage();
		await Promise.all([oldTab.goto(base), settingsTab.goto(base)]);
		const send = () => oldTab.evaluate(async (headers) => {
			const response = await fetch('/api/chat', {
				method: 'POST',
				headers: { authorization: 'Bearer old-tab-token', ...headers, 'content-type': 'application/json' },
				body: JSON.stringify({ message: 'Jag har haft en lång vecka på jobbet.', category: 'A', conversationId: '11111111-1111-4111-8111-111111111111' })
			});
			return { status: response.status, text: await response.text() };
		}, { [SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION, [CHAT_PROTOCOL_HEADER]: CHAT_PROTOCOL_VERSION });
		const inFlight = send();
		await expect.poll(() => mocks.generate.mock.calls.length).toBe(1);
		expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({ maxRetries: 0 }));
		expect(await settingsTab.evaluate(() => fetch('/fixture/withdraw', { method: 'POST' }).then(r => r.status))).toBe(204);
		expect((await send()).status).toBe(403);
		expect(mocks.generate).toHaveBeenCalledTimes(1);

		// Även ett nytt giltigt val får inte göra ett gammalt svar användbart.
		expect(await settingsTab.evaluate(() => fetch('/fixture/grant', { method: 'POST' }).then(r => r.status))).toBe(204);
		complete({ text: 'Syntetiskt svar från det gamla anropet.' });
		expect(await inFlight).toMatchObject({ status: 403 });
		expect(mocks.insert.mock.calls.some(([row]) => row.role === 'assistant')).toBe(false);
		expect((await send()).status).toBe(200);
		expect(mocks.generate).toHaveBeenCalledTimes(2);
	} finally {
		complete({ text: 'Avslutat syntetiskt anrop.' });
		await browser.close();
		await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
	}
}, 30000);
