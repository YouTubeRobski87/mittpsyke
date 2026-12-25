import { json } from '@sveltejs/kit';
import { hasHealthConsentRecord, hasSensitiveConsentHeader } from '$lib/consent';
import { MIN_PERIOD_SUMMARY_ENTRIES } from '$lib/progress-period-summary';
import { generateAIText } from '$lib/server/ai/text-generation';
import { consumeAIQuota } from '$lib/server/ai-quota';
import { hasDiaryAiConsent } from '$lib/server/diary-ai-consent';
import {
	buildPeriodSummaryRequest,
	omitPeriodSummaryEntries,
	parsePeriodSummary,
	reflectionContext,
	periodSummarySnapshotId,
	selectPeriodSummaryEntries
} from '$lib/server/progress-period-summary';
import { loadSummaryRows } from '$lib/server/progress-rows';
import { createServiceClient, createTokenClient } from '$lib/server/supabase-admin';
import { stockholmTodayKey } from '$lib/stockholm-date';
import type { RequestHandler } from './$types';

// "Det du har skrivit" i Framsteg: en sammanhängande text om hela dagboken.
//
// GET visar urvalet för granskning: omfånget, exakt de texter som skulle
// skickas och en ögonblicksbild. Ingen AI-tjänst anropas.
// POST skickar urvalet till AI efter ett uttryckligt val, och bara när både
// hälsodatasamtycket och dagboks-AI-samtycket finns. Båda kontrolleras igen
// precis före och direkt efter anropet. Genereringen sparar ingen sammanfattning.

const RATE_LIMIT_MS = 60_000;
const DAILY_LIMIT = 5;
const lastCallByUser = new Map<string, number>();
const dailyCallsByUser = new Map<string, { day: string; count: number }>();

