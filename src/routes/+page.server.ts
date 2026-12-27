import { redirect } from '@sveltejs/kit';
import { normalizeBlogArticleSlug } from '$lib/blog-article-slug';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const legacyPost = url.searchParams.get('post');
	if (legacyPost) {
		const slug = normalizeBlogArticleSlug(legacyPost);
		if (slug) {
			throw redirect(308, `/blogg/${encodeURIComponent(slug)}`);
		}
		throw redirect(308, '/blogg');
	}

	// Inloggade får också se den publika startsidan (beslut 2026-12-27; ersätter
	// omdirigeringen till Min sida från 2026-12-25). Sessionen påverkas inte.

	return {
		title: 'Dagbok och reflektionsverktyg för ditt mående',
		description:
			'En kravlös digital dagbok för ditt mående. Skriv och se vad som återkommer över tid, utan streaks eller poäng. Inte vård eller akuthjälp.'
	};
};
