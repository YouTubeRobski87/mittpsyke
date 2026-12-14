<script lang="ts">
	import ArticleImage from '$lib/components/ArticleImage.svelte';
	import ArticleEarlyStep from '$lib/components/ArticleEarlyStep.svelte';
	import EditorialByline from '$lib/components/EditorialByline.svelte';
	import GuideActionCta from '$lib/components/GuideActionCta.svelte';
	import SEO from '$lib/components/SEO.svelte';
	import { untrack } from 'svelte';
	import { trackArticleView } from '$lib/analytics';
	import { buildAuthorJsonLd, EDITORIAL_TEAM_NAME } from '$lib/editorial';
	import { getArticleTopic } from '$lib/article-topic';
	import { getArticleNextStep, splitArticleContent } from '$lib/article-next-step';

	const SORO_ARTICLE_AUTHOR = EDITORIAL_TEAM_NAME;

	let { data } = $props();

	const article = $derived(data.article);
	const relatedReading = $derived(data.relatedReading ?? []);
	// Akutsidan ska bara peka mot hjälp nu, så den får varken delad text
	// eller ämnesanpassat nästa steg.
	const isCrisisPage = $derived(article.slug === 'vid-akut-kris-ring-nu');
	const nextStep = $derived(getArticleNextStep(getArticleTopic(article.slug)));
	const contentParts = $derived(
		isCrisisPage ? { before: article.content, after: '' } : splitArticleContent(article.content)
	);
	const canonical = $derived(data.canonical);
	const schema = $derived({
		'@context': 'https://schema.org',
		'@type': 'BlogPosting',
		headline: article.title,
		description: article.excerpt,
		image: data.ogImage,
		datePublished: article.isoDate,
		dateModified: article.isoDate,
		inLanguage: 'sv-SE',
		// Soros metadata innehåller ingen skribent, så artiklarna står på
		// redaktionen - samma avsändare som sidans byline visar. Ett personnamn
		// här skulle påstå mer än vi vet om texten.
		author: buildAuthorJsonLd(SORO_ARTICLE_AUTHOR),
		publisher: {
			'@type': 'Organization',
			name: 'MittPsyke',
			logo: 'https://mittpsyke.se/logo.png'
		},
		mainEntityOfPage: canonical
	});
	const jsonLd = $derived(
		JSON.stringify(schema)
			.replace(/</g, '\\u003c')
			.replace(/\u2028/g, '\\u2028')
			.replace(/\u2029/g, '\\u2029')
	);

	// En article_view per visad artikel. Läs vidare-länkarna pekar på samma
	// route, så komponenten återanvänds vid klientnavigering och ett anrop vid
	// montering räknade bara den första artikeln. Effekten körs därför om när
	// artikeln byts. Samtycket kontrolleras i trackEvent; anropet körs i
	// untrack så att bara slug är ett beroende.
	$effect(() => {
		const params = { article_slug: article.slug, category: 'blogg' };
		untrack(() => trackArticleView(params));
	});
</script>

<SEO {canonical} />

<svelte:head>
	<!-- Titel, og:title/description/type/image och twitter-taggar sätts centralt i +layout.svelte
	     via page.data (ogType='article', ogImage). Här lämnas bara artikelns JSON-LD. -->
	{@html `<script type="application/ld+json">${jsonLd}<\/script>`}
</svelte:head>

