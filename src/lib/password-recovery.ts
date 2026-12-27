// Tolkning av återställningslänken på /aterstall-losenord.
//
// Supabase-klienten (createBrowserClient, PKCE) växlar själv ?code= mot en session
// när sidan laddas och tar sedan bort koden ur adressen. Sidan får därför aldrig
// växla koden en gång till: det andra försöket saknar code verifier och ger fel
// trots att användaren redan är inloggad (MP-01). Sidan läser i stället vad
// klienten kom fram till och visar rätt läge.
//
// Formuläret för nytt lösenord visas bara för en återställningssession, alltså
// en session som Supabase Auth utfärdade för just återställningen (amr-metoden
// "recovery"). En vanlig inloggning räcker inte: annars kunde en länk som inte
// gick att använda byta lösenord på det konto som redan råkade vara inloggat,
// till exempel på en delad dator.

export type RecoveryLinkState = 'form' | 'expired' | 'unusable';

// Felkoder från Supabase Auth som betyder att länken har gått ut.
// otp_expired: e-postlänken är för gammal eller redan använd (skickas i adressen).
// flow_state_expired: kodväxlingen gjordes mer än flödets livslängd efter begäran.
const EXPIRED_CODES = new Set(['otp_expired', 'flow_state_expired']);

/** Läser error_code (eller error) ur både sökparametrar och fragment. */
export function readLinkErrorCode(href: string): string | null {
	const url = new URL(href);
	const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
	for (const params of [url.searchParams, fragment]) {
		const code = params.get('error_code') ?? params.get('error');
		if (code) return code;
	}
	return null;
}

export function hasRecoveryCode(href: string): boolean {
	return new URL(href).searchParams.has('code');
}

/** Felkod för ett startfel. Ett fel utan kod räknas ändå som fel. */
export function initErrorCode(error: { code?: string | null } | null | undefined): string | null {
	if (!error) return null;
	return error.code || 'unknown';
}

/**
 * Om åtkomsttoken utfärdades för en lösenordsåterställning (amr innehåller
 * metoden "recovery"). Läser bara token för att välja vy; behörigheten prövas
 * fortfarande av Supabase när lösenordet sparas.
 */
export function isRecoverySession(accessToken: string | null | undefined): boolean {
	if (!accessToken) return false;
	const payload = accessToken.split('.')[1];
	if (!payload) return false;
	try {
		const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
		const claims: unknown = JSON.parse(json);
		if (!claims || typeof claims !== 'object' || !('amr' in claims)) return false;
		const amr = (claims as { amr: unknown }).amr;
		if (!Array.isArray(amr)) return false;
		return amr.some((entry: unknown) =>
			entry === 'recovery' ||
			(typeof entry === 'object' && entry !== null && 'method' in entry &&
				(entry as { method: unknown }).method === 'recovery')
		);
	} catch {
		return false;
	}
}

export function classifyRecoveryLink(input: {
	/** Felkod som Supabase skickade tillbaka i länken. */
	linkErrorCode: string | null;
	/** Felkod från klientens egen kodväxling vid start, om den misslyckades. */
	initErrorCode: string | null;
	/** Om ?code= finns kvar efter att klienten startat, dvs. inte har växlats. */
	codeStillInUrl: boolean;
	/** Om sessionen är en återställningssession (se isRecoverySession). */
	hasRecoverySession: boolean;
}): RecoveryLinkState {
	const failure = input.linkErrorCode ?? input.initErrorCode;
	if (failure) return EXPIRED_CODES.has(failure) ? 'expired' : 'unusable';
	// En kod som klienten inte växlade är redan använd eller öppnad i en annan
	// webbläsare (code verifier saknas). Formuläret visas då inte, även om en
	// tidigare session finns kvar.
	if (input.codeStillInUrl) return 'unusable';
	return input.hasRecoverySession ? 'form' : 'unusable';
}

