import { getPublishedArticles } from '$lib/server/article-content';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ setHeaders }) => {
	const articles = getPublishedArticles().map(({ url, title, description }) => ({ url, title, excerpt: description }));

	setHeaders({
		'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
	});

	// Interna sökresultat ska inte indexeras av sökmotorer.
	return { articles, noindex: true };
};
