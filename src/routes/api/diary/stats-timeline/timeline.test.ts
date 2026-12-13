import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from './+server';

vi.mock('$env/dynamic/private', () => ({ env: {
	SUPABASE_URL: 'https://synthetic.invalid', SUPABASE_ANON_KEY: 'synthetic-key'
} }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));

const request = new Request('https://synthetic.invalid/api/diary/stats-timeline', {
	headers: { authorization: 'Bearer test-token' }
});

function respond(count: number | null, error = false) {
	vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		if (url.pathname === '/auth/v1/user') return Response.json({ id: 'synthetic-owner' });
		expect(url.searchParams.get('user_id')).toBe('eq.synthetic-owner');
		expect(url.searchParams.get('select')).toBe('created_at,mood');
		expect(new Headers(init?.headers).get('prefer')).toContain('count=exact');
		if (error) return Response.json({ message: 'synthetic-private-value' }, { status: 500 });
		const data = count === 0 ? [] : [{ created_at: '2026-03-29T22:30:00Z', mood: '6' }];
		return Response.json(data, { headers: { 'content-range': count === 0 ? '*/0' : '0-0/' + (count ?? '*') } });
	}));
	return GET({ request } as Parameters<typeof GET>[0]);
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('Tidslinjens täckning', () => {
	it.each([null, 2, 2001])('avstår från komplett status vid totalt %s', async count => {
		const response = await respond(count);
		expect(await response.json()).toMatchObject({ success: true, truncated: true });
	});

	it('skiljer en tom historik från ett ofullständigt svar', async () => {
		const response = await respond(0);
		expect(await response.json()).toEqual({ success: true, truncated: false, data: [] });
	});

	it('räknar i svensk tid även vid sommartidsbyte', async () => {
		const response = await respond(1);
		expect(response.headers.get('cache-control')).toBe('private, no-store');
		expect(await response.json()).toMatchObject({ truncated: false, data: [{ date: '2026-03-30', mood: '6' }] });
	});

	it('skickar inte databasfelet till klient eller logg', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const response = await respond(null, true);
		expect(response.status).toBe(500);
		expect(await response.text()).not.toContain('synthetic-private-value');
		expect(JSON.stringify(log.mock.calls)).not.toContain('synthetic-private-value');
	});
});
