import { describe, expect, it, vi } from 'vitest';

// legacyPathRedirects testas fristående, inte genom den sammansatta `handle`:
// sequence() förutsätter SvelteKits interna request store, som bara finns när
// en riktig request går genom ramverkets egen server.js - den finns inte i ett
// vitest-anrop. Handlern själv gör inget sådant, så den går fint att anropa
// direkt med ett minimalt event.
vi.mock('$env/dynamic/public', () => ({ env: {} }));

const {
	securityHeaders,
	legacyPathRedirects,
	legacyPageRedirects,
	dedupeMetaDescriptions,
	DEDUPED_META_DESCRIPTION_PLACEHOLDER
} = await import('./hooks.server');

function requestEvent(pathname: string) {
	return { url: new URL(`http://localhost${pathname}`) } as never;
}

describe('legacyPathRedirects - gamla /dashboard', () => {
	it('redirectar exakt /dashboard permanent till Kvällstugan', async () => {
		const resolve = vi.fn(async () => new Response('unused'));

		await expect(
			legacyPathRedirects({ event: requestEvent('/dashboard'), resolve } as never)
		).rejects.toMatchObject({
			status: 301,
			location: '/dashboard/kvallsstugan'
		});
		expect(resolve).not.toHaveBeenCalled();
	});

	it('redirectar även med efterföljande slash, samma normalisering som /hem redan har', async () => {
		const resolve = vi.fn(async () => new Response('unused'));

		await expect(
			legacyPathRedirects({ event: requestEvent('/dashboard/'), resolve } as never)
		).rejects.toMatchObject({
			status: 301,
			location: '/dashboard/kvallsstugan'
		});
	});

	it('rör aldrig underroutes - de faller igenom till resolve() oförändrade', async () => {
		for (const pathname of [
			'/dashboard/kvallsstugan',
			'/dashboard/installningar',
			'/dashboard/gemenskap',
			'/dashboardx'
		]) {
			const resolve = vi.fn(async () => new Response('ok'));
			const response = await legacyPathRedirects({ event: requestEvent(pathname), resolve } as never);

			expect(resolve, pathname).toHaveBeenCalledTimes(1);
			expect(await (response as Response).text(), pathname).toBe('ok');
		}
	});

	// Kärnan i skyddet: kartan slås upp mot exakt normaliserad pathname som
	// objektnyckel - aldrig ett prefix eller startsWith-test - så en
	// underroute kan per konstruktion aldrig matcha '/dashboard'-nyckeln.
	it('kan aldrig fånga en underroute, oavsett vilken', () => {
		expect(legacyPageRedirects['/dashboard']).toBe('/dashboard/kvallsstugan');

		for (const pathname of [
			'/dashboard/kvallsstugan',
			'/dashboard/installningar',
			'/dashboard/gemenskap',
			'/dashboardx'
		]) {
			expect(legacyPageRedirects[pathname], pathname).toBeUndefined();
		}
	});
});

describe('legacyPathRedirects - renodling fas 1 (döda ytor)', () => {
	it('redirectar borttagna ytor permanent i stället för 404', async () => {
		for (const [pathname, location] of [
			['/editor', '/dagbok'],
			['/premium', '/'],
			['/dagars-avtryck/checkin', '/dagbok/checkin']
		] as const) {
			const resolve = vi.fn(async () => new Response('unused'));
			await expect(
				legacyPathRedirects({ event: requestEvent(pathname), resolve } as never)
			).rejects.toMatchObject({ status: 301, location });
			expect(resolve, pathname).not.toHaveBeenCalled();
		}
	});
});

describe('legacyPathRedirects - /villkor', () => {
	it('redirectar /villkor och /villkor/ permanent till /kontakt-och-villkor', async () => {
		for (const pathname of ['/villkor', '/villkor/']) {
			const resolve = vi.fn(async () => new Response('unused'));
			await expect(
				legacyPathRedirects({ event: requestEvent(pathname), resolve } as never)
			).rejects.toMatchObject({ status: 301, location: '/kontakt-och-villkor' });
			expect(resolve, pathname).not.toHaveBeenCalled();
		}
	});

	it('rör inte /kontakt-och-villkor', async () => {
		const resolve = vi.fn(async () => new Response('ok'));
		await legacyPathRedirects({ event: requestEvent('/kontakt-och-villkor'), resolve } as never);
		expect(resolve).toHaveBeenCalledTimes(1);
	});
});

describe('dedupeMetaDescriptions', () => {
	it('behåller bara den sista metabeskrivningen', () => {
		const html =
			'<head><meta name="description" content="Layout"/> <meta name="author" content="MittPsyke"/> <meta name="description" content="Sida"/></head>';
		const result = dedupeMetaDescriptions(html);

		expect(result.match(/<meta\s+name="description"/g)).toHaveLength(1);
		expect(result).toContain('content="Sida"');
		expect(result).not.toContain('content="Layout"');
	});

	it('behåller antalet noder så att Svelte kan hydrera sidhuvudet', () => {
		// Hydreringen går nod för nod. Om dubbletten bara togs bort glider
		// resten ur fas och sidhuvudet byggs om, med dubbel JSON-LD som följd.
		const html =
			'<meta name="description" content="Layout"/> <meta name="author" content="MittPsyke"/> <meta name="description" content="Sida"/>';
		const countElements = (value: string) => (value.match(/<meta\b/g) ?? []).length;
		const result = dedupeMetaDescriptions(html);

		expect(countElements(result)).toBe(countElements(html));
		expect(result.startsWith(DEDUPED_META_DESCRIPTION_PLACEHOLDER)).toBe(true);
	});

	it('lämnar sidor med en enda metabeskrivning orörda', () => {
		const html = '<meta name="description" content="Bara en"/>';
		expect(dedupeMetaDescriptions(html)).toBe(html);
	});
});

