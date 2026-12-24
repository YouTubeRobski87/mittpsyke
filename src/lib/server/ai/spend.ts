// Kostnadstak i USD för alla AI-anrop, per dygn och för hela tjänsten.
//
// Taket sitter i den fetch-funktion som OpenAI- och Claude-klienterna använder.
// Därför räknas varje HTTP-försök, även SDK:ernas egna omförsök, och ett nytt
// anropsställe kan inte hamna utanför (se spend-coverage.test.ts).
//
// Före anropet reserveras den högsta möjliga kostnaden. Efteråt räknas den av
// mot leverantörens rapporterade användning. Är användningen okänd ligger
// reservationen kvar, så att fel aldrig gör att för lite räknas.
//
// Bara datum och belopp sparas. Aldrig innehåll, konto eller adress.

import { env } from '$env/dynamic/private';
import { stockholmTodayKey } from '$lib/stockholm-date';
import { createServiceClient } from '$lib/server/supabase-admin';
import { CLAUDE_PRICES_PER_MTOK } from './models';

export const AI_BUDGET_ERROR_CODE = 'ai_budget_exceeded';
/** Databasen svarar inte och AI_BUDGET_REQUIRE_DATABASE är på. */
export const AI_BUDGET_UNAVAILABLE_CODE = 'ai_budget_unavailable';
const DEFAULT_DAILY_USD = 5;
const STORE_TIMEOUT_MS = 2_000;
const STORE_RETRY_AFTER_MS = 5 * 60_000;

// USD per miljon tokens, vilket är samma sak som mikro-USD per token.
// Kontrollera mot leverantörens prislista när en modell läggs till.
type Price = { input: number; output: number };
// OpenAI tar mer för hela anropet när underlaget är längre än 272 000 tokens.
const GPT_5_4 = { input: 2.5, output: 15, long: { over: 272_000, input: 5, output: 22.5 } };
const PRICES: Record<string, Price & { long?: Price & { over: number } }> = {
	...CLAUDE_PRICES_PER_MTOK,
	'gpt-4o-mini': { input: 0.15, output: 0.6 },
	'gpt-4o-mini-2024-07-18': { input: 0.15, output: 0.6 },
	'gpt-5.4': GPT_5_4,
	'gpt-5.4-2026-03-05': GPT_5_4,
	'text-embedding-3-small': { input: 0.02, output: 0 }
};
// En modell utan pris får inte anropas. Då kan taket inte garanteras.
const hasPrice = (model: string) => Object.hasOwn(PRICES, model);

export function costMicroUsd(model: string, inputTokens: number, outputTokens: number): number {
	if (!hasPrice(model)) throw new Error('unpriced_model');
	const base = PRICES[model];
	const price = base.long && inputTokens > base.long.over ? base.long : base;
	// Avrundningen före ceil tar bort flyttalsbrus.
	return Math.ceil(Number((inputTokens * price.input + outputTokens * price.output).toFixed(6)));
}

/** Dygnstaket. 0 stänger av AI-anropen. Ogiltiga värden ger standardvärdet. */
export function readDailyCapMicroUsd(config: Record<string, string | undefined> = env): number {
	const raw = config.AI_BUDGET_DAILY_USD?.trim();
	const usd = raw ? Number(raw) : DEFAULT_DAILY_USD;
	return Math.round((Number.isFinite(usd) && usd >= 0 ? usd : DEFAULT_DAILY_USD) * 1_000_000);
}

/**
 * Med `true` stoppas AI-anropen när databasen inte svarar, i stället för att
 * taket räknas i minnet. Slås på först när migrationen är körd och kontrollerad,
 * annars stängs all AI av.
 */
export function readRequireDatabase(config: Record<string, string | undefined> = env): boolean {
	return config.AI_BUDGET_REQUIRE_DATABASE?.trim() === 'true';
}

// ---------------------------------------------------------------------------
// Huvudbok
// ---------------------------------------------------------------------------

export interface SpendStore {
	/** Lägger till kostnaden om den ryms under taket. Måste vara atomär. */
	reserve(day: string, costMicroUsd: number, capMicroUsd: number): Promise<boolean>;
	settle(day: string, deltaMicroUsd: number): Promise<void>;
}

export type SpendReservation = { settle(actualMicroUsd: number): Promise<void> };

