import type { LayoutServerLoad } from './$types';
import { SIGN_UP_COMPLETED_COOKIE } from '$lib/sign-up-event';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
	const signUpCompleted = cookies.get(SIGN_UP_COMPLETED_COOKIE) === '1';

	if (signUpCompleted) {
		cookies.delete(SIGN_UP_COMPLETED_COOKIE, { path: '/' });
	}

	const {
		data: { user },
		error
	} = await locals.supabase.auth.getUser();

	// Markera även personliga svar där sessionens cookie inte känns igen av hooken.
	if (user || signUpCompleted) locals.privateLayout = true;

	return {
		authenticatedUser: error ? null : user,
		signUpCompleted,
		profilePanel: null,
		unreadNotificationCount: 0
	};
};
