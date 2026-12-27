import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	NEW_PASSWORD_MESSAGES,
	checkNewPassword,
	isValidTokenHash,
	verifyErrorState
} from '$lib/password-recovery';

// Kortlivad markör för att token redan har verifierats i den här webbläsaren.
// Den ger ingen egen behörighet: den låter bara den session som verifieringen
// just skapade spara lösenordet om första försöket stoppades av Supabase (till
// exempel för ett för svagt lösenord). Samma session kan redan byta lösenord
// under Inställningar.
const VERIFIED_COOKIE = 'mittpsyke_recovery_verified';
const VERIFIED_MAX_AGE_SECONDS = 10 * 60;

// token_hash-länken läses på servern så att formuläret renderas även utan
// JavaScript. Token verifieras först när formuläret skickas.
export const load: PageServerLoad = ({ url }) => {
	const tokenHash = url.searchParams.get('type') === 'recovery' ? url.searchParams.get('token_hash') : null;
	return { tokenHash: isValidTokenHash(tokenHash) ? tokenHash : null };
};

export const actions: Actions = {
	reset: async ({ request, locals, cookies }) => {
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

		const alreadyVerified = cookies.get(VERIFIED_COOKIE) === '1';
		if (!alreadyVerified) {
			if (!isValidTokenHash(tokenHash)) return fail(400, { phase: 'unusable' as const, message: null });
			const { error } = await locals.supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
			if (error) return fail(400, { phase: verifyErrorState(error.code), message: null });
			cookies.set(VERIFIED_COOKIE, '1', {
				path: '/aterstall-losenord',
				httpOnly: true,
				secure: true,
				sameSite: 'strict',
				maxAge: VERIFIED_MAX_AGE_SECONDS
			});
		}

		const { error } = await locals.supabase.auth.updateUser({ password });
		if (error) {
			if (error.code === 'same_password') {
				return fail(400, { phase: 'form' as const, message: 'Välj ett lösenord som du inte har använt nyss.' });
			}
			if (error.code === 'weak_password') {
				return fail(400, { phase: 'form' as const, message: 'Lösenordet är för svagt. Välj ett längre lösenord.' });
			}
			if (error.code === 'session_not_found' || error.code === 'no_authorization') {
				cookies.delete(VERIFIED_COOKIE, { path: '/aterstall-losenord' });
				return fail(400, { phase: 'unusable' as const, message: null });
			}
			// Till exempel current_password_required om Supabase kräver nuvarande
			// lösenord även utanför återställningssessioner (se dokumentationen).
			return fail(400, {
				phase: 'form' as const,
				message: 'Kunde inte spara lösenordet. Försök igen eller begär ett nytt mail.'
			});
		}

		cookies.delete(VERIFIED_COOKIE, { path: '/aterstall-losenord' });
		// Supabase Auth avslutar inte andra sessioner när lösenordet byts. Alla
		// sessioner för kontot avslutas därför här, även den som verifieringen just
		// skapade, så att användaren loggar in på nytt med det nya lösenordet.
		await locals.supabase.auth.signOut({ scope: 'global' });
		return { phase: 'success' as const, message: null };
	}
};