describe('cachegräns för personliga svar', () => {
	const publicCache = 'public, max-age=300, s-maxage=3600';

	async function probe(id: string, status = 200, cookie = '', data = false, privateLayout = false) {
		const url = new URL('https://example.test' + id + (data ? '/__data.json' : ''));
		const response = new Response(null, { status, headers: { 'cache-control': publicCache } });
		if (status === 303) response.headers.set('location', '/login');
		return securityHeaders({
			event: {
				url, route: { id }, locals: { privateLayout }, request: new Request(url),
				cookies: { getAll: () => cookie ? [{ name: cookie, value: 'synthetic' }] : [] }
			} as never,
			resolve: async () => response
		});
	}

	it.each([
		'/', '/dagbok/checkin', '/dashboard/kvallsstugan', '/api/layout-summary',
		'/framsteg', '/chat', '/spegelvattnet', '/avregistrera',
		'/api/chat', '/api/diary/heatmap', '/insikter', '/installningar',
		'/admin', '/analys', '/skriv'
	])(
		'skyddar %s vid direktbesök och datahämtning', async (id) => {
			for (const data of [false, true]) {
				expect((await probe(id, 200, '', data)).headers.get('cache-control')).toBe('private, no-store');
			}
		}
	);

	it.each([303, 401, 403, 500])('skyddar även status %i', async (status) => {
		const response = await probe('/dagbok/checkin', status);
		expect(response.status).toBe(status);
		expect(response.headers.get('cache-control')).toBe('private, no-store');
		if (status === 303) expect(response.headers.get('location')).toBe('/login');
	});

	it('skyddar set-cookie-svar oavsett route', async () => {
		const url = new URL('https://example.test/blogg');
		const response = new Response(null, { status: 200, headers: { 'cache-control': publicCache, 'set-cookie': 'sb-test=x; Path=/' } });
		const result = await securityHeaders({
			event: {
				url, route: { id: '/blogg' }, locals: { privateLayout: false }, request: new Request(url),
				cookies: { getAll: () => [] }
			} as never,
			resolve: async () => response
		});
		expect(result.headers.get('cache-control')).toBe('private, no-store');
	});

	it('skyddar authorization-header-anrop', async () => {
		const url = new URL('https://example.test/blogg');
		const response = new Response(null, { status: 200, headers: { 'cache-control': publicCache } });
		const result = await securityHeaders({
			event: {
				url, route: { id: '/blogg' }, locals: { privateLayout: false },
				request: new Request(url, { headers: { authorization: 'Bearer test' } }),
				cookies: { getAll: () => [] }
			} as never,
			resolve: async () => response
		});
		expect(result.headers.get('cache-control')).toBe('private, no-store');
	});

	it('skiljer gäst från session i den gemensamma layouten', async () => {
		expect((await probe('/blogg', 200, '', false, true)).headers.get('cache-control')).toBe('private, no-store');
		for (const name of ['sb-test-auth-token.0', 'mittpsyke_sign_up_completed']) {
			expect((await probe('/blogg', 200, name)).headers.get('cache-control')).toBe('private, no-store');
		}
		for (const path of ['/blogg', '/chatta-anonymt', '/dagbokstips']) {
			expect((await probe(path)).headers.get('cache-control')).toBe(publicCache);
		}
	});

	it('bevarar publik cachning på statiska sidor', async () => {
		for (const path of ['/blogg', '/om-mittpsyke', '/guider', '/angest', '/depression', '/kontakt-och-villkor']) {
			const result = await probe(path);
			expect(result.headers.get('cache-control')).toBe(publicCache);
		}
	});

	it('gästsamtyckescookien triggar inte no-store ensam', async () => {
		const result = await probe('/blogg', 200, 'mittpsyke_chat_consent');
		expect(result.headers.get('cache-control')).toBe(publicCache);
	});

	it('autentiserad på publik sida skyddas via sb-cookie', async () => {
		const result = await probe('/blogg', 200, 'sb-auth-token.0');
		expect(result.headers.get('cache-control')).toBe('private, no-store');
	});

	it('autentiserad på publik sida skyddas via privateLayout', async () => {
		const result = await probe('/blogg', 200, '', false, true);
		expect(result.headers.get('cache-control')).toBe('private, no-store');
	});

	it('sessionssvar med set-cookie under resolve skyddas', async () => {
		const url = new URL('https://example.test/blogg');
		const result = await securityHeaders({
			event: {
				url, route: { id: '/blogg' }, locals: { privateLayout: false },
				request: new Request(url),
				cookies: { getAll: () => [] }
			} as never,
			resolve: async () => {
				const r = new Response(null, { status: 200, headers: { 'cache-control': publicCache } });
				r.headers.set('set-cookie', 'sb-refresh=new-token; Path=/; HttpOnly');
				return r;
			}
		});
		expect(result.headers.get('cache-control')).toBe('private, no-store');
	});

	it('två olika sb-cookies ger båda no-store', async () => {
		for (const name of ['sb-auth-token.0', 'sb-another-project.0']) {
			const result = await probe('/blogg', 200, name);
			expect(result.headers.get('cache-control')).toBe('private, no-store');
		}
	});

	it('__data.json-endpoints behandlas likadant', async () => {
		for (const path of ['/dagbok/checkin', '/framsteg', '/spegelvattnet']) {
			const result = await probe(path, 200, '', true);
			expect(result.headers.get('cache-control')).toBe('private, no-store');
		}
		const publicData = await probe('/blogg', 200, '', true);
		expect(publicData.headers.get('cache-control')).toBe(publicCache);
	});
});
