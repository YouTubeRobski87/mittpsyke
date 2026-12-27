<script lang="ts">
	import { BookMarked, BookOpen, ChevronRight, HeartHandshake, MessageCircle, Newspaper } from 'lucide-svelte';
	import DraftContinuityCard from '$lib/components/DraftContinuityCard.svelte';
	import SEO from '$lib/components/SEO.svelte';
	import { PAGE_NAMES, pageHref } from '$lib/navigation/page-names';

	// Min sida (produktspecifikation 2027, avsnitt 4–5). Fyra jämnstora ingångar
	// till befintliga funktioner och Artiklar som femte, radbred ingång (beslut
	// 2026-12-26). Samma fem som i menyn. Ingen Balder, inga landskapsbilder och
	// inga dubblerade val. Akut hjälp ligger i headern och inställningarna i
	// profilmenyn.
	const entries = [
		// Namn och länkar från den centrala route-mappningen.
		{ href: pageHref(PAGE_NAMES.dagbok), title: PAGE_NAMES.dagbok, text: 'Sätt ord på dina tankar.', icon: BookOpen },
		{ href: pageHref(PAGE_NAMES.chat), title: PAGE_NAMES.chat, text: 'Samtala med AI.', icon: MessageCircle },
		{ href: pageHref(PAGE_NAMES.aterblick), title: PAGE_NAMES.aterblick, text: 'Reflektion och insikter.', icon: BookMarked },
		{ href: pageHref(PAGE_NAMES.hittaStod), title: PAGE_NAMES.hittaStod, text: 'Guider och mänskligt stöd.', icon: HeartHandshake }
	] as const;

	// Artikelöversikten ligger på /blogg (/artiklar omdirigeras dit med 301).
	const articles = {
		href: pageHref(PAGE_NAMES.artiklar),
		title: PAGE_NAMES.artiklar,
		text: 'Läs och lär dig mer om psykisk hälsa.'
	} as const;
</script>

<svelte:head>
	<title>Min sida | MittPsyke</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<SEO canonical="https://mittpsyke.se/dashboard" />

<section class="min-sida" aria-labelledby="min-sida-title">
	<header class="min-sida__head">
		<h1 id="min-sida-title">En plats för dina tankar.</h1>
		<p>Skriv, reflektera och hitta stöd i din egen takt.</p>
	</header>

	<!-- Utkastkontinuiteten flyttade hit från Kvällstugan (renodling 2027 fas 2),
	     så ett lokalt utkast fortfarande hittas direkt efter inloggning. Kortet
	     visas bara när ett utkast finns. -->
	<DraftContinuityCard />

	<nav class="min-sida__entries" aria-label="Huvudingångar">
		<ul role="list">
			{#each entries as entry (entry.href)}
				{@const Icon = entry.icon}
				<li>
					<a class="min-sida__card" href={entry.href}>
						<Icon size={26} strokeWidth={1.5} aria-hidden="true" />
						<span class="min-sida__card-title">{entry.title}</span>
						<span class="min-sida__card-text">{entry.text}</span>
					</a>
				</li>
			{/each}
			<li class="min-sida__wide">
				<a class="min-sida__card min-sida__card--wide" href={articles.href}>
					<Newspaper size={26} strokeWidth={1.5} aria-hidden="true" />
					<span class="min-sida__card-body">
						<span class="min-sida__card-title">{articles.title}</span>
						<span class="min-sida__card-text">{articles.text}</span>
					</span>
					<ChevronRight class="min-sida__card-chevron" size={22} strokeWidth={1.5} aria-hidden="true" />
				</a>
			</li>
		</ul>
	</nav>

	<footer class="min-sida__foot">
		<a href="/integritet">Integritet och trygghet</a>
	</footer>
</section>

<style>
	/* Färger ur befintliga tokens: bakgrunden är sidans mörka marinblå och
	   korten en mjuk blå ton av --primary. Kontrasten är uppmätt mot dessa ytor. */
	.min-sida {
		--min-sida-card: color-mix(in srgb, var(--primary) 36%, hsl(var(--background)));
		--min-sida-card-hover: color-mix(in srgb, var(--primary) 46%, hsl(var(--background)));
		--min-sida-line: color-mix(in srgb, var(--primary) 45%, hsl(var(--background)));
		max-width: 52rem;
		margin: 0 auto;
		padding: 1.5rem 1rem 3rem;
		display: grid;
		gap: 1.5rem;
		color: hsl(var(--foreground));
	}

	.min-sida__head {
		display: grid;
		gap: 0.6rem;
		padding-bottom: 1.5rem;
		border-bottom: 1px solid var(--min-sida-line);
	}

	.min-sida__head h1 {
		margin: 0;
		font-size: clamp(1.55rem, 1.25rem + 1.1vw, 2rem);
		font-weight: 650;
		line-height: 1.25;
	}

	.min-sida__head p {
		margin: 0;
		color: hsl(var(--foreground) / 0.86);
		line-height: 1.6;
	}

	.min-sida__entries ul {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (min-width: 640px) {
		.min-sida__entries ul {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.min-sida__card {
		display: grid;
		align-content: start;
		gap: 0.4rem;
		height: 100%;
		min-height: 8.75rem;
		padding: 1.1rem 1.15rem 1.2rem;
		border-radius: var(--radius-card);
		background: var(--min-sida-card);
		color: inherit;
		text-decoration: none;
		transition: background-color 0.15s ease;
	}

	.min-sida__card :global(svg) {
		margin-bottom: 0.6rem;
		color: hsl(var(--foreground) / 0.92);
	}

	/* Artiklar: hela radens bredd, ikon till vänster och pil till höger. */
	.min-sida__wide {
		grid-column: 1 / -1;
	}

	.min-sida__card--wide {
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		column-gap: 1rem;
		min-height: 0;
	}

	.min-sida__card--wide :global(svg) {
		margin-bottom: 0;
	}

	.min-sida__card-body {
		display: grid;
		gap: 0.25rem;
	}

	.min-sida__card--wide :global(.min-sida__card-chevron) {
		color: hsl(var(--foreground) / 0.7);
	}

	.min-sida__card:hover {
		background: var(--min-sida-card-hover);
	}

	.min-sida__card:focus-visible {
		outline: 2px solid var(--primary-dark);
		outline-offset: 3px;
	}

	.min-sida__card-title {
		font-size: 1.25rem;
		font-weight: 650;
		line-height: 1.3;
	}

	.min-sida__card-text {
		font-size: 0.97rem;
		line-height: 1.5;
		color: hsl(var(--foreground) / 0.88);
	}

	.min-sida__foot {
		display: flex;
		padding-top: 1.25rem;
		border-top: 1px solid var(--min-sida-line);
	}

	.min-sida__foot a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-size: 0.92rem;
		color: hsl(var(--foreground) / 0.88);
	}

	@media (prefers-reduced-motion: reduce) {
		.min-sida__card {
			transition: none;
		}
	}
</style>
