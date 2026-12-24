import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAT_PROTOCOL_HEADER, CHAT_PROTOCOL_VERSION } from '$lib/chat/chat-protocol';
import { SENSITIVE_CONSENT_HEADER, SENSITIVE_CONSENT_VERSION } from '$lib/consent';
import { CRISIS_RESPONSE } from '$lib/ai/crisis-responses';

const mocks = vi.hoisted(() => ({
	createClient: vi.fn(),
	generateAIText: vi.fn(),
	env: {} as Record<string, string | undefined>
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
vi.mock('$lib/server/ai/text-generation', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/server/ai/text-generation')>();
	return { ...actual, generateAIText: mocks.generateAIText };
});

import { POST } from './+server';

const CRISIS = 'jag vill dö';
const ALL_HEADERS = {
	[CHAT_PROTOCOL_HEADER]: CHAT_PROTOCOL_VERSION,
	[SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION
};

function send(body: string, headers: Record<string, string> = ALL_HEADERS) {
	const request = new Request('http://localhost/api/chat', {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...headers },
		body
	});
	return POST({ request, getClientAddress: () => '127.0.0.1', cookies: { get: () => undefined } } as unknown as Parameters<
		typeof POST
	>[0]);
}
const message = (text: string) => JSON.stringify({ message: text });

describe('krissvaret går före alla andra kontroller i chatten', () => {
	beforeEach(() => {
		mocks.createClient.mockReset();
		mocks.generateAIText.mockReset();
		delete mocks.env.CHAT_WRITES_PAUSED;
	});

	it.each([
		['en flik med äldre chattversion', { [SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION }, false],
		['en pausad chatt', ALL_HEADERS, true],
		['saknat samtycke', { [CHAT_PROTOCOL_HEADER]: CHAT_PROTOCOL_VERSION }, false]
	])('svarar med krisinformation vid %s', async (_name, headers, paused) => {
		if (paused) mocks.env.CHAT_WRITES_PAUSED = 'true';

		const response = await send(message(CRISIS), headers);

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({ reply: CRISIS_RESPONSE, crisis: true, conversationId: null });
		expect(mocks.generateAIText).not.toHaveBeenCalled();
		expect(mocks.createClient).not.toHaveBeenCalled();
	});

	it('behåller spärrarna för vanliga och ogiltiga meddelanden', async () => {
		const oldTab = { [SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION };
		for (const body of [message('hej'), '{', 'null', '[]', '{}']) {
			const response = await send(body, oldTab);
			expect(response.status).toBe(409);
			expect(await response.json()).toMatchObject({ code: 'CHAT_RELOAD_REQUIRED' });
		}
		expect((await send(message('hej'), { [CHAT_PROTOCOL_HEADER]: CHAT_PROTOCOL_VERSION })).status).toBe(403);
		for (const body of ['{', 'null', '[]', '{}']) expect((await send(body)).status).toBe(400);

		mocks.env.CHAT_WRITES_PAUSED = 'true';
		expect((await send(message('hej'))).status).toBe(503);
		expect(mocks.generateAIText).not.toHaveBeenCalled();
	});
});
