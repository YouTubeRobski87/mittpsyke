/**
 * Integrationstester för hooks-pipelinen.
 *
 * SvelteKits sequence() kräver en intern request store som bara finns vid
 * riktiga serveranrop. Dessa tester simulerar kedjan securityHeaders →
 * supabaseAuth manuellt och verifierar:
 *
 * 1. Cookietiming: set-cookie som sätts under resolve() (token-refresh)
 *    syns i securityHeaders response-kontroll.
 * 2. Cacheisolering: samma URL med olika cookies ger rätt Cache-Control.
 * 3. __data.json: siddata-endpoints behandlas identiskt.
 *
 * Verifierad mot SvelteKit 2.70.2 (npm ls @sveltejs/kit).
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/public', () => ({ env: {} }));

const { securityHeaders } = await import('./hooks.server');

type ResolveResult = {
	headers: Headers;
	status: number;
};

function buildEvent(opts: {
	pathname: string;
	routeId?: string;
	cookies?: Array<{ name: string; value: string }>;
	privateLayout?: boolean;
	authorization?: string;
}) {
	const url = new URL(`https://www.mittpsyke.se${opts.pathname}`);
	const headers = new Headers();
	if (opts.authorization) headers.set('authorization', opts.authorization);
	return {
		url,
		route: { id: opts.routeId ?? opts.pathname },
		locals: { privateLayout: opts.privateLayout ?? false },
		request: new Request(url, { headers }),
		cookies: { getAll: () => opts.cookies ?? [] }
	} as never;
}

function publicCacheResponse(): Response {
	return new Response(null, {
		status: 200,
		headers: { 'cache-control': 'public, max-age=300, s-maxage=3600' }
	});
}

describe('cacheisolering: samma URL, olika användare', () => {
	const url = '/blogg/angest-tips';
	const route = '/blogg/[slug]';

	it('anonym besökare → publik cache bevaras', async () => {
		const r = await securityHeaders({
			event: buildEvent({ pathname: url, routeId: route }),
			resolve: async () => publicCacheResponse()
		});
		expect(r.headers.get('cache-control')).toBe('public, max-age=300, s-maxage=3600');
	});

	it('konto A (sb-cookie) → private, no-store', async () => {
		const r = await securityHeaders({
			event: buildEvent({
				pathname: url, routeId: route,
				cookies: [{ name: 'sb-project-auth-token.0', value: 'user-a-token' }]
			}),
			resolve: async () => publicCacheResponse()
		});
		expect(r.headers.get('cache-control')).toBe('private, no-store');
	});

	it('konto B (annan sb-cookie) → private, no-store', async () => {
		const r = await securityHeaders({
			event: buildEvent({
				pathname: url, routeId: route,
				cookies: [{ name: 'sb-project-auth-token.0', value: 'user-b-token' }]
			}),
			resolve: async () => publicCacheResponse()
		});
		expect(r.headers.get('cache-control')).toBe('private, no-store');
	});

	it('utloggad (inga cookies) → publik cache bevaras', async () => {
		const r = await securityHeaders({
			event: buildEvent({ pathname: url, routeId: route }),
			resolve: async () => publicCacheResponse()
		});
		expect(r.headers.get('cache-control')).toBe('public, max-age=300, s-maxage=3600');
	});

	it('gästsamtyckescookie ensam → publik cache bevaras', async () => {
		const r = await securityHeaders({
			event: buildEvent({
				pathname: url, routeId: route,
				cookies: [{ name: 'mittpsyke_chat_consent', value: 'hmac-signed' }]
			}),
			resolve: async () => publicCacheResponse()
		});
		expect(r.headers.get('cache-control')).toBe('public, max-age=300, s-maxage=3600');
	});
});

describe('sessionscookie-timing: set-cookie under resolve()', () => {
	it('token-refresh-cookie syns i securityHeaders', async () => {
		const r = await securityHeaders({
			event: buildEvent({ pathname: '/blogg', routeId: '/blogg' }),
			resolve: async () => {
				const response = publicCacheResponse();
				response.headers.set(
					'set-cookie',
					'sb-project-auth-token.0=refreshed; Path=/; HttpOnly; SameSite=Lax'
				);
				return response;
			}
		});
		expect(r.headers.get('cache-control')).toBe('private, no-store');
		expect(r.headers.has('set-cookie')).toBe(true);
	});

	it('utloggning (cookie-rensning) syns som set-cookie', async () => {
		const r = await securityHeaders({
			event: buildEvent({ pathname: '/blogg', routeId: '/blogg' }),
			resolve: async () => {
				const response = publicCacheResponse();
				response.headers.set(
					'set-cookie',
					'sb-project-auth-token.0=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly'
				);
				return response;
			}
		});
		expect(r.headers.get('cache-control')).toBe('private, no-store');
	});

	it('privateLayout-flagga skyddar oavsett route', async () => {
		const r = await securityHeaders({
			event: buildEvent({
				pathname: '/ny-publik-sida', routeId: '/ny-publik-sida',
				privateLayout: true
			}),
			resolve: async () => publicCacheResponse()
		});
		expect(r.headers.get('cache-control')).toBe('private, no-store');
	});
});

describe('__data.json-endpoints', () => {
	const routes = [
		{ path: '/dagbok/checkin', route: '/dagbok/checkin' },
		{ path: '/framsteg', route: '/framsteg' },
		{ path: '/spegelvattnet', route: '/spegelvattnet' },
		{ path: '/dashboard/kvallsstugan', route: '/dashboard/kvallsstugan' }
	];

	it.each(routes)('$route skyddas som HTML och __data.json', async ({ path, route }) => {
		for (const suffix of ['', '/__data.json']) {
			const r = await securityHeaders({
				event: buildEvent({ pathname: path + suffix, routeId: route }),
				resolve: async () => publicCacheResponse()
			});
			expect(r.headers.get('cache-control')).toBe('private, no-store');
		}
	});

	it('publik sidas __data.json bevarar publik cache', async () => {
		const r = await securityHeaders({
			event: buildEvent({ pathname: '/blogg/__data.json', routeId: '/blogg' }),
			resolve: async () => publicCacheResponse()
		});
		expect(r.headers.get('cache-control')).toBe('public, max-age=300, s-maxage=3600');
	});
});

describe('kontobyte och utgången session', () => {
	it('authorization-header triggar no-store', async () => {
		const r = await securityHeaders({
			event: buildEvent({
				pathname: '/blogg', routeId: '/blogg',
				authorization: 'Bearer expired-token'
			}),
			resolve: async () => publicCacheResponse()
		});
		expect(r.headers.get('cache-control')).toBe('private, no-store');
	});

	it('sign-up-completed-cookie triggar no-store', async () => {
		const r = await securityHeaders({
			event: buildEvent({
				pathname: '/blogg', routeId: '/blogg',
				cookies: [{ name: 'mittpsyke:sign-up-completed', value: '1' }]
			}),
			resolve: async () => publicCacheResponse()
		});
		expect(r.headers.get('cache-control')).toBe('private, no-store');
	});
});
