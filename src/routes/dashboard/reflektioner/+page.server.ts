import { redirect } from '@sveltejs/kit';
import { hasHealthConsentInMetadata } from '$lib/consent';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const { data: { user }, error } = await locals.supabase.auth.getUser();
	if (error || !user || user.is_anonymous) redirect(303, '/login?redirect=/dashboard/reflektioner');
	return { accountId: user.id, canRead: hasHealthConsentInMetadata(user.user_metadata) };
};
