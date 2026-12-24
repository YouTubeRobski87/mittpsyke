// Hela registreringsflödet mot en riktig SvelteKit-server, det riktiga
// kakbiblioteket och den riktiga Supabase-klienten. Bara Supabase själv är
// ersatt, av en lokal HTTP-server. Inga konton skapas och inget når nätet.
//
// Bakgrund: enhetstesterna ersätter `cookies` med en attrapp. Därför märktes
// det inte att ett otillåtet kaknamn gav fel 500 efter varje ny registrering.
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SIGN_UP_COMPLETED_COOKIE } from '$lib/sign-up-event';
import { createIsolatedKitServer, type IsolatedKitServer } from './support/isolated-kit-server';

const EMAIL = 'flow@example.test';
const PASSWORD = 'test-password-only';
const user = {
	id: '00000000-0000-4000-8000-000000000001',
	aud: 'authenticated',
	role: 'authenticated',
	email: EMAIL,
	app_metadata: {},
	user_metadata: {},
	created_at: '2026-01-01T00:00:00Z',
	identities: [{ id: '1', provider: 'email' }]
};
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const expiresAt = Math.floor(Date.now() / 1000) + 3600;
const accessToken = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, exp: expiresAt })}.c2ln`;
const session = {
	access_token: accessToken,
	refresh_token: 'refresh-token',
	token_type: 'bearer',
	expires_in: 3600,
	expires_at: expiresAt,
	user
};

type Mode = 'auto-confirm' | 'verify-email' | 'existing-account';
let mode: Mode;
let grants: string[];
let supabase: Server;
let kit: IsolatedKitServer;
let tempDir: string;

async function readBody(request: IncomingMessage) {
	let body = '';
	for await (const chunk of request) body += chunk;
	return body;
}

function startSupabase() {
	const server = createServer(async (request, response) => {
		const url = new URL(request.url ?? '/', 'http://localhost');
		const body = await readBody(request);
		const send = (status: number, value: unknown) => {
			response.writeHead(status, { 'content-type': 'application/json' });
			response.end(JSON.stringify(value));
		};
		if (url.pathname === '/auth/v1/signup') {
			if (mode === 'auto-confirm') return send(200, session);
			return send(200, mode === 'existing-account' ? { ...user, identities: [] } : user);
		}
		if (url.pathname === '/auth/v1/token') {
			const grant = url.searchParams.get('grant_type') ?? '';
			grants.push(grant);
			if (grant === 'pkce') {
				const { auth_code, code_verifier } = JSON.parse(body);
				return auth_code === 'verified' && code_verifier
					? send(200, session)
					: send(400, { code: 'bad_code_verifier', message: 'bad verifier' });
			}
			if (mode === 'verify-email') return send(400, { code: 'email_not_confirmed', message: 'Email not confirmed' });
			return JSON.parse(body).password === PASSWORD
				? send(200, session)
				: send(400, { code: 'invalid_credentials', message: 'Invalid login credentials' });
		}
		if (url.pathname === '/auth/v1/user') {
			return request.headers.authorization === `Bearer ${accessToken}` ? send(200, user) : send(401, {});
		}
		return send(200, []);
	});
	return new Promise<Server>((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Minimal kakburk: tar emot och tar bort kakor som en webbläsare.
class Visitor {
	jar = new Map<string, string>();

	async request(path: string, form?: Record<string, string>) {
		const response = await fetch(kit.base + path, {
			method: form ? 'POST' : 'GET',
			redirect: 'manual',
			headers: {
				accept: 'text/html',
				origin: kit.base,
				cookie: [...this.jar].map(([name, value]) => `${name}=${value}`).join('; ')
			},
			body: form ? new URLSearchParams(form) : undefined
		});
		for (const line of response.headers.getSetCookie()) {
			const [pair, ...attributes] = line.split(';').map((part) => part.trim());
			const name = pair.slice(0, pair.indexOf('='));
			if (attributes.some((attribute) => /^max-age=0$/i.test(attribute))) this.jar.delete(name);
			else this.jar.set(name, pair.slice(pair.indexOf('=') + 1));
		}
		return { status: response.status, location: response.headers.get('location'), headers: response.headers, html: await response.text() };
	}

	register(query = '') {
		return this.request(`/register${query}`, { email: EMAIL, password: PASSWORD });
	}

	hasSession() {
		return [...this.jar.keys()].some((name) => /^sb-.+-auth-token(\.\d+)?$/.test(name));
	}
}

const conversionMarked = (html: string) => /signUpCompleted:\s*true/.test(html);

describe('registrering från formulär till inloggad sida', () => {
	beforeAll(async () => {
		supabase = await startSupabase();
		process.env.PUBLIC_SUPABASE_URL = `http://127.0.0.1:${(supabase.address() as AddressInfo).port}`;
		process.env.PUBLIC_SUPABASE_ANON_KEY = 'local-test-key';
		tempDir = await mkdtemp(join(tmpdir(), 'mittpsyke-registration-'));
		kit = await createIsolatedKitServer({ tempDir, plugins: [], optimizeEntries: [] });
		await fetch(`${kit.base}/register`);
	}, 120_000);

	afterAll(async () => {
		await kit?.server.close();
		await new Promise((resolve) => (supabase ? supabase.close(resolve) : resolve(null)));
		if (tempDir) await rm(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
	});

	beforeEach(() => {
		mode = 'auto-confirm';
		grants = [];
	});

	it('loggar in, skickar vidare och räknar registreringen exakt en gång', async () => {
		const visitor = new Visitor();
		const registered = await visitor.register();

		expect(registered.status).toBe(303);
		expect(registered.location).toBe('/dashboard/kvallsstugan');
		expect(visitor.jar.get(SIGN_UP_COMPLETED_COOKIE)).toBe('1');
		expect(visitor.hasSession()).toBe(true);
		const marker = registered.headers.getSetCookie().find((line) => line.startsWith(SIGN_UP_COMPLETED_COOKIE));
		expect(marker).toMatch(/HttpOnly/i);
		expect(marker).toMatch(/SameSite=Lax/i);

		const first = await visitor.request('/dashboard/kvallsstugan');
		expect(first.status).toBe(200);
		expect(conversionMarked(first.html)).toBe(true);
		expect(first.headers.get('cache-control')).toContain('no-store');
		expect(visitor.jar.has(SIGN_UP_COMPLETED_COOKIE)).toBe(false);

		const second = await visitor.request('/dashboard/kvallsstugan');
		expect(second.status).toBe(200);
		expect(conversionMarked(second.html)).toBe(false);
	}, 60_000);

	it('behåller ett internt mål och avvisar ett externt', async () => {
		expect((await new Visitor().register('?redirect=%2Fdagbok')).location).toBe('/dagbok');
		expect((await new Visitor().register('?redirect=https%3A%2F%2Fevil.test')).location).toBe('/dashboard/kvallsstugan');
	}, 60_000);

	it('leder till inloggningen när e-posten måste bekräftas, och länken loggar sedan in', async () => {
		mode = 'verify-email';
		const visitor = new Visitor();
		const registered = await visitor.register('?redirect=%2Fdagbok');

		expect(registered.status).toBe(303);
		expect(registered.location).toBe('/login?redirect=%2Fdagbok');
		expect(visitor.hasSession()).toBe(false);
		expect((await visitor.request(registered.location!)).status).toBe(200);

		const confirmed = await visitor.request('/auth/callback?code=verified&next=%2Fdagbok');
		expect(confirmed.status).toBe(303);
		expect(confirmed.location).toBe('/dagbok');
		expect(visitor.hasSession()).toBe(true);
		expect(grants).toEqual(['password', 'pkce']);
	}, 60_000);

	it('påverkar inte befintliga användare', async () => {
		const visitor = new Visitor();
		const login = await visitor.request('/login', { email: EMAIL, password: PASSWORD });
		expect(login.status).toBe(303);
		expect(login.location).toBe('/dashboard/kvallsstugan');
		expect(visitor.hasSession()).toBe(true);
		expect(visitor.jar.has(SIGN_UP_COMPLETED_COOKIE)).toBe(false);
		expect(conversionMarked((await visitor.request('/dashboard/kvallsstugan')).html)).toBe(false);

		mode = 'existing-account';
		const again = new Visitor();
		expect((await again.register()).status).toBe(303);
		expect(again.jar.has(SIGN_UP_COMPLETED_COOKIE)).toBe(false);
	}, 60_000);
});