<article class="soro-article">
	<a class="back-link" href="/blogg">Tillbaka till artiklarna</a>

	<header class="article-header">
		<p class="eyebrow">MittPsyke artiklar</p>
		<h1>{article.title}</h1>
		<p class="lead">{article.excerpt}</p>
		<p class="meta">Publicerad {article.date}</p>
		<!-- Soro-artiklarna har ingen verifierad mänsklig granskning, så de får
		     bara den neutrala statusen - aldrig "redaktionellt granskad". -->
		<EditorialByline author={SORO_ARTICLE_AUTHOR} status="unverified" />
	</header>

	{#if article.image}
		<ArticleImage class="featured-image" src={article.image} alt={article.title} sizes="(min-width: 820px) 775px, calc(100vw - clamp(2.1rem, 8vw, 2.8rem))" />
	{/if}

	<div class="article-content">
		{@html contentParts.before}
		{#if contentParts.after}
			<ArticleEarlyStep step={nextStep.early} />
			{@html contentParts.after}
		{/if}
		{#if article.slug === 'chatta-anonymt-utan-konto'}
			<p>Vill du hellre börja direkt? Du kan <a href="/chatta-anonymt">öppna den anonyma chatten</a> i lugn takt hos MittPsyke.</p>
		{/if}
	</div>

	<!-- Soro-artiklarna saknar egna relaterade länkar. Tre ämnesnära guider
	     eller övningar ger den som läst klart något att fortsätta med. -->
	{#if relatedReading.length > 0}
		<section class="related-reading" aria-labelledby="related-reading-heading">
			<h2 id="related-reading-heading">Läs vidare</h2>
			<ul>
				{#each relatedReading as link (link.url)}
					<li><a href={link.url}>{link.title}</a></li>
				{/each}
			</ul>
		</section>
	{/if}

	<!-- Artikeln slutade tidigare utan väg vidare och utan akutrad. Samma
	     kompakta nästa steg som övriga guider: chatt, dagbok, övning, stödlinjer. -->
	{#if isCrisisPage}
		<GuideActionCta chatHref="/chat" layout="compact" />
	{:else}
		<GuideActionCta
			pillarSlug={nextStep.pillarSlug}
			chatHref="/chat"
			exerciseHref={nextStep.exerciseHref}
			exerciseLabel={nextStep.exerciseLabel}
			layout="compact"
		/>
	{/if}
</article>

<style>
	.soro-article {
		max-width: 820px;
		margin: 0 auto;
		padding: clamp(2.2rem, 6vw, 3rem) clamp(1.05rem, 4vw, 1.4rem) clamp(3.2rem, 8vw, 4rem);
	}

	.back-link {
		display: inline-flex;
		margin-bottom: 1.2rem;
		font-family: var(--font-heading);
		font-size: 0.95rem;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
		opacity: 0.78;
	}

	.article-header {
		max-width: 720px;
	}

	.eyebrow,
	.article-header h1,
	.lead,
	.meta {
		margin: 0;
	}

	.eyebrow {
		font-family: var(--font-heading);
		font-size: 0.82rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: #60a5fa;
	}

	.article-header h1 {
		margin-top: 0.55rem;
		font-family: var(--font-heading);
		font-size: clamp(1.95rem, 1.55rem + 2.2vw, 2.6rem);
		line-height: 1.08;
	}

	.lead {
		margin-top: 0.9rem;
		font-size: clamp(1.03rem, 0.99rem + 0.5vw, 1.16rem);
		line-height: 1.72;
		opacity: 0.88;
	}

	.meta {
		margin-top: 0.7rem;
		font-size: 0.9rem;
		opacity: 0.64;
	}

	.soro-article :global(.featured-image) {
		width: 100%;
		max-height: 420px;
		margin-top: 1.35rem;
		border-radius: var(--radius-card);
		object-fit: cover;
	}

	.article-content {
		max-width: 720px;
		margin-top: 1.65rem;
		display: grid;
		gap: 1.15rem;
	}

	.article-content :global(h2) {
		margin: 1.1rem 0 0;
		font-family: var(--font-heading);
		font-size: clamp(1.38rem, 1.2rem + 0.7vw, 1.62rem);
		line-height: 1.2;
		color: #2563eb;
	}

	.article-content :global(p),
	.article-content :global(li) {
		margin: 0;
		font-family: var(--font-body);
		font-size: clamp(1rem, 0.96rem + 0.35vw, 1.08rem);
		line-height: 1.75;
	}

	.article-content :global(ul),
	.article-content :global(ol) {
		margin: 0;
		padding-left: 1.2rem;
		display: grid;
		gap: 0.45rem;
	}

	.article-content :global(a) {
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	:global(.dark) .article-content :global(h2) {
		color: #93c5fd;
	}

	/* Mobil: mindre luft ovanför rubriken så att ingressen syns på första
	   skärmen, även med cookierutan framme. */
	@media (max-width: 640px) {
		.soro-article {
			padding-top: 1.25rem;
		}

		.back-link {
			margin-bottom: 0.8rem;
		}
	}

	.related-reading {
		max-width: 720px;
		margin-top: 2rem;
		padding-top: 1.5rem;
		border-top: 1px solid hsl(var(--border));
	}

	.related-reading h2 {
		margin: 0;
		font-family: var(--font-heading);
		font-size: clamp(1.38rem, 1.2rem + 0.7vw, 1.62rem);
		line-height: 1.2;
		color: #2563eb;
	}

	.related-reading ul {
		margin: 0.75rem 0 0;
		padding-left: 1.2rem;
		display: grid;
		gap: 0.6rem;
	}

	.related-reading li {
		font-size: clamp(1rem, 0.96rem + 0.35vw, 1.08rem);
		line-height: 1.6;
	}

	.related-reading a {
		color: #2563eb;
		font-weight: 600;
		text-decoration: underline;
		text-decoration-thickness: 1.5px;
		text-underline-offset: 2px;
	}

	:global(.dark) .related-reading h2,
	:global(.dark) .related-reading a {
		color: #93c5fd;
	}
</style>
