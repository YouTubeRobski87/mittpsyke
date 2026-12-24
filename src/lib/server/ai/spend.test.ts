import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/supabase-admin', () => ({ createServiceClient: () => null }));

import { SpendLedger, costMicroUsd, createMeteredFetch, readDailyCapMicroUsd, readRequireDatabase, type SpendStore } from './spend';

const URL_CHAT = 'https://api.openai.com/v1/chat/completions';
const NOW = Date.parse('2026-12-24T12:00:00Z');

/** Räknar som databasen: villkor och uppräkning i ett steg. */
class FakeStore implements SpendStore {
	days = new Map<string, number>();
	async reserve(day: string, cost: number, cap: number) {
		const used = this.days.get(day) ?? 0;
		if (used + cost > cap) return false;
		this.days.set(day, used + cost);
		return true;
	}
	async settle(day: string, delta: number) {
		// Som i databasen: bara en rad som redan finns ändras.
		const used = this.days.get(day);
		if (used !== undefined) this.days.set(day, Math.max(0, used + delta));
	}
	get total() {
		return [...this.days.values()].reduce((a, b) => a + b, 0);
	}
}

const body = (extra: Record<string, unknown> = {}) =>
	JSON.stringify({ model: 'gpt-5.4', max_completion_tokens: 100, messages: [{ role: 'user', content: 'hej' }], ...extra });
const init = (text = body()) => ({ method: 'POST', body: text });
const reply = (usage: unknown, status = 200) =>
	new Response(JSON.stringify({ choices: [], usage }), { status, headers: { 'content-type': 'application/json' } });
const setup = (send: () => Promise<Response>, cap = 5_000_000) => {
	const store = new FakeStore();
	const spy = vi.fn(send);
	const metered = createMeteredFetch(new SpendLedger(() => store, () => cap), spy as unknown as typeof fetch);
	return { store, spy, metered };
};

describe('kostnad per modell', () => {
	it('räknar input och output med modellens egna priser', () => {
		expect(costMicroUsd('gpt-5.4', 1000, 100)).toBe(1000 * 2.5 + 100 * 15);
		expect(costMicroUsd('gpt-4o-mini', 1000, 100)).toBe(Math.ceil(1000 * 0.15 + 100 * 0.6));
		expect(costMicroUsd('claude-opus-5', 1000, 100)).toBe(1000 * 5 + 100 * 25);
		expect(costMicroUsd('claude-haiku-4-5', 1000, 100)).toBe(1000 + 100 * 5);
		expect(costMicroUsd('text-embedding-3-small', 1000, 0)).toBe(20);
	});
	it('har inget pris för en okänd modell, inte ens ett ärvt objektnamn', () => {
		for (const name of ['okänd', 'gpt-5.4-pro', 'constructor', '__proto__']) expect(() => costMicroUsd(name, 1, 1)).toThrow();
	});
	it('räknar långa underlag till OpenAI:s högre pris', () => {
		expect(costMicroUsd('gpt-5.4', 272_000, 100)).toBe(272_000 * 2.5 + 100 * 15);
		expect(costMicroUsd('gpt-5.4', 272_001, 100)).toBe(Math.ceil(272_001 * 5 + 100 * 22.5));
	});
	it('taket kan ställas in, 0 stänger av och skräp ger 5 USD', () => {
		expect(readDailyCapMicroUsd({})).toBe(5_000_000);
		expect(readDailyCapMicroUsd({ AI_BUDGET_DAILY_USD: '2.5' })).toBe(2_500_000);
		expect(readDailyCapMicroUsd({ AI_BUDGET_DAILY_USD: '0' })).toBe(0);
		for (const v of ['', 'fem', '-1', 'Infinity']) expect(readDailyCapMicroUsd({ AI_BUDGET_DAILY_USD: v })).toBe(5_000_000);
	});
});

