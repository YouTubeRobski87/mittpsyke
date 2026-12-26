import { createServiceClient, isUuid } from '$lib/server/supabase-admin';
import { readAllPages } from '$lib/server/export-pagination';
import { createComprehensionUserRef } from '$lib/server/framsteg-comprehension-ref';
import { createUserRef as createFunnelUserRef } from '$lib/server/funnel-events';

// Strikt avgränsad serverläsning enbart för kontoexporten. AI-samtycken och
// forumrapporter saknar egen SELECT-policy. Egna reflektioner blir osynliga
// för den vanliga klienten när hälsosamtycket återkallas.
// - Bara de fasta frågorna nedan. Inga tabellnamn, kolumner eller filter
//   kommer utifrån.
// - userId ska komma från auth.getUser() i anroparen. Det kontrolleras som
//   UUID och används som enda filter.
// - Raderna kontrolleras igen efter läsningen. En rad med annan ägare kastar
//   fel i stället för att returneras.
// - Ägarkolumnen tas bort ur svaret.
// - Svaren på Återblicks tidigare frågekort ligger under en pseudonym. Den
//   härleds här ur det verifierade användar-id:t och lämnar aldrig modulen.
// - De pseudonymiserade användningshändelserna (product_funnel_events) läses
//   på samma sätt med funnel-pseudonymen. Bara händelse, tidpunkt och
//   aktivitetstyp lämnas ut, i klartext; aldrig pseudonymen, is_internal eller id.
// - Forumrapporter returneras utan modereringsfält (resolved_at) och utan id:n
//   för det rapporterade innehållet, som kan peka på andra personer.
// - Fel loggas aldrig här. Anroparen loggar bara delens namn och felkod.
// Modulen ligger under $lib/server och kan därför aldrig hamna i klientkoden.

export const AI_CONSENT_EXPORT_COLUMNS = ['scope', 'status', 'policy_version', 'granted_at', 'revoked_at', 'updated_at'] as const;
export const FORUM_REPORT_EXPORT_COLUMNS = ['id', 'reason', 'details', 'created_at'] as const;

export const COMPREHENSION_EXPORT_COLUMNS = ['clarity_answer', 'world_change_answer', 'created_at'] as const;

export const USAGE_EVENT_EXPORT_COLUMNS = ['event_name', 'occurred_at', 'properties'] as const;

// Begripliga beskrivningar av de fasta händelsenamnen (CHECK-villkoret i databasen).
const USAGE_EVENT_LABELS: Record<string, string> = {
	first_entry_saved: 'Första dagboksinlägget sparades',
	second_active_day: 'Andra dagen med aktivitet',
	first_meaningful_reflection: 'Första sparade aktiviteten (dagbok, chatt eller kvällsincheckning)',
	w1_return: 'Återkom ungefär en vecka senare',
	w4_return: 'Återkom ungefär fyra veckor senare'
};

const USAGE_ACTIVITY_LABELS: Record<string, string> = {
	diary: 'dagbok',
	authenticated_chat: 'inloggad chatt',
	evening_checkin: 'kvällsincheckning'
};

export const REFLECTION_EXPORT_COLUMNS = ['summary_id', 'generated_at', 'first_date', 'last_date', 'content', 'ai_summary', 'ai_question'] as const;

type Row = Record<string, unknown>;

export class ExportServiceReadError extends Error {
	constructor(
		message: string,
		public readonly code?: string
	) {
		super(message);
		this.name = 'ExportServiceReadError';
	}
}

function requireClient() {
	const client = createServiceClient();
	if (!client) throw new ExportServiceReadError('service client saknas', 'no_service_client');
	return client;
}

function assertUserId(userId: string) {
	if (typeof userId !== 'string' || !isUuid(userId)) {
		throw new ExportServiceReadError('ogiltigt användar-id', 'invalid_user_id');
	}
}

/** Kontrollerar ägaren på varje rad och tar bort ägarkolumnen. */
function ownRowsOnly(rows: Row[] | null, ownerColumn: string, userId: string): Row[] {
	return (rows ?? []).map((row) => {
		if (row[ownerColumn] !== userId) {
			throw new ExportServiceReadError('rad med fel ägare', 'owner_mismatch');
		}
		const { [ownerColumn]: _owner, ...rest } = row;
		return rest;
	});
}

