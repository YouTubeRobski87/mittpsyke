import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: { CHAT_ANON_CONSENT_SECRET: 'x'.repeat(48) } }));
vi.mock('$lib/server/supabase-admin', () => ({ createServiceClient: () => null }));

import {
	AI_QUOTA_MESSAGES,
	AIQuotaGuard,
	AIQuotaStoreError,
	aiQuotaResponseParts,
	buildAIQuotaKeys,
	DEFAULT_AI_QUOTA_LIMITS,
	MemoryAIQuotaStore,
	readAIQuotaLimits,
	SupabaseAIQuotaStore,
	type AIQuotaKey,
	type AIQuotaLimits,
	type AIQuotaStore
} from './ai-quota';

// Kostnadsskyddet: inga AI-anrop görs här. Databasens funktion ersätts av en
// delad räknare i minnet, vilket motsvarar flera instanser mot samma databas.

const NOON = Date.UTC(2026, 11, 20, 11, 0, 0);
const SMALL: AIQuotaLimits = { guestPerMinute: 3, guestPerDay: 5, userPerMinute: 3, userPerDay: 5, globalPerDay: 8 };
const guest = (id: string) => ({ kind: 'ip' as const, id });
const user = (id: string) => ({ kind: 'user' as const, id });

function guardWith(store: AIQuotaStore | null, fallback = new MemoryAIQuotaStore()) {
	return new AIQuotaGuard(() => store, fallback, () => SMALL);
}

describe('AIQuotaGuard', () => {
	it('0 är ett nödstopp, inte standardvärdet', async () => {
		const limits = readAIQuotaLimits({ AI_QUOTA_GLOBAL_PER_DAY: '0' });
		expect(limits.globalPerDay).toBe(0);
		const guard = new AIQuotaGuard(() => null, new MemoryAIQuotaStore(), () => limits);
		expect(await guard.consume(user('a'), NOON)).toMatchObject({ allowed: false, scope: 'global' });
	});

	it('väntar inte för länge på en databas som hänger', async () => {
		vi.useFakeTimers();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const pending = guardWith({ consume: () => new Promise(() => {}) }).consume(user('a'), NOON);
		await vi.advanceTimersByTimeAsync(3000);
		expect((await pending).allowed).toBe(true);
		warn.mockRestore();
		vi.useRealTimers();
	});

	it('stoppar efter minutgränsen och släpper igen nästa minut', async () => {
		const guard = guardWith(new MemoryAIQuotaStore());
		for (let n = 0; n < 3; n++) expect((await guard.consume(guest('203.0.113.5'), NOON)).allowed).toBe(true);
		const blocked = await guard.consume(guest('203.0.113.5'), NOON + 1000);
		expect(blocked).toMatchObject({ allowed: false, scope: 'minute' });
		expect((await guard.consume(guest('203.0.113.5'), NOON + 61_000)).allowed).toBe(true);
	});

	it('stoppar efter dygnsgränsen och räknar inte nekade anrop', async () => {
		const guard = guardWith(new MemoryAIQuotaStore());
		const at = (minute: number) => NOON + minute * 60_000;
		for (let n = 0; n < 5; n++) expect((await guard.consume(user('u1'), at(n))).allowed).toBe(true);
		expect(await guard.consume(user('u1'), at(6))).toMatchObject({ allowed: false, scope: 'day' });
		expect(await guard.consume(user('u1'), at(7))).toMatchObject({ allowed: false, scope: 'day' });
		// Ett annat konto påverkas inte av den första användarens gräns.
		expect((await guard.consume(user('u2'), at(8))).allowed).toBe(true);
	});

	it('har ett gemensamt dygnstak för hela tjänsten', async () => {
		const guard = guardWith(new MemoryAIQuotaStore());
		let allowed = 0;
		for (let n = 0; n < 20; n++) {
			if ((await guard.consume(guest(`198.51.100.${n}`), NOON + n * 60_000)).allowed) allowed += 1;
		}
		expect(allowed).toBe(8);
		expect(await guard.consume(user('ny'), NOON + 30 * 60_000)).toMatchObject({ allowed: false, scope: 'global' });
	});

	it('delar räknare mellan instanser och över en omstart', async () => {
		const database = new MemoryAIQuotaStore();
		const instanceA = guardWith(database);
		const instanceB = guardWith(database);
		for (let n = 0; n < 3; n++) await (n % 2 ? instanceA : instanceB).consume(guest('203.0.113.9'), NOON);
		expect(await instanceA.consume(guest('203.0.113.9'), NOON)).toMatchObject({ allowed: false });
		expect(await instanceB.consume(guest('203.0.113.9'), NOON)).toMatchObject({ allowed: false });
		const restarted = guardWith(database);
		expect(await restarted.consume(guest('203.0.113.9'), NOON)).toMatchObject({ allowed: false });
	});

	it('faller tillbaka på gränser i minnet när databasen inte svarar', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const failing: AIQuotaStore = { consume: vi.fn().mockRejectedValue(new Error('nätverksfel')) };
		const guard = guardWith(failing);
		for (let n = 0; n < 3; n++) expect((await guard.consume(guest('203.0.113.1'), NOON)).allowed).toBe(true);
		expect(await guard.consume(guest('203.0.113.1'), NOON)).toMatchObject({ allowed: false, scope: 'minute' });
		// Fjärde anropet stoppas lokalt utan att databasen frågas
		expect(failing.consume).toHaveBeenCalledTimes(3);
		warn.mockRestore();
	});

	it('behåller förbrukade anrop när databasen försvinner och kommer tillbaka', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const database = new MemoryAIQuotaStore();
		let healthy = true;
		const flaky: AIQuotaStore = {
			consume: (keys, now) => (healthy ? database.consume(keys, now) : Promise.reject(new Error('nätverksfel')))
		};
		const guard = guardWith(flaky);
		const id = user('konto-1');
		// Frisk databas: tre anrop i olika minuter
		for (let n = 0; n < 3; n++) expect((await guard.consume(id, NOON + n * 60_000)).allowed).toBe(true);
		// Avbrott: bara två anrop kvar av dygnets fem, inte fem nya
		healthy = false;
		for (let n = 3; n < 5; n++) expect((await guard.consume(id, NOON + n * 60_000)).allowed).toBe(true);
		expect(await guard.consume(id, NOON + 5 * 60_000)).toMatchObject({ allowed: false, scope: 'day' });
		// Tillbaka: databasen saknar avbrottets anrop, men dygnet är ändå slut
		healthy = true;
		expect(await guard.consume(id, NOON + 6 * 60_000)).toMatchObject({ allowed: false, scope: 'day' });
		warn.mockRestore();
	});

	it('räknar inte lokalt det som databasen nekar', async () => {
		const database = new MemoryAIQuotaStore();
		const guard = guardWith(database);
		const id = user('konto-2');
		// Minutgränsen nås i databasen; nekade försök får inte äta på dygnet lokalt
		for (let n = 0; n < 3; n++) expect((await guard.consume(id, NOON)).allowed).toBe(true);
		for (let n = 0; n < 10; n++) expect((await guard.consume(id, NOON)).allowed).toBe(false);
		expect((await guard.consume(id, NOON + 60_000)).allowed).toBe(true);
		expect((await guard.consume(id, NOON + 60_000)).allowed).toBe(true);
	});

	it('pausar databasanropen en stund när funktionen saknas (migrationen ej körd)', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const missing: AIQuotaStore = { consume: vi.fn().mockRejectedValue(new AIQuotaStoreError('PGRST202', true)) };
		const guard = guardWith(missing);
		await guard.consume(guest('203.0.113.1'), NOON);
		await guard.consume(guest('203.0.113.1'), NOON + 1000);
		expect(missing.consume).toHaveBeenCalledTimes(1);
		await guard.consume(guest('203.0.113.1'), NOON + 6 * 60_000);
		expect(missing.consume).toHaveBeenCalledTimes(2);
		warn.mockRestore();
	});
});