describe('mätt anrop', () => {
	it('reserverar högsta kostnaden före anropet och räknar av mot verklig användning', async () => {
		let during = 0;
		const s: ReturnType<typeof setup> = setup(async () => {
			during = s.store.total;
			return reply({ prompt_tokens: 40, completion_tokens: 10 });
		});
		const response = await s.metered(URL_CHAT, init());
		expect(during).toBe(costMicroUsd('gpt-5.4', Buffer.byteLength(body()), 100));
		expect(s.store.total).toBe(costMicroUsd('gpt-5.4', 40, 10));
		expect((await response.json()).usage.prompt_tokens).toBe(40);
	});
	it('räknar Claudes användning, även cachade tokens', async () => {
		const s = setup(async () => reply({ input_tokens: 40, output_tokens: 10, cache_creation_input_tokens: 5, cache_read_input_tokens: 5 }));
		await s.metered('https://api.anthropic.com/v1/messages', init(JSON.stringify({ model: 'claude-opus-5', max_tokens: 100, messages: [] })));
		expect(s.store.total).toBe(costMicroUsd('claude-opus-5', 40 + 2 * 5 + 5, 10));
	});
	it('behåller hela reservationen när användningen är okänd', async () => {
		const full = costMicroUsd('gpt-5.4', Buffer.byteLength(body()), 100);
		const noUsage = setup(async () => reply(undefined));
		await noUsage.metered(URL_CHAT, init());
		expect(noUsage.store.total).toBe(full);
		const broken = setup(async () => { throw new Error('avbrott'); });
		await expect(broken.metered(URL_CHAT, init())).rejects.toThrow('avbrott');
		expect(broken.store.total).toBe(full);
		const serverError = setup(async () => reply(undefined, 500));
		await serverError.metered(URL_CHAT, init());
		expect(serverError.store.total).toBe(full);
	});
	it('lämnar tillbaka reservationen när leverantören avvisar anropet direkt', async () => {
		for (const status of [400, 401, 429]) {
			const s = setup(async () => reply(undefined, status));
			expect((await s.metered(URL_CHAT, init())).status).toBe(status);
			expect(s.store.total).toBe(0);
		}
	});
	it('stoppar före leverantören när taket är nått och ber SDK:n att inte försöka igen', async () => {
		const s = setup(async () => reply({}), 0);
		const response = await s.metered(URL_CHAT, init());
		expect(s.spy).not.toHaveBeenCalled();
		expect(response.status).toBe(429);
		expect(response.headers.get('x-should-retry')).toBe('false');
		expect((await response.json()).error.code).toBe('ai_budget_exceeded');
	});
	it('stoppar anrop utan övre gräns för svaret', async () => {
		const s = setup(async () => reply({}));
		const response = await s.metered(URL_CHAT, init(body({ max_completion_tokens: undefined })));
		expect(response.status).toBe(400);
		expect(s.spy).not.toHaveBeenCalled();
	});
	it('skickar aldrig ett anrop till en modell utan pris', async () => {
		const s = setup(async () => reply(undefined));
		const response = await s.metered(URL_CHAT, init(body({ model: 'gpt-5.4-pro' })));
		expect((await response.json()).error.code).toBe('ai_budget_unpriced');
		expect(s.spy).not.toHaveBeenCalled();
		expect(s.store.total).toBe(0);
	});
	it('reserverar för flera svar när anropet ber om det', async () => {
		const s = setup(async () => reply(undefined));
		const text = body({ n: 3 });
		await s.metered(URL_CHAT, init(text));
		expect(s.store.total).toBe(costMicroUsd('gpt-5.4', Buffer.byteLength(text), 300));
	});
	it('räknar dubbelt när leverantören har kört anropet med förtur', async () => {
		const send = (tier: string) => async () => new Response(JSON.stringify({ service_tier: tier, usage: { prompt_tokens: 10, completion_tokens: 5 } }), { headers: { 'content-type': 'application/json' } });
		const normal = setup(send('default'));
		await normal.metered(URL_CHAT, init());
		for (const tier of ['priority', 'fast']) {
			const s = setup(send(tier));
			await s.metered(URL_CHAT, init());
			expect(s.store.total).toBe(2 * normal.store.total);
		}
	});
	it('lägger på tio procent för en regional adress', async () => {
		const cost = async (url: string) => {
			const s = setup(async () => reply(undefined));
			await s.metered(url, init());
			return s.store.total;
		};
		expect(await cost('https://eu.api.openai.com/v1/chat/completions')).toBe(Math.ceil((await cost(URL_CHAT)) * 11 / 10));
	});
	it('tappar inte en kostnad som blev högre än reservationen när databasen föll bort', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const store = new FakeStore();
		const ledger = new SpendLedger(() => store, () => 1_000);
		const reservation = await ledger.reserve(10, NOW);
		const settle = store.settle;
		store.settle = () => Promise.reject(new Error('nere'));
		await reservation!.settle(25);
		store.settle = settle;
		await ledger.reserve(1, NOW);
		expect(store.total).toBe(26);
		warn.mockRestore();
	});
	it('släpper aldrig igenom fler samtidiga anrop än taket rymmer', async () => {
		const cost = costMicroUsd('gpt-5.4', Buffer.byteLength(body()), 100);
		const s = setup(async () => reply(undefined), cost * 7 + 1);
		const statuses = await Promise.all(Array.from({ length: 30 }, () => s.metered(URL_CHAT, init()).then((r) => r.status)));
		expect(statuses.filter((x) => x === 200)).toHaveLength(7);
		expect(s.store.total).toBe(cost * 7);
	});
});

