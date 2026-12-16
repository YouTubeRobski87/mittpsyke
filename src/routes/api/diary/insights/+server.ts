import { env } from '$env/dynamic/public';
import { PROGRESS_THEME_OVERRIDES_KEY, renameTheme, setThemeHidden, setThemeRecognized } from '$lib/progress-theme-overrides';
import { json } from '@sveltejs/kit';
import { hasHealthConsentRecord, hasSensitiveConsentHeader } from '$lib/consent';
import { TOPICS } from '$lib/server/diary-insight-analysis';
import { buildSupportView } from '$lib/server/diary-support-suggestions';
import { buildProgressAnalysis, filterProgressRows } from '$lib/server/progress-analysis';
import { buildLighterDaysView } from '$lib/server/progress-lighter-days';
import { loadProgressRows, parseProgressPeriod, readThemeOverrides } from '$lib/server/progress-rows';
import { applyThemeOverridesToSupport, isThemeHidden } from '$lib/progress-theme-overrides';
import { createTokenClient } from '$lib/server/supabase-admin';
import type { RequestHandler } from '@sveltejs/kit';

function respond(body: object, status = 200) {
	return json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

const consentRequired = () => respond({ error: 'Samtycke krävs för att visa analysen.' }, 403);

function getAccessToken(authorizationHeader: string | null): string | null {
	if (!authorizationHeader) return null;
	const [scheme, token] = authorizationHeader.split(' ');
	if (scheme?.toLowerCase() !== 'bearer' || !token?.trim()) return null;
	return token.trim();
}

export const GET: RequestHandler = async ({ request, url }) => {
	try {
		if (!hasSensitiveConsentHeader(request)) {
			return consentRequired();
		}

		const token = getAccessToken(request.headers.get('authorization'));
		if (!token) return respond({ error: 'Unauthorized' }, 401);

		const supabase = createTokenClient(token);
		if (!supabase) {
			console.error('Missing Supabase configuration for diary insights.');
			return respond({ error: 'Server configuration error.' }, 500);
		}

		const {
			data: { user },
			error: authError
		} = await supabase.auth.getUser();
		if (authError || !user || user.is_anonymous) return respond({ error: 'Unauthorized' }, 401);
		const consent = user.user_metadata?.health_data_processing_consent;
		if (!hasHealthConsentRecord(consent)) return consentRequired();

		const period = parseProgressPeriod(url.searchParams.get('period'));
		// Läsningen är alltid scopad till den verifierade användaren och vald period.
		const now = new Date();
		const { rows, truncated, error } = await loadProgressRows(supabase, user.id, period, now);
		if (error) return respond({ error: 'Kunde inte läsa underlaget.' }, 500);

		// Användarens egna temakorrigeringar. De ändrar bara analysen, aldrig
		// inläggen, och ett dolt tema tas bort ur alla delar av återblicken.
		const themeOverrides = readThemeOverrides(user);
		const visibleTopics = TOPICS.filter((topic) => !isThemeHidden(themeOverrides, topic.label));

		// Allt faktaunderlag räknas lokalt på servern ur vald period. Ingen
		// språkmodell körs här; AI-sammanfattningen är ett eget, valbart anrop.
		const analysis = buildProgressAnalysis(rows, period, now, { truncated, themeOverrides });
		const comparisonRows = truncated ? [] : filterProgressRows(rows, period, now);
		const lighterDays = buildLighterDaysView(comparisonRows, period, themeOverrides, now);
		const support = applyThemeOverridesToSupport(
			buildSupportView(comparisonRows, { topics: visibleTopics }),
			themeOverrides
		);

		// Samma samtycke måste fortfarande gälla. Ett nytt godkännande får inte
		// återuppta en analys som påbörjades före återkallelsen.
		const { data: { user: current }, error: currentError } = await supabase.auth.getUser();
		const currentConsent = current?.user_metadata?.health_data_processing_consent;
		if (currentError) return respond({ error: 'Could not verify current consent.' }, 503);
		if (
			current?.id !== user.id ||
			current.is_anonymous ||
			!hasHealthConsentRecord(currentConsent) ||
			currentConsent.timestamp !== consent.timestamp
		) return consentRequired();

		// Lägg till användarens tolkning först efter analys och urval.
		if (lighterDays.helpfulPatterns) {
			lighterDays.helpfulPatterns.themes = lighterDays.helpfulPatterns.themes.map(theme =>
				themeOverrides[theme.id]?.lighterDaysRecognized ? { ...theme, recognized: true } : theme
			);
		}
		return respond({
			analysis,
			lighterDays,
			support
		});
	} catch {
		console.error('Insights request failed');
		return respond({ error: 'Internal server error' }, 500);
	}
};

// En kö per verifierat konto i den här serverprocessen. Inga token eller teman i nyckeln.
const pendingThemeWrites = new Map<string, Promise<void>>();

async function acquireThemeWrite(accountId: string) {
	const previous = pendingThemeWrites.get(accountId);
	let release!: () => void;
	const turn = new Promise<void>(resolve => { release = resolve; });
	pendingThemeWrites.set(accountId, turn);
	await previous;
	return () => {
		if (pendingThemeWrites.get(accountId) === turn) pendingThemeWrites.delete(accountId);
		release();
	};
}

/** Samma användartoken vid läsning och skrivning även om webbläsaren byter konto. */
export const PUT: RequestHandler = async ({ request }) => {
	const token = getAccessToken(request.headers.get('authorization'));
	if (!token) return respond({}, 401);
	if (!hasSensitiveConsentHeader(request)) return consentRequired();
	const change = await request.json().catch(() => null);
	if (!change || !TOPICS.some(topic => topic.label === change.id)) return respond({}, 400);
	const client = createTokenClient(token);
	const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_ANON_KEY: apikey } = env;
	if (!client || !url || !apikey) return respond({}, 503);
	let release: (() => void) | undefined;
	try {
		const { data: { user: owner }, error: authError } = await client.auth.getUser(token);
		if (authError || !owner || owner.is_anonymous || owner.id !== change.accountId) return respond({}, 401);
		if (!hasHealthConsentRecord(owner.user_metadata?.health_data_processing_consent)) return consentRequired();

		release = await acquireThemeWrite(owner.id);
		// Även den första läsningen kan ha överlappat en annan skrivning.
		// Läs därför om både korrigeringar och samtycke efter att vi fått vår tur.
		if (request.signal.aborted) return respond({}, 408);
		const { data: { user }, error } = await client.auth.getUser(token);
		if (error || !user || user.is_anonymous || user.id !== change.accountId) return respond({}, 401);
		if (!hasHealthConsentRecord(user.user_metadata?.health_data_processing_consent)) return consentRequired();

		if (user.user_metadata.health_data_processing_consent.timestamp !==
			owner.user_metadata.health_data_processing_consent.timestamp) return consentRequired();
		if (request.signal.aborted) return respond({}, 408);
		const current = readThemeOverrides(user);
		const { id, action } = change;
		const hidden = isThemeHidden(current, id);
		if (hidden && action !== 'restore' && action !== 'hide') return respond({}, 409);
		let next;
		if (action === 'recognize' || action === 'undo') {
			next = setThemeRecognized(current, id, action === 'recognize');
		} else if (action === 'hide' || action === 'restore') {
			next = setThemeHidden(current, id, action === 'hide');
		} else if (action === 'rename' && typeof change.label === 'string') {
			next = renameTheme(current, id, change.label);
		} else return respond({}, 400);

		// Supabase Auth begränsar /user till tokenägaren. Ingen administratörsnyckel.
		const result = await fetch(new URL('/auth/v1/user', url), {
			method: 'PUT',
			headers: { apikey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
			cache: 'no-store',
			signal: AbortSignal.timeout(10000),
			body: JSON.stringify({ data: { [PROGRESS_THEME_OVERRIDES_KEY]: next } })
		});
		if (!result.ok || (await result.json()).id !== user.id) return respond({}, 502);
		return respond({ saved: true });
	} catch {
		return respond({}, 503);
	} finally {
		release?.();
	}
};