// ---------------------------------------------------------------------------
// token_hash-länkar (förberett, kräver ändrad e-postmall i Supabase)
//
// Med mallen {{ .SiteURL }}/aterstall-losenord#token_hash={{ .TokenHash }}&type=recovery
// verifieras länken på servern först när användaren skickar formuläret. Det
// undviker PKCE-flödets femminutersgräns och kravet på samma webbläsare, och
// länkförhandsvisare i e-postprogram förbrukar inte token genom att bara öppna
// länken. Länkens giltighet styrs då av inställningen för e-postkoder (OTP).
// ---------------------------------------------------------------------------

/** Supabase token_hash är hex (SHA-224 eller -256). Begränsa längd och tecken. */
const TOKEN_HASH_PATTERN = /^(pkce_)?[a-f0-9]{40,128}$/i;

export function isValidTokenHash(value: unknown): value is string {
	return typeof value === 'string' && TOKEN_HASH_PATTERN.test(value);
}

/** token_hash ur en återställningslänk, eller null om länken inte är en sådan. */
export function readRecoveryTokenHash(href: string): string | null {
	const url = new URL(href);
	if (url.search) return null;
	const fragment = new URLSearchParams(url.hash.slice(1));
	if (fragment.size !== 2 || fragment.get('type') !== 'recovery') return null;
	const tokenHash = fragment.get('token_hash');
	return isValidTokenHash(tokenHash) ? tokenHash : null;
}

// Gränser för nya lösenord. Övre gränsen är bcrypts 72 byte i Supabase Auth.
export const NEW_PASSWORD_MIN_LENGTH = 8;
export const NEW_PASSWORD_MAX_BYTES = 72;

export type NewPasswordProblem = 'too_short' | 'too_long' | 'mismatch' | null;

export function checkNewPassword(password: string, confirmation: string): NewPasswordProblem {
	if (password.length < NEW_PASSWORD_MIN_LENGTH) return 'too_short';
	if (new TextEncoder().encode(password).length > NEW_PASSWORD_MAX_BYTES) return 'too_long';
	if (password !== confirmation) return 'mismatch';
	return null;
}

export const NEW_PASSWORD_MESSAGES: Record<Exclude<NewPasswordProblem, null>, string> = {
	too_short: `Lösenordet måste vara minst ${NEW_PASSWORD_MIN_LENGTH} tecken.`,
	too_long: 'Lösenordet är för långt.',
	mismatch: 'Lösenorden matchar inte.'
};

/** Läge efter ett misslyckat verifieringsförsök av token_hash. */
export function verifyErrorState(code: string | null | undefined): RecoveryLinkState {
	return code && EXPIRED_CODES.has(code) ? 'expired' : 'unusable';
}

/**
 * Sant om sessionen skapades med en återställning eller engångskod (metoden
 * `recovery` eller `otp` i token) inom `maxAgeSeconds`. Används för att en vanlig
 * inloggningssession aldrig ska räknas som behörighet att återställa lösenordet.
 */
export function isRecentRecoveryLikeSession(
	accessToken: string | null | undefined,
	maxAgeSeconds: number,
	nowSeconds = Math.floor(Date.now() / 1000)
): boolean {
	const payload = accessToken?.split('.')[1];
	if (!payload) return false;
	try {
		const claims: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
		const amr = claims && typeof claims === 'object' && 'amr' in claims ? (claims as { amr: unknown }).amr : null;
		if (!Array.isArray(amr)) return false;
		return amr.some((entry: unknown) => {
			if (!entry || typeof entry !== 'object') return false;
			const { method, timestamp } = entry as { method?: unknown; timestamp?: unknown };
			return (method === 'otp' || method === 'recovery') &&
				typeof timestamp === 'number' && nowSeconds - timestamp <= maxAgeSeconds && timestamp <= nowSeconds + 60;
		});
	} catch {
		return false;
	}
}