function respond(body: object, status = 200) {
	return json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

const healthConsentRequired = () => respond({ reason: 'health-consent' }, 403);
const aiConsentRequired = () => respond({ reason: 'ai-consent' }, 403);

/** Ett anrop per minut och högst DAILY_LIMIT per dygn och konto. Räknas bara för anrop som når AI. */
function takeRateLimit(userId: string, now: number): 'ok' | 'rate-limit' | 'daily-limit' {
	for (const [id, previous] of lastCallByUser) {
		if (now - previous >= RATE_LIMIT_MS) lastCallByUser.delete(id);
	}
	const today = stockholmTodayKey(new Date(now));
	for (const [id, entry] of dailyCallsByUser) {
		if (entry.day !== today) dailyCallsByUser.delete(id);
	}
	if (lastCallByUser.has(userId)) return 'rate-limit';
	const daily = dailyCallsByUser.get(userId) ?? { day: today, count: 0 };
	if (daily.count >= DAILY_LIMIT) return 'daily-limit';
	lastCallByUser.set(userId, now);
	dailyCallsByUser.set(userId, { day: today, count: daily.count + 1 });
	return 'ok';
}

/** Lämnar tillbaka en reservation från takeRateLimit när anropet aldrig når AI. */
function releaseRateLimit(userId: string, now: number) {
	if (lastCallByUser.get(userId) === now) lastCallByUser.delete(userId);
	const daily = dailyCallsByUser.get(userId);
	if (daily && daily.count > 0) dailyCallsByUser.set(userId, { ...daily, count: daily.count - 1 });
}

const handle: RequestHandler = async ({ request }) => {
	if (!hasSensitiveConsentHeader(request)) return healthConsentRequired();
	const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
	if (!token) return respond({}, 401);
	const supabase = createTokenClient(token);
	if (!supabase) return respond({}, 503);

	const {
		data: { user },
		error: authError
	} = await supabase.auth.getUser();
	if (authError || !user || user.is_anonymous) return respond({}, 401);
	// Samtycket läses från Auth, aldrig från en header eller ett sessionsanspråk.
	const healthConsent = user.user_metadata?.health_data_processing_consent;
	if (!hasHealthConsentRecord(healthConsent)) return healthConsentRequired();

	const hasCurrentHealthConsent = async () => {
		const {
			data: { user: current },
			error
		} = await supabase.auth.getUser();
		const record = current?.user_metadata?.health_data_processing_consent;
		return (
			!error &&
			current?.id === user.id &&
			!current.is_anonymous &&
			hasHealthConsentRecord(record) &&
			record.timestamp === healthConsent.timestamp
		);
	};

	const preview = request.method === 'GET';
	const input = preview ? null : ((await request.json().catch(() => null)) as Record<string, unknown> | null);
	if (
		!preview &&
		(input?.confirmed !== true || typeof input.snapshotId !== 'string' || !/^[a-f0-9]{64}$/.test(input.snapshotId))
	) {
		return respond({}, 400);
	}

	const service = preview ? null : createServiceClient();
	if (!preview && !service) return respond({}, 503);
	if (service && !(await hasDiaryAiConsent(service, user.id))) return aiConsentRequired();

	const readSelection = async () => {
		const { rows, truncated, error } = await loadSummaryRows(supabase, user.id);
		return error ? null : selectPeriodSummaryEntries(rows, { truncated });
	};
	const selection = await readSelection();
	if (!selection) return respond({}, 503);
	if (preview && !(await hasCurrentHealthConsent())) return healthConsentRequired();
	if (selection.entries.length < MIN_PERIOD_SUMMARY_ENTRIES) {
		return respond({ reason: 'insufficient-data', basis: selection.basis }, 422);
	}
	const snapshotId = await periodSummarySnapshotId(user.id, selection);
	// Användaren får se exakt de texter som skulle skickas, för att kunna granska
	// och godkänna urvalet. Det är kontots egna anteckningar; inget skickas vidare.
	if (preview) return respond({ ...selection.basis, snapshotId, entries: selection.entries });
	if (!service || input?.snapshotId !== snapshotId) return respond({ reason: 'changed' }, 409);
	// Det användaren valde bort i granskningen skickas aldrig.
	const approved = omitPeriodSummaryEntries(selection, input.omit ?? []);
	if (!approved) return respond({}, 400);
	if (approved.entries.length < MIN_PERIOD_SUMMARY_ENTRIES) return respond({ reason: 'too-few-selected' }, 422);

	// Kontrolleras igen efter läsningen, innan AI-tjänsten ser något.
	if (!(await hasDiaryAiConsent(service, user.id))) return aiConsentRequired();
	if (!(await hasCurrentHealthConsent())) return healthConsentRequired();
	if (request.signal.aborted) return respond({}, 408);
	const reservedAt = Date.now();
	const limit = takeRateLimit(user.id, reservedAt);
	if (limit !== 'ok') return respond({ reason: limit }, 429);
	// Delat kostnadsskydd per konto och för hela tjänsten, över instanser.
	// Nekas anropet här når det aldrig AI, så sammanfattningens egen
	// reservation lämnas tillbaka och dagens försök räknas inte.
	const quota = await consumeAIQuota({ kind: 'user', id: user.id });
	if (!quota.allowed) {
		releaseRateLimit(user.id, reservedAt);
		return respond({ reason: quota.scope === 'minute' ? 'rate-limit' : 'daily-limit' }, 429);
	}

	try {
		const { text } = await generateAIText({ ...buildPeriodSummaryRequest(approved.entries), maxRetries: 0 });
		if (request.signal.aborted) return respond({}, 408);
		// Underlaget får inte ha ändrats medan modellen arbetade.
		const current = await readSelection();
		if (!current || (await periodSummarySnapshotId(user.id, current)) !== snapshotId) {
			return respond({ reason: 'changed' }, 409);
		}
		if (!(await hasDiaryAiConsent(service, user.id))) return aiConsentRequired();
		if (!(await hasCurrentHealthConsent())) return healthConsentRequired();
		if (request.signal.aborted) return respond({}, 408);

		// Svaret kontrolleras bara mot det som faktiskt skickades.
		const parsed = parsePeriodSummary(text, approved);
		if (parsed.status === 'ok') return respond({
			...parsed.result,
			context: reflectionContext(parsed.result, approved.entries),
			identity: {
				summary_id: crypto.randomUUID(),
				generated_at: new Date().toISOString(),
				first_date: parsed.result.basis.firstDate,
				last_date: parsed.result.basis.lastDate
			}
		});
		return parsed.status === 'withheld'
			? respond({ reason: 'withheld' }, 422)
			: respond({ reason: 'invalid-response' }, 422);
	} catch {
		return respond({}, 502);
	}
};

export const GET = handle;
export const POST = handle;