/** Databasen får aldrig hålla ett svar till användaren. */
export function withTimeout<T>(work: Promise<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout>;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error('timeout')), STORE_TIMEOUT_MS);
	});
	return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export class SpendLedger {
	// Räknar alltid den här instansens kostnad. Försvinner databasen gäller
	// taket fortfarande per instans, utan att det redan använda glöms.
	// `missed` är det som databasen inte har fått veta. Det förs över när den
	// svarar igen, så att en omstart efter ett avbrott inte glömmer kostnaden.
	private local = { day: '', used: 0, missed: 0 };
	private storeUnavailableUntil = 0;
	private lastWarning = 0;

	constructor(
		private primary: () => SpendStore | null,
		private cap: () => number,
		private requireStore: () => boolean = () => false
	) {}

	/** Null betyder att taket är nått. Kastar när databasen krävs men inte svarar. */
	async reserve(cost: number, now = Date.now()): Promise<SpendReservation | null> {
		const day = stockholmTodayKey(new Date(now));
		if (this.local.day !== day) this.local = { day, used: 0, missed: 0 };
		const local = this.local;
		const cap = this.cap();
		if (local.used + cost > cap) return null;
		local.used += cost;

		const store = now >= this.storeUnavailableUntil ? this.primary() : null;
		let stored = false;
		let denied = false;
		if (store) {
			try {
				stored = await withTimeout(store.reserve(day, cost, cap));
				denied = !stored;
			} catch (error) {
				this.storeFailed(error, now);
			}
		}
		// Reservationen har skapat dygnets rad, så nu kan det missade föras över.
		if (store && (stored || denied)) await this.syncMissed(store, local, now);
		if (denied) {
			local.used -= cost;
			return null;
		}
		if (!stored && this.requireStore()) {
			local.used -= cost;
			throw new SpendStoreUnavailableError();
		}
		if (!stored) local.missed += cost;

		let open = true;
		return {
			settle: async (actual) => {
				if (!open) return;
				open = false;
				const delta = actual - cost;
				local.used += delta;
				if (!store || !stored) {
					local.missed += delta;
					return;
				}
				if (delta === 0) return;
				try {
					await withTimeout(store.settle(day, delta));
				} catch (error) {
					// En lägre kostnad får gå förlorad, en högre får det inte.
					if (delta > 0) local.missed += delta;
					this.storeFailed(error, now);
				}
			}
		};
	}

	private async syncMissed(store: SpendStore, local: { day: string; missed: number }, now: number) {
		const missed = local.missed;
		if (missed === 0) return;
		// Nollställs före anropet, så att samtidiga anrop inte för över samma belopp.
		local.missed = 0;
		try {
			await withTimeout(store.settle(local.day, missed));
		} catch (error) {
			// Överföringen kan ha hunnit sparas. Bara tillägg görs om, för då kan
			// felet bara ge en för hög summa och aldrig en för låg.
			if (missed > 0) local.missed += missed;
			this.storeFailed(error, now);
		}
	}

	private storeFailed(error: unknown, now: number) {
		const missing = error instanceof MissingSpendFunctionError;
		if (missing) this.storeUnavailableUntil = now + STORE_RETRY_AFTER_MS;
		if (now - this.lastWarning < 60_000) return;
		this.lastWarning = now;
		console.warn('[ai-spend] durable store unavailable', {
			action: this.requireStore() ? 'refusing_ai' : 'in_memory_budget',
			reason: missing ? 'missing_function' : error instanceof Error ? error.message : 'unknown'
		});
	}
}

class MissingSpendFunctionError extends Error {}
class SpendStoreUnavailableError extends Error {}

function supabaseSpendStore(): SpendStore | null {
	const client = createServiceClient();
	if (!client) return null;
	const call = async (name: string, args: Record<string, unknown>) => {
		const { data, error } = await client.rpc(name, args);
		if (error?.code === 'PGRST202' || error?.code === '42883') throw new MissingSpendFunctionError();
		if (error) throw new Error(error.code ?? 'rpc_error');
		return data;
	};
	return {
		reserve: async (day, cost, cap) =>
			(await call('reserve_ai_spend', { p_day: day, p_cost: cost, p_cap: cap })) === true,
		settle: async (day, delta) => {
			await call('settle_ai_spend', { p_day: day, p_delta: delta });
		}
	};
}

let serviceStore: SpendStore | null | undefined;
const defaultLedger = new SpendLedger(
	() => (serviceStore === undefined ? (serviceStore = supabaseSpendStore()) : serviceStore),
	() => readDailyCapMicroUsd(),
	() => readRequireDatabase()
);

// ---------------------------------------------------------------------------
// Mätt fetch
// ---------------------------------------------------------------------------

