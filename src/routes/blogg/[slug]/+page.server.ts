import { error, redirect } from '@sveltejs/kit';
import { canonicalUrl } from '$lib/seo';
import { legacyBlogRedirects } from '$lib/server/legacy-redirects';
import { sanitizeCmsHtml } from '$lib/server/cms-html';
import { getArticleDateLabel, getPublishedArticles, renderArticleMarkdown } from '$lib/server/article-content';
import { normalizeBlogArticleSlug } from '$lib/blog-article-slug';
import { getSoroRelatedReading } from '$lib/server/soro-related-reading';
import type { PageServerLoad } from './$types';

export const load = (({ params }) => {
	const requestedSlug = normalizeBlogArticleSlug(params.slug);
	const legacyTarget = legacyBlogRedirects[`/blogg/${requestedSlug}`];
	if (legacyTarget) throw redirect(301, legacyTarget);

	const localArticle = getPublishedArticles().find((article) => article.preserveBlogUrl && article.slug === requestedSlug);
	if (localArticle) {
		const { image, url, body } = localArticle;
		// Behåll titel och ingress som tidigare användes på den publicerade chattartikeln.
		const isChatArticle = localArticle.slug === 'chatta-anonymt-utan-konto';
		const title = isChatArticle ? 'Chatta anonymt utan konto – vad du bör tänka på' : localArticle.title;
		const description = isChatArticle
			? 'Vad innebär det att chatta anonymt utan konto? Här får du veta vad du bör tänka på, när det kan passa och hur du kommer igång i din egen takt.'
			: localArticle.description;
		return {
			// Sökresultatets titel och beskrivning kan skilja sig från sidans rubrik och ingress.
			title: localArticle.seoTitle ?? title,
			description: localArticle.seoDescription ?? description,
			canonical: canonicalUrl(url),
			ogType: 'article',
			ogImage: image ? canonicalUrl(image) : 'https://mittpsyke.se/og-image.png',
			article: {
				slug: localArticle.slug,
				title,
				excerpt: description,
				date: getArticleDateLabel(localArticle),
				isoDate: localArticle.date?.toISOString(),
				image,
				content: sanitizeCmsHtml(renderArticleMarkdown(body, title))
			},
			relatedReading: getSoroRelatedReading(localArticle.slug)
		};
	}

	throw error(404, 'Artikeln kunde inte hittas.');
}) satisfies PageServerLoad;
