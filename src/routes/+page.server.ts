import { redirect } from '@sveltejs/kit';
import { normalizeBlogArticleSlug } from '$lib/blog-article-slug';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const legacyPost = url.searchParams.get('post');
	if (legacyPost) {
		const slug = normalizeBlogArticleSlug(legacyPost);
		if (slug) {
			throw redirect(308, `/blogg/${encodeURIComponent(slug)}`);
		}
		throw redirect(308, '/blogg');
	}

	// Inloggade skickas till Min sida (beslut 2026-12-25). Omdirigeringen är
	// tillfällig och beror på sessionen. hooks.server.ts sätter redan
	// cache-control: private, no-store och Vary: Cookie för "/", så utloggade
	// och gäster får alltid den publika startsidan. En utgången session ger
	// ingen användare här och därmed ingen omdirigering, så ingen loop uppstår.
	const {
		data: { user }
	} = await locals.supabase.auth.getUser();

	if (user && !user.is_anonymous) {
		throw redirect(302, '/dashboard');
	}

	return {
		title: 'Dagbok och reflektionsverktyg för ditt mående',
		description:
			'En kravlös digital dagbok för ditt mående. Skriv och se vad som återkommer över tid, utan streaks eller poäng. Inte vård eller akuthjälp.'
	};
};
