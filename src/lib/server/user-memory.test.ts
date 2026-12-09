import { expect, it, vi } from 'vitest';
import { formatMemoriesForPrompt, refreshUserMemories, type MemoryHistoryMessage } from './user-memory';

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
		client: { from: () => query } as unknown as Parameters<typeof refreshUserMemories>[0]['client'],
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