export async function readOwnAiConsents(userId: string): Promise<Row[]> {
	assertUserId(userId);
	const { data, error } = await requireClient()
		.from('user_ai_consents')
		.select('user_id, scope, status, policy_version, granted_at, revoked_at, updated_at')
		.eq('user_id', userId)
		.order('scope', { ascending: true });
	if (error) throw new ExportServiceReadError('läsfel', error.code);
	return ownRowsOnly(data as unknown as Row[] | null, 'user_id', userId);
}

export async function readOwnSummaryReflections(userId: string): Promise<Row[]> {
	assertUserId(userId);
	const client = requireClient();
	const rows = await readAllPages<Row>(async (from, to) => {
		const page = await client
			.from('period_summary_reflections')
			.select('user_id, ' + REFLECTION_EXPORT_COLUMNS.join(', '), { count: 'exact' })
			.eq('user_id', userId)
			.order('generated_at', { ascending: true })
			.order('summary_id', { ascending: true })
			.range(from, to)
			.returns<Row[]>();
		if (page.error) throw new ExportServiceReadError('läsfel', page.error.code);
		if (!Array.isArray(page.data)) throw new ExportServiceReadError('saknade rader', 'missing_rows');
		return { data: ownRowsOnly(page.data, 'user_id', userId), count: page.count, error: null };
	});
	if (new Set(rows.map(row => row.summary_id)).size !== rows.length) {
		throw new ExportServiceReadError('överlappande sidor', 'duplicate_rows');
	}
	return rows;
}

/** Svaren på Återblicks tidigare frågekort. Högst en rad per användare. */
export async function readOwnComprehensionAnswers(userId: string): Promise<Row[]> {
	assertUserId(userId);
	const userRef = createComprehensionUserRef(userId);
	// Utan hemligheten går det inte att veta om svar finns. Delen ska då listas
	// som saknad, aldrig se ut som ett tomt resultat.
	if (!userRef) throw new ExportServiceReadError('pseudonym kan inte härledas', 'no_user_ref');
	const { data, error } = await requireClient()
		.from('framsteg_comprehension_responses')
		.select('user_ref, ' + COMPREHENSION_EXPORT_COLUMNS.join(', '))
		.eq('user_ref', userRef)
		.order('created_at', { ascending: true });
	if (error) throw new ExportServiceReadError('läsfel', error.code);
	return ownRowsOnly(data as unknown as Row[] | null, 'user_ref', userRef);
}

/**
 * Användarens pseudonymiserade användningshändelser, i begripligt format.
 * Pseudonymen härleds ur det verifierade användar-id:t och lämnas aldrig ut.
 */
export async function readOwnUsageEvents(userId: string): Promise<Row[]> {
	assertUserId(userId);
	const userRef = createFunnelUserRef(userId);
	// Som för frågekortssvaren: utan hemligheten är delen saknad, inte tom.
	if (!userRef) throw new ExportServiceReadError('pseudonym kan inte härledas', 'no_user_ref');
	const { data, error } = await requireClient()
		.from('product_funnel_events')
		.select('user_ref, ' + USAGE_EVENT_EXPORT_COLUMNS.join(', '))
		.eq('user_ref', userRef)
		.order('occurred_at', { ascending: true });
	if (error) throw new ExportServiceReadError('läsfel', error.code);
	return ownRowsOnly(data as unknown as Row[] | null, 'user_ref', userRef).map((row) => {
		const eventName = String(row.event_name ?? '');
		const properties = (row.properties ?? {}) as Record<string, unknown>;
		const activity = typeof properties.activity_type === 'string' ? USAGE_ACTIVITY_LABELS[properties.activity_type] : undefined;
		return {
			handelse: USAGE_EVENT_LABELS[eventName] ?? eventName,
			kod: eventName,
			tidpunkt: row.occurred_at,
			...(activity ? { aktivitet: activity } : {})
		};
	});
}

export async function readOwnForumReports(userId: string): Promise<Row[]> {
	assertUserId(userId);
	const client = requireClient();
	// Sidvis med kontroll av radantal, som övriga delar av exporten.
	let rows: Row[];
	try {
		rows = await readAllPages<Row>((from, to) =>
			client
				.from('forum_reports')
				.select('reporter_id, id, reason, details, created_at', { count: 'exact' })
				.eq('reporter_id', userId)
				.order('created_at', { ascending: true })
				.order('id', { ascending: true })
				.range(from, to)
				.returns<Row[]>()
		);
	} catch (error) {
		throw new ExportServiceReadError('läsfel', (error as { code?: string } | null)?.code);
	}
	return ownRowsOnly(rows, 'reporter_id', userId);
}
