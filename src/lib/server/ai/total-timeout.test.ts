import OpenAI from 'openai';
import { describe, expect, it, vi } from 'vitest';
import { OpenAITextProvider } from './providers/openai-text-provider';
import { SpendLedger, createMeteredFetch } from './spend';

// Kör det riktiga OpenAI-SDK:t mot en låtsad fetch. Inga nätverksanrop.
function setup(fetchMock: (init: RequestInit) => Promise<Response>) {
	const send = vi.fn((_url: unknown, init: RequestInit) => fetchMock(init));
	const client = new OpenAI({ apiKey: 'test', fetch: send as never });
	return { send, provider: new OpenAITextProvider(client) };
}

const request = {
	purpose: 'support-chat' as const,
	model: 'gpt-5.4',
	timeoutMs: 25_000,
	maxOutputTokens: 500,
	messages: [{ role: 'user' as const, content: 'Hej' }],
	maxRetries: 0 as const,
	totalTimeoutMs: 80
};

const rejectOnAbort = (signal: AbortSignal) =>
	new Promise<never>((_, reject) =>
		signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
	);

describe('total tidsgräns för AI-anrop', () => {
	it('avbryter när svaret aldrig börjar, efter ett enda försök', async () => {
		const { send, provider } = setup((init) => rejectOnAbort(init.signal!));
		await expect(provider.generate(request)).rejects.toMatchObject({ code: 'timeout' });
		expect(send).toHaveBeenCalledTimes(1);
	}, 2_000);

	it('avbryter även när svaret börjar men stannar halvvägs', async () => {
		const { send, provider } = setup(async (init) => {
			const body = new ReadableStream({
				start(controller) {
					controller.enqueue(new TextEncoder().encode('{"choices":['));
					init.signal!.addEventListener('abort', () =>
						controller.error(new DOMException('Aborted', 'AbortError'))
					);
				}
			});
			return new Response(body, { headers: { 'content-type': 'application/json' } });
		});
		await expect(provider.generate(request)).rejects.toMatchObject({ code: 'timeout' });
		expect(send).toHaveBeenCalledTimes(1);
	}, 2_000);

	it('försöker inte igen efter ett leverantörsfel', async () => {
		const { send, provider } = setup(async () => new Response('{"error":{}}', { status: 503 }));
		await expect(provider.generate(request)).rejects.toMatchObject({ code: 'provider', providerStatus: 503 });
		expect(send).toHaveBeenCalledTimes(1);
	});

	it('gäller även genom kostnadsmätningen, och kostnaden för det avbrutna anropet räknas', async () => {
		let total = 0;
		const store = {
			reserve: async (_day: string, cost: number) => ((total += cost), true),
			settle: async (_day: string, delta: number) => void (total += delta)
		};
		const send = vi.fn(async (_url: unknown, init: RequestInit) =>
			new Response(
				new ReadableStream({
					start: (controller) =>
						init.signal!.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError')))
				}),
				{ headers: { 'content-type': 'application/json' } }
			)
		);
		const metered = createMeteredFetch(new SpendLedger(() => store, () => 5_000_000), send as unknown as typeof fetch);
		const provider = new OpenAITextProvider(new OpenAI({ apiKey: 'test', fetch: metered }));
		await expect(provider.generate(request)).rejects.toMatchObject({ code: 'timeout' });
		expect(send).toHaveBeenCalledTimes(1);
		expect(total).toBeGreaterThan(0);
	}, 2_000);

	it('lämnar ett svar i tid orört', async () => {
		const { provider } = setup(async () =>
			Response.json({ choices: [{ message: { content: 'Jag finns här.' }, finish_reason: 'stop' }] })
		);
		await expect(provider.generate(request)).resolves.toBe('Jag finns här.');
	});
});
