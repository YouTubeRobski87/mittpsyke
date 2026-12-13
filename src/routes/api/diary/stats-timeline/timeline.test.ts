import { createHealthConsentRecord, SENSITIVE_CONSENT_HEADER, SENSITIVE_CONSENT_VERSION } from '$lib/consent';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from './+server';

vi.mock('$env/dynamic/private', () => ({ env: {
	SUPABASE_URL: 'https://synthetic.invalid', SUPABASE_ANON_KEY: 'synthetic-key'
} }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));

const request = new Request('https://synthetic.invalid/api/diary/stats-timeline', {
	headers: { authorization: 'Bearer test-token', [SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION }
});

const owner = {
	id: 'synthetic-owner',
	user_metadata: { health_data_processing_consent: createHealthConsentRecord('2026-09-01T10:00:00Z') }
};

function respond(count: number | null, error = false) {
	vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		if (url.pathname === '/auth/v1/user') return Response.json(owner);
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

describe('Skyddad läsning av tidslinje och kvällar', () => {
	it('nekar före första anropet utan versionsheader', async () => {
		const fetch = vi.fn();
		vi.stubGlobal('fetch', fetch);
		const response = await GET({ request: new Request(request.url, {
			headers: { authorization: 'Bearer test-token' }
		}) } as Parameters<typeof GET>[0]);
		expect(response.status).toBe(403);
		expect(fetch).not.toHaveBeenCalled();
	});

	it.each([
		[{ ...owner, is_anonymous: true }, 401],
		[{ ...owner, user_metadata: {} }, 403]
	] as const)('läser inga rader vid ogiltig användare %j', async (user, status) => {
		const fetch = vi.fn(async () => Response.json(user));
		vi.stubGlobal('fetch', fetch);
		expect((await GET({ request } as Parameters<typeof GET>[0])).status).toBe(status);
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it.each([
		[owner, 200],
		[{ ...owner, user_metadata: {} }, 403],
		[{ ...owner, id: 'other' }, 403],
		[{ ...owner, is_anonymous: true }, 403],
		[{ ...owner, user_metadata: { health_data_processing_consent: createHealthConsentRecord('2026-09-02T10:00:00Z') } }, 403],
		[null, 503]
	] as const)('kontrollerar efter båda läsningarna %j', async (current, status) => {
		let checks = 0;
		const reads: URL[] = [];
		vi.stubGlobal('fetch', async (input: string) => {
			const url = new URL(input);
			if (url.pathname === '/auth/v1/user') {
				if (++checks === 1) return Response.json(owner);
				return current ? Response.json(current) : Response.json({ message: 'private' }, { status: 401 });
			}
			reads.push(url);
			return Response.json([{ created_at: '2026-01-01T12:00:00Z', mood: '6', theme_id: 'synthetic' }],
				{ headers: { 'content-range': '0-0/1' } });
		});
		const req = new Request(request);
		req.headers.set('x-mittpsyke-evening', '1');
		const res = await GET({ request: req } as Parameters<typeof GET>[0]);
		expect(checks).toBe(2);
		expect(reads).toHaveLength(2);
		for (const url of reads) expect(url.searchParams.get('user_id')).toBe('eq.synthetic-owner');
		expect(reads[1].searchParams.get('select')).toBe('theme_id,parking_bucket,checkin_date');
		expect(res.status).toBe(status);
		expect(res.headers.get('cache-control')).toBe('private, no-store');
		if (status === 200) expect(await res.json()).toMatchObject({ evening: { status: 'complete' } });
		else expect(await res.text()).not.toMatch(/synthetic|private|mood|evening|2026-/);
	});
});
