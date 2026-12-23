import { expect, it, vi } from 'vitest';
import { formatMemoriesForPrompt, loadUserMemories, refreshUserMemories, type MemoryHistoryMessage } from './user-memory';

const mocks = vi.hoisted(() => ({ generate: vi.fn(), insert: vi.fn() }));
vi.mock('$lib/server/ai/text-generation', () => ({ generateAIText: mocks.generate }));
vi.mock('$lib/ai/crisis-guard', () => ({
	resolveDeterministicRiskGuard: (text: string) => text.includes('SYNTHETIC-BLOCKED') ? { crisis: true } : null
}));

it('excludes blocked transcript turns and existing themes from the memory model and rejects blocked output', async () => {
	const old = [
		{ id: 'safe', content: 'Ett tillåtet äldre tema', created_at: '' },
		{ id: 'blocked', content: 'SYNTHETIC-BLOCKED tema', created_at: '' }
	];
	const history: MemoryHistoryMessage[] = [
		{ role: 'user', content: 'SYNTHETIC-BLOCKED tur' },
		{ role: 'assistant', content: 'Tillhörande svar' },
		{ role: 'user', content: 'Första tillåtna turen' },
		{ role: 'user', content: 'Andra tillåtna turen' },
		{ role: 'user', content: 'Tredje tillåtna turen' }
	];
	const query = {
		select: () => query, eq: () => query, order: () => query,
		limit: async () => ({ data: old, error: null }),
		delete: () => query, insert: mocks.insert
	};
	mocks.generate.mockResolvedValue({ text: JSON.stringify({ memories: ['Tillåtet nytt tema', 'SYNTHETIC-BLOCKED modelltext'] }) });
	mocks.insert.mockResolvedValue({ error: null });
	await refreshUserMemories({
		client: { rpc: async () => ({ data: false }), from: () => query } as unknown as Parameters<typeof refreshUserMemories>[0]['client'],
		userId: 'owner', history, hasCurrentConsent: async () => true
	});

	const prompt = mocks.generate.mock.calls[0][0].messages[0].content;
	expect(prompt).toContain('Första tillåtna turen');
	expect(prompt).toContain('Ett tillåtet äldre tema');
	expect(prompt).not.toContain('SYNTHETIC-BLOCKED');
	expect(prompt).not.toContain('Tillhörande svar');
	expect(mocks.insert).toHaveBeenCalledWith([{ user_id: 'owner', content: 'Tillåtet nytt tema' }]);
	expect(formatMemoriesForPrompt(old)).toContain('Ett tillåtet äldre tema');
	expect(formatMemoriesForPrompt(old)).not.toContain('SYNTHETIC-BLOCKED');
});

it.each(['stopped', 'revoked', 'network', 'unknown', 'during', 'revokedDuring'])(
	'prevents background writes (%s)', async (mode) => {
		mocks.generate.mockClear().mockResolvedValue({ text: '{"memories":["Syntetiskt"]}' });
		const query = {
			select: () => query, eq: () => query, order: () => query,
			limit: async () => ({ data: [], error: null }),
			delete: vi.fn(), insert: vi.fn()
		};
		const rpc = async () => {
			if (mode === 'network') throw new Error('synthetic');
			if (mode === 'unknown') return { data: null, error: {} };
			return { data: mode === 'stopped' || (mode === 'during' && mocks.generate.mock.calls.length > 0) };
		};
		await refreshUserMemories({
			client: { rpc, from: () => query } as unknown as Parameters<typeof refreshUserMemories>[0]['client'],
			userId: 'owner',
			history: ['ett','två','tre'].map(content => ({ role: 'user', content })),
			hasCurrentConsent: async () => mode !== 'revoked' && !(mode === 'revokedDuring' && mocks.generate.mock.calls.length)
		});
		expect(mocks.generate).toHaveBeenCalledTimes(['during','revokedDuring'].includes(mode) ? 1 : 0);
		expect(query.delete).not.toHaveBeenCalled();
		expect(query.insert).not.toHaveBeenCalled();
	}
);

it('drops a theme read immediately before another request erased the memory', async () => {
	const query = {
		select: () => query, eq: () => query, order: () => query,
		limit: async () => ({ data: [{ id: 'old', content: 'Syntetiskt gammalt tema', created_at: '' }] })
	};
	const client = { from: () => query, rpc: async () => ({ data: true }) };
	const rows = await loadUserMemories(client as unknown as Parameters<typeof loadUserMemories>[0], 'owner');
	expect(rows).toEqual([]);
	expect(formatMemoriesForPrompt(rows)).toBe('');
});
