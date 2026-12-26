// Tolkning av återställningslänken på /aterstall-losenord.
//
// Supabase-klienten (createBrowserClient, PKCE) växlar själv ?code= mot en session
// när sidan laddas och tar sedan bort koden ur adressen. Sidan får därför aldrig
// växla koden en gång till: det andra försöket saknar code verifier och ger fel
// trots att användaren redan är inloggad (MP-01). Sidan läser i stället vad
// klienten kom fram till och visar rätt läge.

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

export function classifyRecoveryLink(input: {
	/** Felkod som Supabase skickade tillbaka i länken. */
	linkErrorCode: string | null;
	/** Felkod från klientens egen kodväxling vid start, om den misslyckades. */
	initErrorCode: string | null;
	/** Om ?code= finns kvar efter att klienten startat, dvs. inte har växlats. */
	codeStillInUrl: boolean;
	hasSession: boolean;
}): RecoveryLinkState {
	const failure = input.linkErrorCode ?? input.initErrorCode;
	if (failure) return EXPIRED_CODES.has(failure) ? 'expired' : 'unusable';
	// En kod som klienten inte växlade är redan använd eller öppnad i en annan
	// webbläsare (code verifier saknas). Formuläret visas då inte, även om en
	// tidigare session finns kvar.
	if (input.codeStillInUrl) return 'unusable';
	return input.hasSession ? 'form' : 'unusable';
}
