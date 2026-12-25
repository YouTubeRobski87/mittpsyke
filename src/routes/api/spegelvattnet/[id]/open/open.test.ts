import { describe, expect, it, vi } from 'vitest';
import { POST } from './+server';

// Att öppna en reflektion markerar den som öppnad och gör inget annat. Tidigare
// registrerades även veckonärvaro här.

type Result = { data: { id: string } | null; error: { message: string } | null };

function setup(result: Result, user: { id: string } | null = { id: 'user-1' }) {
	const filters: [string, unknown][] = [];
	const update = vi.fn();
	const rpc = vi.fn();
	const query = {
		update: (values: unknown) => (update(values), query),
		eq: (column: string, value: unknown) => (filters.push([column, value]), query),
		select: () => query,
		maybeSingle: async () => result
	};
	const supabase = {
		auth: { getUser: async () => ({ data: { user }, error: null }) },
		from: vi.fn(() => query),
		rpc
	};
	const event = { locals: { supabase }, params: { id: 'reflektion-1' } } as unknown as Parameters<typeof POST>[0];
	return { event, supabase, filters, update, rpc };
}

describe('POST /api/spegelvattnet/[id]/open', () => {
	it('öppnar bara användarens egen, färdiga reflektion och registrerar inget mer', async () => {
		const { event, supabase, filters, update, rpc } = setup({ data: { id: 'reflektion-1' }, error: null });
		const response = await POST(event);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ success: true });
		expect(update).toHaveBeenCalledWith({ opened_at: expect.any(String), status: 'opened' });
		expect(filters).toEqual([['id', 'reflektion-1'], ['user_id', 'user-1'], ['status', 'ready']]);
		expect(supabase.from.mock.calls).toEqual([['weekly_reflections']]);
		expect(rpc).not.toHaveBeenCalled();
	});

	it('svarar 404 när ingen egen rad träffas', async () => {
		expect((await POST(setup({ data: null, error: null }).event)).status).toBe(404);
	});

	it('kräver inloggning', async () => {
		expect((await POST(setup({ data: null, error: null }, null).event)).status).toBe(401);
	});

	it('svarar 500 vid databasfel', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect((await POST(setup({ data: null, error: { message: 'fel' } }).event)).status).toBe(500);
	});
});
