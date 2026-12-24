import { afterEach, describe, expect, it, vi } from 'vitest';

const env: Record<string, string | undefined> = {};
vi.mock('$env/dynamic/public', () => ({ env }));

const { GET } = await import('./+server');
const call = () => GET({} as never) as Response;

describe('/healthz', () => {
	afterEach(() => {
		delete env.PUBLIC_SUPABASE_URL;
		delete env.PUBLIC_SUPABASE_ANON_KEY;
		vi.unstubAllGlobals();
	});

	it('svarar 200 när servern är redo, utan nätanrop', async () => {
		const fetchSpy = vi.fn();
		vi.stubGlobal('fetch', fetchSpy);
		env.PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
		env.PUBLIC_SUPABASE_ANON_KEY = 'hemligt-testvärde';

		const response = call();

		expect(response.status).toBe(200);
		expect(await response.text()).toBe('ok');
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(response.headers.get('x-robots-tag')).toBe('noindex');
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it.each(['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_ANON_KEY'])(
		'svarar 503 när %s saknas, utan att säga vad som är fel',
		async (missing) => {
			env.PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
			env.PUBLIC_SUPABASE_ANON_KEY = 'hemligt-testvärde';
			delete env[missing];

			const response = call();

			expect(response.status).toBe(503);
			expect(await response.text()).toBe('unavailable');
		}
	);
});
