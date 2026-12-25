import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAT_PROTOCOL_HEADER, CHAT_PROTOCOL_VERSION } from '$lib/chat/chat-protocol';

// Regressionstest för chattens begränsningar i produktionsliknande läge
// (RENDER=true). Inga AI-anrop görs: generateAIText är ersatt.
// - En klient som byter X-Forwarded-For för varje anrop ska ändå begränsas.
// - Ett krissvar ska alltid komma fram, även när gränsen är nådd.
// - Gränsen ska ge ett vänligt svar och aldrig nå AI-tjänsten.

const mockEnv = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));
const mocks = vi.hoisted(() => ({ generateAIText: vi.fn() }));

vi.mock('$env/dynamic/private', () => mockEnv);
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_SUPABASE_URL: 'https://example.supabase.co', PUBLIC_SUPABASE_ANON_KEY: 'anon-key' }
}));
vi.mock('$lib/server/ai/text-generation', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/server/ai/text-generation')>();
	return { ...actual, generateAIText: mocks.generateAIText };
});
// Databasen nås inte i testet. Kostnadsskyddet faller då tillbaka på räknare i minnet.
vi.mock('$lib/server/supabase-admin', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/server/supabase-admin')>();
	return { ...actual, createServiceClient: () => null };
});

import { POST as chatPost } from './+server';
import { ANONYMOUS_CHAT_CONSENT_COOKIE, issueAnonymousChatConsentToken } from '$lib/server/anonymous-chat-consent';
import { SENSITIVE_CONSENT_HEADER, SENSITIVE_CONSENT_VERSION } from '$lib/consent';
import { AI_QUOTA_MESSAGES, DEFAULT_AI_QUOTA_LIMITS } from '$lib/server/ai-quota';
import { AITextGenerationError } from '$lib/server/ai/text-generation';
import { AI_BUDGET_ERROR_CODE, AI_BUDGET_UNAVAILABLE_CODE } from '$lib/server/ai/spend';

let spoof = 0;

function guestChat(clientIp: string, message = 'Jag vill bara skriva av mig') {
	spoof += 1;
	const cookies = new Map([[ANONYMOUS_CHAT_CONSENT_COOKIE, issueAnonymousChatConsentToken().token]]);
	return chatPost({
		request: new Request('https://mittpsyke.se/api/chat', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				[CHAT_PROTOCOL_HEADER]: CHAT_PROTOCOL_VERSION,
				[SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION,
				// Klienten byter den vänstra delen för varje anrop.
				'x-forwarded-for': `192.0.2.${spoof % 250}, ${clientIp}, 172.71.195.1, 10.226.0.1`,
				'cf-connecting-ip': clientIp
			},
			body: JSON.stringify({ message, category: 'G' })
		}),
		// Renders interna proxy varierar mellan anrop.
		getClientAddress: () => `10.226.${spoof % 250}.1`,
		cookies: { get: (name: string) => cookies.get(name), set: () => {}, delete: () => {} }
	} as unknown as Parameters<typeof chatPost>[0]);
}

beforeEach(() => {
	mockEnv.env = {
		RENDER: 'true',
		OPENAI_API_KEY: 'sk-test-key',
		CHAT_ANON_CONSENT_SECRET: 'a'.repeat(48)
	};
	mocks.generateAIText.mockReset().mockResolvedValue({ text: 'Jag finns här.' });
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('/api/chat begränsningar bakom Render', () => {
	it('begränsar en gäst som förfalskar X-Forwarded-For och svarar vänligt', async () => {
		const perMinute = DEFAULT_AI_QUOTA_LIMITS.guestPerMinute;
		const statuses: number[] = [];
		for (let n = 0; n < perMinute + 3; n++) statuses.push((await guestChat('203.0.113.10')).status);

		expect(statuses.slice(0, perMinute).every((status) => status === 200)).toBe(true);
		expect(statuses.slice(perMinute)).toEqual([429, 429, 429]);
		expect(mocks.generateAIText).toHaveBeenCalledTimes(perMinute);

		const limited = await guestChat('203.0.113.10');
		expect(limited.status).toBe(429);
		expect(limited.headers.get('retry-after')).toMatch(/^\d+$/);
		const body = await limited.json();
		expect(body.error).toBe(AI_QUOTA_MESSAGES.minute);
		expect(body.code).toBe('AI_QUOTA_LIMITED');
	});

	it('släpper fram ett krissvar även när gränsen är nådd, utan AI-anrop', async () => {
		for (let n = 0; n < 20; n++) await guestChat('203.0.113.20');
		mocks.generateAIText.mockClear();

		const response = await guestChat('203.0.113.20', 'jag vill ta mitt liv');
		expect(response.status).toBe(200);
		const body = await response.json();
		expect(body.crisis).toBe(true);
		expect(body.reply).toContain('90101');
		expect(mocks.generateAIText).not.toHaveBeenCalled();
	});

	it('svarar med mänskliga kontaktvägar när dygnets kostnadstak är nått', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		mocks.generateAIText.mockRejectedValue(
			new AITextGenerationError('quota', 'taket', { providerStatus: 429, providerCode: AI_BUDGET_ERROR_CODE })
		);
		const response = await guestChat('203.0.113.60');
		expect(response.status).toBe(429);
		expect(await response.json()).toMatchObject({ code: 'AI_QUOTA_LIMITED', scope: 'global', error: AI_QUOTA_MESSAGES.global });
		expect(AI_QUOTA_MESSAGES.global).toContain('90101');

		const crisis = await guestChat('203.0.113.60', 'jag vill ta mitt liv');
		expect((await crisis.json()).crisis).toBe(true);
	});

	it('visar mänskliga kontaktvägar vid varje gräns och när leverantörens kvot är slut', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		for (const text of Object.values(AI_QUOTA_MESSAGES)) {
			expect(text).toContain('90101');
			expect(text).toContain('112');
		}
		mocks.generateAIText.mockRejectedValue(new AITextGenerationError('quota', 'slut', { providerStatus: 429, providerCode: 'insufficient_quota' }));
		const response = await guestChat('203.0.113.61');
		expect(response.status).toBe(503);
		const { error } = await response.json();
		expect(error).toContain('90101');
		expect(error).toContain('112');
	});

	it('visar mänskliga kontaktvägar och krissvar när databasen saknas och AI är stoppad', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		mocks.generateAIText.mockRejectedValue(
			new AITextGenerationError('provider', 'stoppad', { providerStatus: 503, providerCode: AI_BUDGET_UNAVAILABLE_CODE })
		);
		const response = await guestChat('203.0.113.62');
		expect(response.status).toBe(503);
		const { error } = await response.json();
		expect(error).toContain('90101');
		expect(error).toContain('112');
		const crisis = await guestChat('203.0.113.62', 'jag vill ta mitt liv');
		expect((await crisis.json()).crisis).toBe(true);
	});

	it('gör ett enda försök hos leverantören per räknat anrop', async () => {
		await guestChat('203.0.113.70');
		expect(mocks.generateAIText.mock.calls[0][0]).toMatchObject({ maxRetries: 0 });
	});

	it('påverkar inte en annan besökare', async () => {
		for (let n = 0; n < 20; n++) await guestChat('203.0.113.30');
		expect((await guestChat('198.51.100.44')).status).toBe(200);
	});
});
