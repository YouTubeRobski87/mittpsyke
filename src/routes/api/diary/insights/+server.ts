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
