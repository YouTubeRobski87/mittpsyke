/**
 * Enhetstester för securityHeaders-hookens cachestyrning.
 *
 * Testar den exporterade securityHeaders-funktionen med mockade
 * event/resolve — INTE riktiga HTTP-anrop. SvelteKits sequence()
 * kräver en intern request store, så kedjan simuleras manuellt.
 *
 * Verifierar:
 * 1. Cacheisolering: samma URL med olika cookies → rätt Cache-Control.
 * 2. Cookietiming: set-cookie i resolve()-svaret syns i response-kontrollen.
 * 3. __data.json: siddata-endpoints behandlas identiskt.
 *
 * SvelteKit 2.70.2.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/public', () => ({ env: {} }));

const { securityHeaders, legacyPathRedirects } = await import('./hooks.server');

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

describe('Analysgräns för dokument', () => {
	it.each(['/login', '/register', '/registrera', '/aterstall-losenord', '/auth/callback',
		'/guider?code=test', '/%6cogin', '/dashboard/installningar', '/dataintrang',
		'/anonyma-berattelser/dela', '/nar-familjen-ar-i-kris', '/guider'])('%s skyddas', async pathname => {
		const response = await securityHeaders({
			event: buildEvent({ pathname, cookies: pathname === '/guider' ? [{ name: 'sb-session', value: 'test' }] : [] }),
			resolve: async () => publicCacheResponse()
		});
		const csp = response.headers.get('content-security-policy');
		expect(csp).toContain("script-src 'self'");
		expect(csp).not.toMatch(/google|rampify|doubleclick/);
		expect(response.headers.get('referrer-policy')).toBe(pathname === '/aterstall-losenord' ? 'no-referrer' : 'strict-origin');
		expect(response.headers.get('cache-control')).toBe('private, no-store');
	});

	// Återställningslänk med engångstoken (#295): ingen analys, ingen referrer, ingen cache.
	it('skyddar återställningssidan med token_hash i adressen', async () => {
		const response = await securityHeaders({
			event: buildEvent({ pathname: `/aterstall-losenord?token_hash=${'a'.repeat(56)}&type=recovery`, routeId: '/aterstall-losenord' }),
			resolve: async () => publicCacheResponse()
		});
		expect(response.headers.get('content-security-policy')).not.toMatch(/google|rampify|doubleclick/);
		expect(response.headers.get('referrer-policy')).toBe('no-referrer');
		expect(response.headers.get('cache-control')).toBe('private, no-store');
	});
});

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

	it.each(['/hem', '/ai', '/b', '/e'])('behåller skydd vid omdirigering från %s', async pathname => {
		const event = buildEvent({ pathname });
		const response = await securityHeaders({
			event,
			resolve: async () => legacyPathRedirects({ event, resolve: async () => publicCacheResponse() })
		});
		expect(response.status).toBe(301);
		expect(response.headers.get('location')).toMatch(/^\/(dashboard|chat|skriv)/);
		expect(response.headers.get('referrer-policy')).toBe('strict-origin');
		expect(response.headers.get('cache-control')).toBe('private, no-store');
		expect(response.headers.get('content-security-policy')).not.toMatch(/rampify|google/);
	});

	it.each(['cookie', 'layout', 'authorization', 'anonymous'])('SSR-markerar sessionen före hydrering (%s)', async kind => {
		const response = await securityHeaders({
			event: buildEvent({
				pathname: '/guider',
				cookies: kind === 'cookie' ? [{ name: 'sb-test.0', value: 'synthetic' }] : [],
				privateLayout: kind === 'layout',
				authorization: kind === 'authorization' ? 'Bearer synthetic' : undefined
			}),
			resolve: async (_, options) => {
				const html = await options?.transformPageChunk?.({ html: '<html lang="sv">', done: true });
				return new Response(html, { headers: { 'content-type': 'text/html', vary: 'Accept-Encoding' } });
			}
		});
		expect(await response.text()).toBe(kind === 'anonymous' ? '<html lang="sv">' : '<html data-private-session lang="sv">');
		expect(response.headers.get('vary')).toBe('Accept-Encoding, Cookie, Authorization');
		expect(response.headers.get('content-security-policy')?.includes('rampify')).toBe(kind === 'anonymous');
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
		{ path: '/dashboard', route: '/dashboard' }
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
				cookies: [{ name: 'mittpsyke_sign_up_completed', value: '1' }]
			}),
			resolve: async () => publicCacheResponse()
		});
		expect(r.headers.get('cache-control')).toBe('private, no-store');
	});
});
