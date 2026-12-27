import { createHash } from 'node:crypto';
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

// En process får aldrig verifiera samma länk parallellt. Flera instanser
// kräver ett gemensamt atomärt skydd innan fragmentflödet aktiveras.
const inFlight = new Set<string>();

const RETRY_LATER = 'För många försök just nu. Vänta några minuter och försök igen.';

// Gamla query-länkar får aldrig återges i siddata eller användas för återställning.
export const load: PageServerLoad = ({ url }) => ({
	legacyQuery: url.searchParams.has('token_hash')
});

export const actions: Actions = {
	reset: async (event) => {
		const { request, locals, cookies } = event;
		const form = await request.formData().catch(() => null);
		if (!form) return fail(400, { phase: 'unusable' as const, message: null });
		const tokenHash = form.get('token_hash');
		const password = String(form.get('password') ?? '');
		const confirmation = String(form.get('password2') ?? '');

		// Hemligheten stannar i formulärets POST-kropp och returneras aldrig i svaret.
		const keepToken = isValidTokenHash(tokenHash) ? tokenHash : null;
		if (form.getAll('token_hash').length > 1) return fail(400, { phase: 'unusable' as const, message: null });

		// Lösenordet kontrolleras innan token förbrukas.
		const problem = checkNewPassword(password, confirmation);
		if (problem) return fail(400, { phase: 'form' as const, message: NEW_PASSWORD_MESSAGES[problem] });

		if (resetLimiter.consume(`ip:${resolveClientAddress(event)}`)) {
			return fail(429, { phase: 'form' as const, message: RETRY_LATER });
		}

		const key = keepToken ? createHash('sha256').update(keepToken).digest('hex') : null;
		if (key && inFlight.has(key)) return fail(409, { phase: 'unusable' as const, message: null });
		if (key) inFlight.add(key);
		try {
			// Ett tidigare försök i den här webbläsaren verifierade redan token. Det
			// gäller bara om den aktuella sessionen tillhör samma konto.
			let verified = false;
			const verifiedId = cookies.get(VERIFIED_COOKIE);
			if (tokenHash === null && verifiedId && UUID_PATTERN.test(verifiedId)) {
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
						return fail(429, { phase: 'form' as const, message: RETRY_LATER });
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
					return fail(400, { phase: 'form' as const, verified: true, message: 'Välj ett annat lösenord än ditt nuvarande.' });
				}
				if (error.code === 'weak_password') {
					return fail(400, { phase: 'form' as const, verified: true, message: 'Lösenordet är för svagt. Välj ett längre lösenord.' });
				}
				if (error.code === 'session_not_found' || error.code === 'no_authorization' || isAuthSessionMissingError(error)) {
					cookies.delete(VERIFIED_COOKIE, { path: VERIFIED_COOKIE_OPTIONS.path });
					return fail(400, { phase: 'unusable' as const, message: null });
				}
				return fail(400, {
					phase: 'form' as const,
					verified: true,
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
		} catch {
			// Fel från nätverk och leverantörer får aldrig återges i svar eller logg.
			cookies.delete(VERIFIED_COOKIE, { path: VERIFIED_COOKIE_OPTIONS.path });
			return fail(503, { phase: 'unusable' as const, message: null });
		} finally {
			if (key) inFlight.delete(key);
		}
	}
};