function refusal(status: number, code: string): Response {
	return new Response(JSON.stringify({ type: 'error', error: { type: code, code, message: code } }), {
		status,
		// Båda SDK:erna läser rubriken och låter då bli att försöka igen.
		headers: { 'content-type': 'application/json', 'x-should-retry': 'false' }
	});
}

const withMarkup = (cost: number, factor: number) => Math.ceil(Number((cost * factor).toFixed(6)));

type Usage = Record<string, unknown> | null | undefined;

function usageCost(model: string, usage: Usage, tier?: unknown): number | null {
	const tokens = (name: string) => (typeof usage?.[name] === 'number' ? (usage[name] as number) : 0);
	if (typeof usage?.prompt_tokens === 'number') {
		// Cachade tokens ingår i prompt_tokens och räknas till fullt pris.
		// Förtur kostar som mest dubbelt och kan vara påslaget i OpenAI-projektet.
		const factor = tier === 'priority' || tier === 'fast' ? 2 : 1;
		return factor * costMicroUsd(model, tokens('prompt_tokens'), tokens('completion_tokens'));
	}
	if (typeof usage?.input_tokens === 'number') {
		// Claude redovisar cachade tokens separat. Skrivning kostar som mest dubbelt.
		const input = tokens('input_tokens') + 2 * tokens('cache_creation_input_tokens') + tokens('cache_read_input_tokens');
		return costMicroUsd(model, input, tokens('output_tokens'));
	}
	return null;
}

export function createMeteredFetch(
	ledger: SpendLedger = defaultLedger,
	send: typeof fetch = (input, init) => globalThis.fetch(input, init)
): typeof fetch {
	return async (input, init) => {
		const url = input instanceof Request ? input.url : String(input);
		const raw = typeof init?.body === 'string' ? init.body : '';
		let body: Record<string, unknown> | null = null;
		try {
			body = JSON.parse(raw);
		} catch {
			// Ett anrop som inte går att räkna på får inte skickas.
		}
		const model = typeof body?.model === 'string' ? body.model : '';
		const maxOutput = new URL(url).pathname.endsWith('/embeddings') ? 0 : (body?.max_completion_tokens ?? body?.max_tokens);
		if (!model || typeof maxOutput !== 'number') {
			console.error('[ai:config]', { label: 'ai-spend', kind: 'configuration', providerCode: 'ai_budget_unbounded' });
			return refusal(400, 'ai_budget_unbounded');
		}

		if (!hasPrice(model)) {
			console.error('[ai:config]', { label: 'ai-spend', kind: 'configuration', providerCode: 'ai_budget_unpriced' });
			return refusal(400, 'ai_budget_unpriced');
		}

		// En token är minst en byte, så antalet byte är en säker övre gräns.
		// Regionala adresser (till exempel eu.api.openai.com) kostar tio procent mer.
		const regional = ['api.openai.com', 'api.anthropic.com'].includes(new URL(url).hostname) ? 1 : 1.1;
		const answers = typeof body?.n === 'number' && body.n > 1 ? body.n : 1;
		let reservation: SpendReservation | null;
		try {
			reservation = await ledger.reserve(withMarkup(costMicroUsd(model, Buffer.byteLength(raw), maxOutput * answers), regional));
		} catch (error) {
			if (!(error instanceof SpendStoreUnavailableError)) throw error;
			return refusal(503, AI_BUDGET_UNAVAILABLE_CODE);
		}
		if (!reservation) {
			console.warn('[ai-spend] daily budget reached');
			return refusal(429, AI_BUDGET_ERROR_CODE);
		}

		const response = await send(input, init);
		if (!response.ok) {
			// 4xx avvisas innan modellen körs. Efter 408 och 5xx kan den ha körts.
			if (response.status >= 400 && response.status < 500 && response.status !== 408) await reservation.settle(0);
			return response;
		}
		// Strömmade svar läses inte här. Reservationen ligger då kvar.
		if (response.headers.get('content-type')?.includes('text/event-stream')) return response;

		const text = await response.text();
		let usage: Usage;
		let tier: unknown;
		try {
			({ usage, service_tier: tier } = JSON.parse(text) as { usage?: Usage; service_tier?: unknown });
		} catch {
			// Okänd användning: hela reservationen räknas.
		}
		const actual = usageCost(model, usage, tier);
		if (actual !== null) await reservation.settle(withMarkup(actual, regional));
		return new Response(text, { status: response.status, statusText: response.statusText, headers: response.headers });
	};
}

/** Ska användas av alla klienter som anropar en AI-leverantör. */
export const meteredFetch = createMeteredFetch();
