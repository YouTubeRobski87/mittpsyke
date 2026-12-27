import { describe, expect, it, vi } from 'vitest';

// Striktare CSP (beslut 2026-12-26): script-src utan 'unsafe-inline'. SvelteKits
// egna inbäddade skript får en nonce, som hooken tar ur ramverkets policy.
vi.mock('$env/dynamic/public', () => ({ env: {} }));

const { securityHeaders, frameworkScriptSources } = await import('./hooks.server');

function event(pathname: string) {
	const url = new URL(`https://www.mittpsyke.se${pathname}`);
	return {
		url,
		route: { id: pathname },
		locals: { privateLayout: false },
		request: new Request(url),
		cookies: { getAll: () => [] }
	} as never;
}

function scriptSrc(csp: string | null) {
	return (csp ?? '').split(';').map((part) => part.trim()).find((part) => part.startsWith('script-src')) ?? '';
}

describe('frameworkScriptSources', () => {
	it('tar bara nonce och hashvärden ur script-src', () => {
		expect(frameworkScriptSources("script-src 'self' 'nonce-abc123+/=' 'sha256-AbC+/=' 'unsafe-inline' https://x.example")).toEqual([
			"'nonce-abc123+/='",
			"'sha256-AbC+/='"
		]);
	});
	it('ger inget utan policy eller utan script-src', () => {
		expect(frameworkScriptSources(null)).toEqual([]);
		expect(frameworkScriptSources("default-src 'self'")).toEqual([]);
	});
	it('släpper inte igenom ett nonce med otillåtna tecken', () => {
		expect(frameworkScriptSources("script-src 'nonce-a' 'unsafe-eval' 'nonce-b;evil'")).toEqual(["'nonce-a'"]);
	});
});

describe('Content-Security-Policy', () => {
	it.each(['/', '/guider', '/login', '/dashboard/installningar'])('%s har script-src utan unsafe-inline och med ramverkets nonce', async (pathname) => {
		const response = await securityHeaders({
			event: event(pathname),
			resolve: async () => new Response('<html></html>', {
				status: 200,
				headers: { 'content-type': 'text/html', 'content-security-policy': "script-src 'self' 'nonce-TESTNONCE'" }
			})
		});
		const policy = response.headers.get('content-security-policy');
		const scripts = scriptSrc(policy);
		expect(scripts).toContain("'self'");
		expect(scripts).toContain("'nonce-TESTNONCE'");
		expect(scripts).not.toContain('unsafe-inline');
		expect(scripts).toContain("'unsafe-hashes'");
		expect(scripts).not.toContain('unsafe-eval');
		// Bara en policy skickas, och den är vår.
		expect(policy).toContain("frame-ancestors 'none'");
	});

	it('ett HTML-svar utan nonce faller tillbaka på unsafe-inline i stället för en trasig sida', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		const response = await securityHeaders({
			event: event('/'),
			resolve: async () => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } })
		});
		expect(scriptSrc(response.headers.get('content-security-policy'))).toContain("'unsafe-inline'");
		expect(error).toHaveBeenCalled();
		error.mockRestore();
	});

	it('svelte.config.js ger SvelteKits skript en nonce', async () => {
		const { default: config } = await import('../svelte.config.js');
		expect(config.kit?.csp?.mode).toBe('nonce');
		expect(config.kit?.csp?.directives?.['script-src']).toEqual(['self', 'unsafe-hashes', 'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I=']);
	});

	it('hashen för Sveltes händelsehanterare stämmer med strängen Svelte renderar', async () => {
		const { createHash } = await import('node:crypto');
		const { SVELTE_EVENT_REPLAY_SOURCES } = await import('./hooks.server');
		const hash = createHash('sha256').update('this.__e=event').digest('base64');
		expect(SVELTE_EVENT_REPLAY_SOURCES).toEqual(["'unsafe-hashes'", `'sha256-${hash}'`]);
	});

	it('svar utan ramverkets policy får script-src utan inbäddade skript', async () => {
		const response = await securityHeaders({ event: event('/api/healthz'), resolve: async () => new Response('{}', { status: 200 }) });
		expect(scriptSrc(response.headers.get('content-security-policy'))).not.toMatch(/unsafe-inline|nonce-/);
	});
});
