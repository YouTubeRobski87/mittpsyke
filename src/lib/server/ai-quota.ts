// Kostnadsskydd för AI-anrop: minut- och dygnsgräns per gäst (IP) eller konto,
// plus ett gemensamt dygnstak för hela tjänsten.
//
// Räknarna ligger i databasen (funktionen public.consume_ai_quota) så att de
// gäller över omstarter och mellan flera serverinstanser. Om databasen inte
// svarar eller funktionen ännu saknas används räknare i minnet, så att
// gränserna fortfarande gäller per instans i stället för att försvinna.
//
// Gäst- och kontoidentiteter lagras aldrig i klartext: nyckeln är en HMAC med
// en hemlighet från servermiljön, och raderna försvinner efter två dygn.
//
// Krisgrinden ska alltid köras FÖRE den här kontrollen, så att ett akut
// säkerhetssvar aldrig kan stoppas av en gräns.

import { createHmac, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';
import { stockholmTodayKey } from '$lib/stockholm-date';
import { createServiceClient } from '$lib/server/supabase-admin';
import { withTimeout } from '$lib/server/ai/spend';

export type AIQuotaSubject = { kind: 'ip' | 'user'; id: string };
export type AIQuotaScope = 'minute' | 'day' | 'global';
export type AIQuotaDecision =
	| { allowed: true }
	| { allowed: false; scope: AIQuotaScope; retryAfterSeconds: number };

export type AIQuotaKey = { key: string; limit: number; ttlSeconds: number };

/** Lagring för räknarna. Returnerar nyckeln som stoppade anropet, annars null. */
export interface AIQuotaStore {
	consume(keys: AIQuotaKey[], now: number): Promise<string | null>;
}

export type AIQuotaLimits = {
	guestPerMinute: number;
	guestPerDay: number;
	userPerMinute: number;
	userPerDay: number;
	globalPerDay: number;
};

// Utgångsvärden. Den mest aktiva användaren de senaste 90 dagarna skrev 34
// chattmeddelanden på ett dygn, och hela tjänsten som mest 35 (inloggade).
export const DEFAULT_AI_QUOTA_LIMITS: AIQuotaLimits = {
	guestPerMinute: 10,
	guestPerDay: 80,
	userPerMinute: 15,
	userPerDay: 150,
	globalPerDay: 1500
};

const MINUTE_TTL_SECONDS = 120;
const DAY_TTL_SECONDS = 2 * 24 * 60 * 60;
const STORE_RETRY_AFTER_MS = 5 * 60_000;

type QuotaEnv = Record<string, string | undefined>;

/** 0 är tillåtet och stänger av AI-svaren. */
function limitValue(value: string | undefined, fallback: number): number {
	const parsed = Number.parseInt(value ?? '', 10);
	return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function readAIQuotaLimits(config: QuotaEnv = env): AIQuotaLimits {
	return {
		...DEFAULT_AI_QUOTA_LIMITS,
		guestPerDay: limitValue(config.AI_QUOTA_GUEST_PER_DAY, DEFAULT_AI_QUOTA_LIMITS.guestPerDay),
		userPerDay: limitValue(config.AI_QUOTA_USER_PER_DAY, DEFAULT_AI_QUOTA_LIMITS.userPerDay),
		globalPerDay: limitValue(config.AI_QUOTA_GLOBAL_PER_DAY, DEFAULT_AI_QUOTA_LIMITS.globalPerDay)
	};
}

// ---------------------------------------------------------------------------
// Nycklar
// ---------------------------------------------------------------------------

let processSecret: string | null = null;
let warnedMissingSecret = false;

function quotaSecret(): string {
	const configured = env.AI_QUOTA_SECRET || env.CHAT_ANON_CONSENT_SECRET;
	if (configured && configured.length >= 16) return configured;
	// Utan hemlighet blir nycklarna olika per instans. Gränserna gäller då
	// fortfarande, men bara per instans.
	if (!warnedMissingSecret) {
		warnedMissingSecret = true;
		console.warn('[ai-quota] missing AI_QUOTA_SECRET/CHAT_ANON_CONSENT_SECRET, keys are per instance');
	}
	processSecret ??= randomBytes(32).toString('hex');
	return processSecret;
}

export function hashQuotaSubject(subject: AIQuotaSubject, secret = quotaSecret()): string {
	return createHmac('sha256', secret)
		.update(`ai-quota:v1:${subject.kind}:${subject.id}`)
		.digest('hex')
		.slice(0, 32);
}

export function buildAIQuotaKeys(
	subject: AIQuotaSubject,
	now: number,
	limits: AIQuotaLimits,
	secret?: string
): AIQuotaKey[] {
	const subjectHash = hashQuotaSubject(subject, secret);
	const minute = Math.floor(now / 60_000);
	const day = stockholmTodayKey(new Date(now));
	const isGuest = subject.kind === 'ip';
	return [
		{
			key: `s:${subjectHash}:m:${minute}`,
			limit: isGuest ? limits.guestPerMinute : limits.userPerMinute,
			ttlSeconds: MINUTE_TTL_SECONDS
		},
		{
			key: `s:${subjectHash}:d:${day}`,
			limit: isGuest ? limits.guestPerDay : limits.userPerDay,
			ttlSeconds: DAY_TTL_SECONDS
		},
		{ key: `g:d:${day}`, limit: limits.globalPerDay, ttlSeconds: DAY_TTL_SECONDS }
	];
}

function scopeOfKey(key: string): AIQuotaScope {
	if (key.startsWith('g:')) return 'global';
	return key.includes(':m:') ? 'minute' : 'day';
}

/** Sekunder till nästa midnatt i Stockholm (sommartid ger högst en timmes fel). */
function secondsUntilStockholmMidnight(now: number): number {
	const parts = new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Stockholm',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(new Date(now));
	const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
	const elapsed = value('hour') * 3600 + value('minute') * 60 + value('second');
	return Math.max(60, 86_400 - elapsed);
}

// ---------------------------------------------------------------------------
// Lagring
// ---------------------------------------------------------------------------

/** Räknare i minnet. Samma regler som databasfunktionen: allt eller inget. */
export class MemoryAIQuotaStore implements AIQuotaStore {
	private counters = new Map<string, { count: number; expiresAt: number }>();

	constructor(private maxKeys = 20_000) {}

	async consume(keys: AIQuotaKey[], now: number): Promise<string | null> {
		if (this.counters.size > this.maxKeys) {
			for (const [key, counter] of this.counters) {
				if (counter.expiresAt <= now) this.counters.delete(key);
			}
		}
		const current = (key: string) => {
			const counter = this.counters.get(key);
			return counter && counter.expiresAt > now ? counter.count : 0;
		};
		for (const { key, limit } of keys) {
			if (current(key) + 1 > limit) return key;
		}
		for (const { key, ttlSeconds } of keys) {
			const count = current(key) + 1;
			const existing = this.counters.get(key);
			const expiresAt = existing && existing.expiresAt > now ? existing.expiresAt : now + ttlSeconds * 1000;
			this.counters.set(key, { count, expiresAt });
		}
		return null;
	}

	/** Lämnar tillbaka ett anrop som räknats här men nekats av databasen. */
	release(keys: AIQuotaKey[], now: number): void {
		for (const { key } of keys) {
			const counter = this.counters.get(key);
			if (!counter || counter.expiresAt <= now) continue;
			if (counter.count <= 1) this.counters.delete(key);
			else counter.count -= 1;
		}
	}
}

export class AIQuotaStoreError extends Error {
	constructor(
		message: string,
		readonly missingFunction = false
	) {
		super(message);
	}
}

/** Räknare i databasen via public.consume_ai_quota (bara service role får anropa). */
export class SupabaseAIQuotaStore implements AIQuotaStore {
	constructor(private client: Pick<SupabaseClient, 'rpc'>) {}

	async consume(keys: AIQuotaKey[]): Promise<string | null> {
		const { data, error } = await this.client.rpc('consume_ai_quota', {
			p_keys: keys.map((key) => key.key),
			p_limits: keys.map((key) => key.limit),
			p_ttl_seconds: keys.map((key) => key.ttlSeconds)
		});
		if (error) {
			const missingFunction = error.code === 'PGRST202' || error.code === '42883';
			throw new AIQuotaStoreError(error.code ?? 'rpc_error', missingFunction);
		}
		return typeof data === 'string' && data ? data : null;
	}
}

// ---------------------------------------------------------------------------
// Kontroll
// ---------------------------------------------------------------------------

export class AIQuotaGuard {
	private storeUnavailableUntil = 0;
	private lastStoreWarning = 0;

	constructor(
		private primary: () => AIQuotaStore | null,
		// Räknar alltid den här instansens anrop, även när databasen svarar. Då
		// nollställs inte skyddet om databasen försvinner, och anrop som gjordes
		// under ett avbrott (och saknas i databasen) räknas fortfarande efteråt.
		private local: MemoryAIQuotaStore = new MemoryAIQuotaStore(),
		private limits: () => AIQuotaLimits = () => readAIQuotaLimits()
	) {}

	async consume(subject: AIQuotaSubject, now = Date.now()): Promise<AIQuotaDecision> {
		const keys = buildAIQuotaKeys(subject, now, this.limits());
		const blocked = await this.consumeKeys(keys, now);
		if (!blocked) return { allowed: true };

		const scope = scopeOfKey(blocked);
		const retryAfterSeconds =
			scope === 'minute' ? Math.max(1, 60 - Math.floor((now % 60_000) / 1000)) : secondsUntilStockholmMidnight(now);
		console.warn('[ai-quota] limit reached', { scope, subject: subject.kind });
		return { allowed: false, scope, retryAfterSeconds };
	}

	private async consumeKeys(keys: AIQuotaKey[], now: number): Promise<string | null> {
		// Den lokala räknaren ser bara den här instansen och kan därför aldrig
		// neka mer än databasen, utom för anrop som databasen missade.
		const blockedLocally = await this.local.consume(keys, now);
		if (blockedLocally) return blockedLocally;

		const store = now >= this.storeUnavailableUntil ? this.primary() : null;
		if (!store) return null;
		try {
			const blocked = await withTimeout(store.consume(keys, now));
			// Nekade anrop ska inte räknas, varken i databasen eller lokalt
			if (blocked) this.local.release(keys, now);
			return blocked;
		} catch (error) {
			const missingFunction = error instanceof AIQuotaStoreError && error.missingFunction;
			if (missingFunction) this.storeUnavailableUntil = now + STORE_RETRY_AFTER_MS;
			if (now - this.lastStoreWarning > 60_000) {
				this.lastStoreWarning = now;
				console.warn('[ai-quota] durable store unavailable, using in-memory limits', {
					reason: error instanceof Error ? error.message : 'unknown',
					missingFunction
				});
			}
			// Den lokala räknaren har redan räknat anropet
			return null;
		}
	}
}

let serviceStore: AIQuotaStore | null | undefined;

function defaultPrimaryStore(): AIQuotaStore | null {
	if (serviceStore === undefined) {
		const client = createServiceClient();
		serviceStore = client ? new SupabaseAIQuotaStore(client) : null;
	}
	return serviceStore;
}

const defaultGuard = new AIQuotaGuard(defaultPrimaryStore);

/** Räknar ett AI-anrop för gästen eller kontot. Anropas direkt före AI-anropet. */
export function consumeAIQuota(subject: AIQuotaSubject, now = Date.now()): Promise<AIQuotaDecision> {
	return defaultGuard.consume(subject, now);
}

// ---------------------------------------------------------------------------
// Svar till användaren
// ---------------------------------------------------------------------------

export const AI_QUOTA_HELP_LINE =
	'Behöver du prata med någon nu kan du ringa Mind Självmordslinjen på 90101, dygnet runt. Är du under 18 år kan du ringa Bris på 116\u00a0111. Vid akut fara, ring 112.';

export const AI_QUOTA_MESSAGES: Record<AIQuotaScope, string> = {
	minute: `Du skickar lite för snabbt. Vänta en minut och försök igen. Din text finns kvar. ${AI_QUOTA_HELP_LINE}`,
	day: `Du har nått dagens gräns för AI-svar. Du kan fortsätta i morgon. Din text finns kvar. ${AI_QUOTA_HELP_LINE}`,
	global: `AI-svaren är pausade en stund eftersom tjänsten har nått sin gräns för i dag. Försök igen senare. ${AI_QUOTA_HELP_LINE}`
};

export const AI_QUOTA_ERROR_CODE = 'AI_QUOTA_LIMITED';

/** Rubriker och kropp för ett 429-svar. */
export function aiQuotaResponseParts(decision: Extract<AIQuotaDecision, { allowed: false }>) {
	return {
		body: { error: AI_QUOTA_MESSAGES[decision.scope], code: AI_QUOTA_ERROR_CODE, scope: decision.scope },
		headers: { 'Retry-After': String(decision.retryAfterSeconds), 'Cache-Control': 'private, no-store' }
	};
}
