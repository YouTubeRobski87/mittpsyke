import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	createServiceClient: vi.fn(),
	createTokenClient: vi.fn(),
	generateAIText: vi.fn(),
	hasDiaryAiConsent: vi.fn()
}));

vi.mock('$lib/server/supabase-admin', () => ({
	createServiceClient: mocks.createServiceClient,
	createTokenClient: mocks.createTokenClient
}));

vi.mock('$lib/server/diary-ai-consent', () => ({
	hasDiaryAiConsent: mocks.hasDiaryAiConsent
}));

vi.mock('$lib/server/ai/text-generation', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/server/ai/text-generation')>();
	return { ...actual, generateAIText: mocks.generateAIText };
});

import { POST as reflectPost } from './reflect/+server';

function reflectRequest(headers: HeadersInit = {}) {
	return new Request('http://localhost/api/diary/reflect', {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...headers },
		body: JSON.stringify({
			text: 'Jag har haft en lång dag och känner mig både trött och orolig för veckan som kommer.'
		})
	});
}

function authenticatedUser(metadata: unknown = {}) {
	return { id: 'user-1', user_metadata: metadata };
}

function reflectEvent(metadata: unknown = {}, headers: HeadersInit = {}) {
	return {
		request: reflectRequest(headers),
		locals: {
			supabase: {
				auth: {
					getUser: vi.fn().mockResolvedValue({
						data: { user: authenticatedUser(metadata) },
						error: null
					})
				}
			}
		}
	} as unknown as Parameters<typeof reflectPost>[0];
}

describe('server-owned diary AI consent', () => {
	beforeEach(() => {
		mocks.createServiceClient.mockReset();
		mocks.createTokenClient.mockReset();
		mocks.generateAIText.mockReset();
		mocks.hasDiaryAiConsent.mockReset();
		mocks.createServiceClient.mockReturnValue({});
		mocks.generateAIText.mockResolvedValue({ text: 'Ta ett lugnt andetag.' });
		mocks.hasDiaryAiConsent.mockResolvedValue(true);
	});

	it('allows the diary AI endpoint only after the shared server consent check succeeds', async () => {
		const reflectResponse = await reflectPost(reflectEvent());

		expect(reflectResponse.status).toBe(200);
		expect(mocks.hasDiaryAiConsent).toHaveBeenCalledTimes(3);
		for (let call = 1; call <= 3; call++) {
			expect(mocks.hasDiaryAiConsent).toHaveBeenNthCalledWith(call, {}, 'user-1');
		}
		expect(mocks.generateAIText).toHaveBeenCalledTimes(1);
	});

	it('blocks a consent header alone before any provider call', async () => {
		mocks.hasDiaryAiConsent.mockResolvedValue(false);

		const response = await reflectPost(
			reflectEvent({}, { 'x-mittpsyke-sensitive-consent': '2026-04-29' })
		);

		expect(response.status).toBe(403);
		expect(mocks.generateAIText).not.toHaveBeenCalled();
	});

	it('blocks a request with no server row before any provider call', async () => {
		mocks.hasDiaryAiConsent.mockResolvedValue(false);

		const response = await reflectPost(reflectEvent());

		expect(response.status).toBe(403);
		expect(mocks.generateAIText).not.toHaveBeenCalled();
	});

	it('closes the V2 gap: valid-looking user metadata alone is blocked', async () => {
		mocks.hasDiaryAiConsent.mockResolvedValue(false);

		const response = await reflectPost(
			reflectEvent({
				health_data_processing_consent: {
					accepted: true,
					type: 'health_data_processing',
					policy_version: '2026-04-29',
					timestamp: '2026-08-15T08:00:00.000Z'
				}
			})
		);

		expect(response.status).toBe(403);
		expect(mocks.generateAIText).not.toHaveBeenCalled();
	});

	it('keeps local-only diary storage free of server and AI requests', () => {
		const source = readFileSync(new URL('../../../lib/diary-draft.ts', import.meta.url), 'utf8');

		expect(source).not.toMatch(/fetch\(|supabase|openai/i);
	});

	it('does not add diary AI consent to ordinary diary saving', () => {
		const source = readFileSync(new URL('./create/+server.ts', import.meta.url), 'utf8');

		expect(source).not.toContain('hasDiaryAiConsent');
		expect(source).not.toContain('user_ai_consents');
	});
});