describe('huvudbok', () => {
	it('delar taket mellan instanser och överlever omstart', async () => {
		const store = new FakeStore();
		const ledger = () => new SpendLedger(() => store, () => 100);
		expect(await ledger().reserve(60, NOW)).not.toBeNull();
		expect(await ledger().reserve(60, NOW)).toBeNull();
		expect(await ledger().reserve(40, NOW)).not.toBeNull();
		expect(await ledger().reserve(100, NOW + 86_400_000)).not.toBeNull();
	});
	it('räknar lokalt när databasen saknas, och glömmer inte det som redan använts', async () => {
		const store = new FakeStore();
		let up = true;
		const flaky: SpendStore = {
			reserve: (...a) => (up ? store.reserve(...a) : Promise.reject(new Error('nere'))),
			settle: (...a) => (up ? store.settle(...a) : Promise.reject(new Error('nere')))
		};
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const ledger = new SpendLedger(() => flaky, () => 100);
		expect(await ledger.reserve(70, NOW)).not.toBeNull();
		up = false;
		expect(await ledger.reserve(40, NOW)).toBeNull();
		const r = await ledger.reserve(30, NOW);
		expect(r).not.toBeNull();
		await r!.settle(10);
		expect(await ledger.reserve(20, NOW)).not.toBeNull();
		expect(warn).toHaveBeenCalled();
		warn.mockRestore();
	});
	it('för över det som användes under ett databasavbrott, så att en omstart inte glömmer det', async () => {
		const store = new FakeStore();
		let up = true;
		const flaky: SpendStore = {
			reserve: (...a) => (up ? store.reserve(...a) : Promise.reject(new Error('nere'))),
			settle: (...a) => (up ? store.settle(...a) : Promise.reject(new Error('nere')))
		};
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const ledger = new SpendLedger(() => flaky, () => 100);
		up = false;
		const r = await ledger.reserve(70, NOW);
		await r!.settle(60);
		up = true;
		expect(await ledger.reserve(10, NOW)).not.toBeNull();
		expect(store.total).toBe(70);
		// Ny instans efter omstart: bara 30 återstår av dygnets 100.
		expect(await new SpendLedger(() => flaky, () => 100).reserve(31, NOW)).toBeNull();
		warn.mockRestore();
	});
	it('för aldrig över samma avbrott två gånger', async () => {
		const store = new FakeStore();
		let up = false;
		const flaky: SpendStore = {
			reserve: (...a) => (up ? store.reserve(...a) : Promise.reject(new Error('nere'))),
			settle: (...a) => (up ? store.settle(...a) : Promise.reject(new Error('nere')))
		};
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const ledger = new SpendLedger(() => flaky, () => 1000);
		await ledger.reserve(70, NOW);
		up = true;
		await Promise.all([ledger.reserve(10, NOW), ledger.reserve(10, NOW), ledger.reserve(10, NOW)]);
		expect(store.total).toBe(100);
		warn.mockRestore();
	});
	it('räknar av varje reservation högst en gång', async () => {
		const store = new FakeStore();
		const r = await new SpendLedger(() => store, () => 100).reserve(60, NOW);
		await r!.settle(10);
		await r!.settle(0);
		expect(store.total).toBe(10);
	});
	it('väntar inte för länge på en databas som hänger', async () => {
		vi.useFakeTimers();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const hanging: SpendStore = { reserve: () => new Promise(() => {}), settle: async () => {} };
		const pending = new SpendLedger(() => hanging, () => 100).reserve(60, NOW);
		await vi.advanceTimersByTimeAsync(3000);
		expect(await pending).not.toBeNull();
		warn.mockRestore();
		vi.useRealTimers();
	});
});

describe('krav på databasen (AI_BUDGET_REQUIRE_DATABASE)', () => {
	const down: SpendStore = { reserve: () => Promise.reject(new Error('nere')), settle: async () => {} };
	const run = async (store: SpendStore | null, required: boolean) => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const send = vi.fn(async () => reply({ prompt_tokens: 1, completion_tokens: 1 }));
		const metered = createMeteredFetch(new SpendLedger(() => store, () => 5_000_000, () => required), send as unknown as typeof fetch);
		const response = await metered(URL_CHAT, init());
		warn.mockRestore();
		return { send, response };
	};
	it('är av som standard och slås bara på med true', () => {
		for (const v of [undefined, '', 'false', '1', 'ja']) expect(readRequireDatabase({ AI_BUDGET_REQUIRE_DATABASE: v })).toBe(false);
		expect(readRequireDatabase({ AI_BUDGET_REQUIRE_DATABASE: ' true ' })).toBe(true);
	});
	it('nekar AI när databasen är nere eller saknas', async () => {
		for (const store of [down, null]) {
			const { send, response } = await run(store, true);
			expect(send).not.toHaveBeenCalled();
			expect((await response.json()).error.code).toBe('ai_budget_unavailable');
			expect(response.headers.get('x-should-retry')).toBe('false');
		}
	});
	it('släpper igenom när kravet är av eller databasen svarar', async () => {
		expect((await run(down, false)).send).toHaveBeenCalledTimes(1);
		expect((await run(new FakeStore(), true)).send).toHaveBeenCalledTimes(1);
	});
	it('återhämtar sig direkt när databasen svarar igen, utan att det nekade räknas', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const store = new FakeStore();
		let up = false;
		const ledger = new SpendLedger(() => (up ? store : down), () => 100, () => true);
		await expect(ledger.reserve(90, NOW)).rejects.toThrow();
		up = true;
		expect(await ledger.reserve(100, NOW)).not.toBeNull();
		expect(store.total).toBe(100);
		warn.mockRestore();
	});
});
