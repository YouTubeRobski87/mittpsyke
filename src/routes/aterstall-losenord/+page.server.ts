import { fail } from '@sveltejs/kit';
import { isAuthSessionMissingError } from '@supabase/supabase-js';
import { RateLimiter } from '$lib/server/rate-limit';
import { resolveClientAddress } from '$lib/server/client-address';
import type { Actions, PageServerLoad } from './$types';
import {
	NEW_PASSWORD_MESSAGES,
	checkNewPassword,
	isRecentRecoveryLikeSession,
	isValidTokenHash,
	verifyErrorState
} from '$lib/password-recovery';

// Kortlivad markör för att token redan har verifierats i den här webbläsaren.
// Den innehåller kontots id och gäller bara om den session som finns nu tillhör
// samma konto (granskning av #295: annars kunde fel kontos lösenord bytas om
// någon annan loggade in i samma webbläsare). Den ger ingen egen behörighet.
const VERIFIED_COOKIE = 'mittpsyke_recovery_verified';
const VERIFIED_MAX_AGE_SECONDS = 10 * 60;
const VERIFIED_COOKIE_OPTIONS = {
	path: '/aterstall-losenord',
	httpOnly: true,
	secure: true,
	sameSite: 'strict' as const,
	maxAge: VERIFIED_MAX_AGE_SECONDS
};
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Egen gräns per klientadress. Supabase begränsar /verify per IP, och alla
// verifieringar kommer nu från serverns adress; utan egen gräns kunde ett skript
// med påhittade token spärra återställningen för alla.
const resetLimiter = new RateLimiter(5 * 60 * 1000, 10);

const RETRY_LATER = 'För många försök just nu. Vänta några minuter och försök igen.';

// token_hash-länken läses på servern så att formuläret renderas även utan
// JavaScript. Token verifieras först när formuläret skickas.
export const load: PageServerLoad = ({ url }) => {
	const tokenHash = url.searchParams.get('type') === 'recovery' ? url.searchParams.get('token_hash') : null;
	return { tokenHash: isValidTokenHash(tokenHash) ? tokenHash : null };
};

export const actions: Actions = {
	reset: async (event) => {
		const { request, locals, cookies } = event;
		const form = await request.formData();
		const tokenHash = form.get('token_hash');
		const password = String(form.get('password') ?? '');
		const confirmation = String(form.get('password2') ?? '');

		// Token följer med svaret när den inte har förbrukats, så att formuläret
		// fungerar igen även utan JavaScript (adressen saknar då token).
		const keepToken = isValidTokenHash(tokenHash) ? tokenHash : null;

		// Lösenordet kontrolleras innan token förbrukas.
		const problem = checkNewPassword(password, confirmation);
		if (problem) return fail(400, { phase: 'form' as const, message: NEW_PASSWORD_MESSAGES[problem], tokenHash: keepToken });

		if (resetLimiter.consume(`ip:${resolveClientAddress(event)}`)) {
			return fail(429, { phase: 'form' as const, message: RETRY_LATER, tokenHash: keepToken });
		}

		// Ett tidigare försök i den här webbläsaren verifierade redan token. Det
		// gäller bara om den aktuella sessionen tillhör samma konto.
		let verified = false;
		const verifiedId = cookies.get(VERIFIED_COOKIE);
		if (verifiedId && UUID_PATTERN.test(verifiedId)) {
			// getUser() kontrollerar sessionen mot Supabase. Dessutom måste sessionen
			// ha skapats av en återställning eller engångskod nyligen, så att en vanlig
			// inloggning aldrig räknas som behörighet att återställa.
			const { data } = await locals.supabase.auth.getUser();
			if (data.user?.id === verifiedId) {
				const { data: sessionData } = await locals.supabase.auth.getSession();
				verified = isRecentRecoveryLikeSession(sessionData.session?.access_token, VERIFIED_MAX_AGE_SECONDS);
			}
		}
		if (verifiedId && !verified) cookies.delete(VERIFIED_COOKIE, { path: VERIFIED_COOKIE_OPTIONS.path });

		if (!verified) {
			if (!keepToken) return fail(400, { phase: 'unusable' as const, message: null });
			const { data, error } = await locals.supabase.auth.verifyOtp({ token_hash: keepToken, type: 'recovery' });
			if (error) {
				if (error.status === 429 || error.code === 'over_request_rate_limit') {
					return fail(429, { phase: 'form' as const, message: RETRY_LATER, tokenHash: keepToken });
				}
				return fail(400, { phase: verifyErrorState(error.code), message: null });
			}
			const userId = data.user?.id;
			if (!userId) return fail(400, { phase: 'unusable' as const, message: null });
			cookies.set(VERIFIED_COOKIE, userId, VERIFIED_COOKIE_OPTIONS);
		}

		const { error } = await locals.supabase.auth.updateUser({ password });
		if (error) {
			if (error.code === 'same_password') {
				return fail(400, { phase: 'form' as const, message: 'Välj ett annat lösenord än ditt nuvarande.' });
			}
			if (error.code === 'weak_password') {
				return fail(400, { phase: 'form' as const, message: 'Lösenordet är för svagt. Välj ett längre lösenord.' });
			}
			if (error.code === 'session_not_found' || error.code === 'no_authorization' || isAuthSessionMissingError(error)) {
				cookies.delete(VERIFIED_COOKIE, { path: VERIFIED_COOKIE_OPTIONS.path });
				return fail(400, { phase: 'unusable' as const, message: null });
			}
			return fail(400, {
				phase: 'form' as const,
				message: 'Kunde inte spara lösenordet. Försök igen eller begär ett nytt mail.'
			});
		}

		cookies.delete(VERIFIED_COOKIE, { path: VERIFIED_COOKIE_OPTIONS.path });
		// Supabase Auth avslutar redan kontots andra sessioner när lösenordet byts
		// (UpdatePassword → LogoutAllExceptMe). Här avslutas också den session som
		// verifieringen skapade, så att användaren loggar in på nytt.
		let signedOut = false;
		try {
			const { error: signOutError } = await locals.supabase.auth.signOut({ scope: 'global' });
			signedOut = !signOutError;
		} catch {
			signedOut = false;
		}
		if (!signedOut) {
			// Lösenordet är sparat. Ta ändå bort sessionskakorna i den här webbläsaren.
			for (const { name } of cookies.getAll()) {
				if (/^sb-.+-auth-token/.test(name)) cookies.delete(name, { path: '/' });
			}
			console.error('[aterstall-losenord] utloggning efter lösenordsbyte misslyckades');
		}
		return { phase: 'success' as const, message: null, signedOutEverywhere: signedOut };
	}
};