describe('nycklar och svar', () => {
	it('lagrar aldrig IP-adress eller konto-id i klartext', () => {
		const keys = buildAIQuotaKeys(guest('203.0.113.5'), NOON, DEFAULT_AI_QUOTA_LIMITS, 's'.repeat(32));
		const userKeys = buildAIQuotaKeys(user('3f1c7a2e-0000-4000-8000-000000000001'), NOON, DEFAULT_AI_QUOTA_LIMITS, 's'.repeat(32));
		const all = JSON.stringify([keys, userKeys]);
		expect(all).not.toContain('203.0.113.5');
		expect(all).not.toContain('3f1c7a2e');
		expect(keys.map((key) => key.key.length).every((length) => length <= 128)).toBe(true);
		expect(keys[2].key).toBe('g:d:2026-12-20');
	});

	it('gästens och kontots nycklar skiljer sig även för samma värde', () => {
		const a = buildAIQuotaKeys(guest('same'), NOON, DEFAULT_AI_QUOTA_LIMITS, 's'.repeat(32))[1].key;
		const b = buildAIQuotaKeys(user('same'), NOON, DEFAULT_AI_QUOTA_LIMITS, 's'.repeat(32))[1].key;
		expect(a).not.toBe(b);
	});

	it('läser gränser från miljön och ignorerar ogiltiga värden', () => {
		expect(readAIQuotaLimits({ AI_QUOTA_GUEST_PER_DAY: '30', AI_QUOTA_USER_PER_DAY: 'x', AI_QUOTA_GLOBAL_PER_DAY: '-1' })).toEqual({
			...DEFAULT_AI_QUOTA_LIMITS,
			guestPerDay: 30
		});
	});

	it('ger vänliga svar med stödlinje vid dygns- och tjänstegräns', () => {
		expect(AI_QUOTA_MESSAGES.day).toContain('90101');
		expect(AI_QUOTA_MESSAGES.global).toContain('112');
		expect(AI_QUOTA_MESSAGES.minute).toContain('Din text finns kvar');
		const parts = aiQuotaResponseParts({ allowed: false, scope: 'day', retryAfterSeconds: 3600 });
		expect(parts.headers['Retry-After']).toBe('3600');
		expect(parts.body).toMatchObject({ code: 'AI_QUOTA_LIMITED', scope: 'day' });
	});

	it('anropar databasfunktionen med parallella listor', async () => {
		const rpc = vi.fn().mockResolvedValue({ data: 'g:d:2026-12-20', error: null });
		const store = new SupabaseAIQuotaStore({ rpc } as unknown as ConstructorParameters<typeof SupabaseAIQuotaStore>[0]);
		const keys: AIQuotaKey[] = [{ key: 'a', limit: 1, ttlSeconds: 60 }, { key: 'b', limit: 2, ttlSeconds: 120 }];
		expect(await store.consume(keys)).toBe('g:d:2026-12-20');
		expect(rpc).toHaveBeenCalledWith('consume_ai_quota', { p_keys: ['a', 'b'], p_limits: [1, 2], p_ttl_seconds: [60, 120] });
		rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'saknas' } });
		await expect(store.consume(keys)).rejects.toMatchObject({ missingFunction: true });
	});
});
