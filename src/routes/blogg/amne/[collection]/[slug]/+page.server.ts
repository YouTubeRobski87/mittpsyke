import { error } from '@sveltejs/kit';
import {
	buildArticleJsonLd,
	getArticleDateLabel,
	getArticleTopics,
	getPublishedArticle,
	renderArticleMarkdown
} from '$lib/server/article-content';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const topic = getArticleTopics().find((item) => item.slug === params.collection);
	if (!topic) throw error(404, 'Ämnet kunde inte hittas.');

	const article = getPublishedArticle(params.collection, params.slug);
	if (!article || article.preserveBlogUrl) throw error(404, 'Artikeln kunde inte hittas.');

	return {
		title: article.seoTitle ?? article.title,
		description: article.seoDescription ?? article.description,
		ogType: 'article',
		ogImage: article.image
			? new URL(article.image, 'https://mittpsyke.se').toString()
			: undefined,
		article: {
			...article,
			dateLabel: getArticleDateLabel(article),
			updatedLabel: article.updated ? getArticleDateLabel({ date: article.updated }) : null,
			content: renderArticleMarkdown(article.body, article.title)
		},
		topic,
		jsonLd: buildArticleJsonLd(article, topic)
	};
};
