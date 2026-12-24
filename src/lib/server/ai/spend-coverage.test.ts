import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/supabase-admin', () => ({ createServiceClient: () => null }));

import { SpendLedger, createMeteredFetch } from './spend';
import { normalizeOpenAIError } from './providers/openai-text-provider';

const files = (dir: string): string[] =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? files(path) : /\.(ts|js|svelte)$/.test(name) && !/\.(test|spec)\./.test(name) ? [path] : [];
	});
const sources = files('src').map((path) => ({ path: path.replaceAll('\\', '/'), text: readFileSync(path, 'utf8') }));

describe('alla AI-anrop går genom kostnadstaket', () => {
	it('varje OpenAI- och Claude-klient använder den mätta hämtaren', () => {
		const clients = sources.flatMap(({ path, text }) =>
			[...text.matchAll(/new (?:OpenAI|Anthropic)\(([^;]*)/g)].map((m) => ({ path, metered: /fetch: meteredFetch/.test(m[1]) }))
		);
		expect(clients.length).toBeGreaterThanOrEqual(4);
		expect(clients.filter((c) => !c.metered)).toEqual([]);
	});
	it('inget anrop görs direkt mot leverantören', () => {
		const direct = sources.filter(({ path, text }) =>
			!path.endsWith('ai/spend.ts') && /(?<![A-Za-z])fetch\([^)]*(?:chat\/completions|\/v1\/messages|\/embeddings|api\.openai\.com|api\.anthropic\.com)/.test(text)
		);
		expect(direct.map((d) => d.path)).toEqual([]);
	});
});

describe('SDK:ernas egna omförsök', () => {
	const calls = (status: number) => {
		const spent: number[] = [];
		const store = { reserve: async (_d: string, cost: number) => { spent.push(cost); return true; }, settle: async () => {} };
		const send = vi.fn(async () => new Response('{"error":{}}', { status, headers: { 'retry-after-ms': '1' } }));
		return { spent, send, fetch: createMeteredFetch(new SpendLedger(() => store, () => 1e9), send as unknown as typeof fetch) };
	};
	it('varje försök hos OpenAI reserverar sin egen kostnad', async () => {
		const c = calls(500);
		const client = new OpenAI({ apiKey: 'test', fetch: c.fetch });
		await client.chat.completions.create({ model: 'gpt-5.4', max_completion_tokens: 10, messages: [] }).catch(() => {});
		expect(c.send.mock.calls.length).toBe(3);
		expect(c.spent).toHaveLength(3);
	});
	it('varje försök hos Claude reserverar sin egen kostnad', async () => {
		const c = calls(500);
		const client = new Anthropic({ apiKey: 'test', fetch: c.fetch });
		await client.messages.create({ model: 'claude-opus-5', max_tokens: 10, messages: [] }).catch(() => {});
		expect(c.send.mock.calls.length).toBe(3);
		expect(c.spent).toHaveLength(3);
	});
	it('ett nått tak ger inga omförsök och ett begripligt fel', async () => {
		const send = vi.fn();
		const denied = vi.fn(createMeteredFetch(new SpendLedger(() => null, () => 0), send as unknown as typeof fetch));
		const error = await new OpenAI({ apiKey: 'test', fetch: denied as unknown as typeof fetch }).chat.completions
			.create({ model: 'gpt-5.4', max_completion_tokens: 10, messages: [] }).catch((e: unknown) => e);
		expect(denied).toHaveBeenCalledTimes(1);
		expect(send).not.toHaveBeenCalled();
		expect(normalizeOpenAIError(error)).toMatchObject({ code: 'quota', providerCode: 'ai_budget_exceeded' });
	});
});
