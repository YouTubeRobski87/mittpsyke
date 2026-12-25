import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Renodling 2027 fas 2, steg 1: den enkla dashboarden är standardmål efter
// inloggning/registrering/e-postbekräftelse i stället för Kvällsstugan.
// Samma inloggningsgate som övriga dashboard-sidor; inga data läses här,
// så sidan varken exponerar eller kräver samtycke för hälsodata.
export const load: PageServerLoad = async ({ locals }) => {
	const { data: { user }, error } = await locals.supabase.auth.getUser();
	if (error || !user || user.is_anonymous) redirect(303, '/login?redirect=/dashboard');
	return {};
};
