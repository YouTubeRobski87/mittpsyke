// Hälsokontrollen mot en riktig SvelteKit-server, genom hela hooks.server.ts.
// Supabase är ersatt av en lokal server som räknar anrop.
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { createIsolatedKitServer, type IsolatedKitServer } from './support/isolated-kit-server';

let kit: IsolatedKitServer | undefined;
let supabase: Server | undefined;
let tempDir: string;

async function startKit(url: string, key: string) {
	vi.stubEnv('PUBLIC_SUPABASE_URL', url);
	vi.stubEnv('PUBLIC_SUPABASE_ANON_KEY', key);
	tempDir = await mkdtemp(join(tmpdir(), 'healthz-'));
	kit = await createIsolatedKitServer({ tempDir, plugins: [], optimizeEntries: [] });
	return kit.base;
}

afterEach(async () => {
	await kit?.server.close();
	await new Promise((resolve) => (supabase ? supabase.close(resolve) : resolve(undefined)));
	kit = supabase = undefined;
	vi.unstubAllEnvs();
	await rm(tempDir, { recursive: true, force: true, maxRetries: 5 });
}, 30_000);

it('svarar 200 utan inloggning och utan anrop till Supabase', async () => {
	let calls = 0;
	supabase = createServer((_request, response) => {
		calls += 1;
		response.end('{}');
	});
	await new Promise<void>((resolve) => supabase!.listen(0, '127.0.0.1', resolve));
	const base = await startKit(`http://127.0.0.1:${(supabase.address() as AddressInfo).port}`, 'local-test-key');

	const response = await fetch(`${base}/healthz`, { redirect: 'manual' });

	expect(response.status).toBe(200);
	expect(await response.text()).toBe('ok');
	expect(response.headers.get('cache-control')).toBe('no-store');
	expect(response.headers.get('x-robots-tag')).toBe('noindex');
	expect(response.headers.getSetCookie()).toEqual([]);
	expect(calls).toBe(0);
}, 90_000);

it('svarar med serverfel, utan att säga varför, när konfigurationen saknas', async () => {
	const base = await startKit('', '');

	const response = await fetch(`${base}/healthz`, { redirect: 'manual' });

	expect(response.status).toBe(500);
	expect(await response.text()).not.toMatch(/supabase/i);
}, 90_000);
