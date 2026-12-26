<script lang="ts">
	import SocialText from '$lib/components/SocialText.svelte';
	import { page } from '$app/state';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import SEO from '$lib/components/SEO.svelte';
	import GuideActionCta from '$lib/components/GuideActionCta.svelte';
	import { supabase } from '$lib/supabase';
	import { onMount } from 'svelte';

	let loggedIn = $state(false);

	onMount(() => {
		let active = true;

		void supabase.auth.getSession().then(({ data: { session } }) => {
			if (!active) return;
			loggedIn = !!session;
		});

		const {
			data: { subscription }
		} = supabase.auth.onAuthStateChange((_event, session) => {
			loggedIn = !!session;
		});

		return () => {
			active = false;
			subscription.unsubscribe();
		};
	});

	// Påhittat exempel (beslut 2026-12-26): samma slags vy som Återblicks
	// "Senaste tiden", alltså humörvärden 1–10 som användaren själv sätter i
	// dagboken. Ingen räknare, streak eller annan prestation.
	const exampleMood = [5, 6, 5, 4, 6, 7, 6, 5, 6, 7, 7, 6];
	const chartWidth = 320;
	const chartHeight = 120;
	const pad = 12;
	const points = exampleMood
		.map((value, index) => {
			const x = pad + (index * (chartWidth - pad * 2)) / (exampleMood.length - 1);
			const y = chartHeight - pad - ((value - 1) / 9) * (chartHeight - pad * 2);
			return `${x.toFixed(1)},${y.toFixed(1)}`;
		})
		.join(' ');
</script>

<SEO canonical="https://mittpsyke.se/humorsparning" />

<SocialText
	title="Humörspårning – följ och mät dina känslor över tid | MittPsyke"
	description="En enkel mätning av känslor, utan press. Följ ditt humör över tid, se mönster i ditt mående och få lugna insikter."
	twitterDescription={page.data.description}
/>

<svelte:head>
	<title>Humörspårning – följ och mät dina känslor över tid | MittPsyke</title>
	<meta
		name="description"
		content="En enkel mätning av känslor, utan press. Följ ditt humör över tid, se mönster i ditt mående och få lugna insikter."
	/>
	<meta property="og:type" content="website" />
	<meta name="twitter:card" content="summary" />

</svelte:head>

<div class="page">
	<div class="page-container">
		<Breadcrumbs items={[{ label: 'Funktioner', href: '/#innehall' }, { label: 'Humörspårning' }]} />

		<header class="hero">
			<h1>Spåra ditt humör över tid</h1>
			<p>
				När du följer ditt humör regelbundet blir det lättare att se vad som hjälper och vad som dränerar.
				Humörspårning gör små skiften synliga innan de känns överväldigande.
			</p>
			<p>
				Ett lugnt diagram ger överblick över veckor och månader i stället för enstaka dagar. Det kan göra
				det lättare att se mönster kopplade till sömn, stress, socialt stöd och återhämtning.
			</p>
			<p>
				I MittPsyke sätter du ett humörvärde när du skriver i dagboken, och i Återblick kan du se vad som
				återkommer i lugn takt. Tjänsten ersätter inte vård, men kan vara ett tydligt första steg.
			</p>
		</header>

		<section class="preview-card" aria-labelledby="preview-title">
			<h2 id="preview-title">Så kan det se ut i Återblick</h2>
			<svg
				class="mood-chart"
				viewBox="0 0 {chartWidth} {chartHeight}"
				role="img"
				aria-label="Påhittat exempel: humörvärden mellan 4 och 7 av 10 under några veckor, utan tydlig trend."
			>
				<line class="mood-chart__axis" x1={pad} y1={chartHeight - pad} x2={chartWidth - pad} y2={chartHeight - pad} />
				<polyline class="mood-chart__line" points={points} />
			</svg>
			<p class="preview-note">
				Påhittat exempel. I Återblick visas bara humörvärden du själv sätter i dagboken, för 30 dagar,
				3 månader eller 6 månader.
			</p>
		</section>

		<div class="cta-container" aria-label="Starta humörspårning">
			{#if loggedIn}
				<a class="cta-button" href="/framsteg">Öppna Återblick</a>
			{:else}
				<a class="cta-button" href="/register">Skapa konto</a>
				<a class="cta-button ghost" href="/login">Logga in</a>
			{/if}
		</div>

		<section class="section">
			<h2>Från känsla till insikt</h2>
			<p>
				När du spårar humör tillsammans med korta dagboksanteckningar får du bättre underlag för reflektion.
				Det hjälper dig att ta mer träffsäkra små steg i vardagen.
			</p>
			<p class="links-row">
				<a class="secondary-link" href="/dagbok">Öppna dagboken</a>
				<a class="secondary-link" href="/framsteg">Öppna Återblick</a>
				<a class="secondary-link" href="/journalforing">Läs om dagboksskrivande</a>
			</p>
		</section>

		<GuideActionCta chatHref="/chat" exerciseHref="/ovningar" exerciseLabel="Se övningar för mer balans" layout="compact" />
	</div>
</div>

<style>
	.page {
		padding: clamp(2.2rem, 6vw, 3rem) clamp(1.25rem, 4vw, 1.5rem) clamp(3.2rem, 8vw, 4rem);
	}

	.page-container {
		max-width: 840px;
		margin: 0 auto;
		display: grid;
		gap: clamp(1.3rem, 3vw, 1.8rem);
	}

	.hero,
	.section,
	.preview-card {
		max-width: 740px;
	}

	h1,
	h2 {
		font-family: var(--font-heading);
		margin: 0;
		letter-spacing: -0.02em;
	}

	h1 {
		font-size: clamp(1.9rem, 1.5rem + 1.9vw, 2.3rem);
		line-height: 1.08;
	}

	h2 {
		font-size: 1.3rem;
		margin-bottom: 0.6rem;
	}

	p {
		font-family: var(--font-body);
		font-size: clamp(1rem, 0.95rem + 0.45vw, 1.08rem);
		line-height: 1.7;
		margin: 0.75rem 0 0;
	}

	.preview-card {
		padding: 1rem;
		border-radius: var(--radius-card);
		border: 1px solid rgba(0, 0, 0, 0.1);
		background: #f3f7f6;
	}

	.preview-card h2 {
		margin: 0;
		font-size: 1.1rem;
	}

	.mood-chart {
		display: block;
		width: 100%;
		height: auto;
		margin-top: 0.9rem;
	}

	.mood-chart__axis {
		stroke: currentColor;
		stroke-opacity: 0.25;
		stroke-width: 1;
	}

	.mood-chart__line {
		fill: none;
		stroke: var(--primary);
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.preview-note {
		margin-top: 0.8rem;
		font-size: 0.88rem;
		opacity: 0.78;
	}

	.cta-container {
		max-width: 740px;
		display: flex;
		gap: 0.7rem;
		flex-wrap: wrap;
	}

	.cta-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0.7rem 1.35rem;
		border-radius: var(--radius-pill);
		background: var(--primary);
		border: 2px solid var(--primary);
		color: #ffffff;
		font-family: var(--font-heading);
		font-weight: 600;
		text-decoration: none;
	}

	.cta-button.ghost {
		background: transparent;
		color: var(--primary);
	}

	.links-row {
		margin-top: 0.75rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.7rem;
	}

	/* Marinblå accent som textfärg gav 2,96:1. Textlänkar på mörk yta använder
	   --primary-dark enligt docs/DESIGN_SYSTEM.md. */
	.secondary-link {
		display: inline-block;
		color: var(--primary-dark);
		text-decoration: underline;
		font-size: 0.95rem;
		font-weight: 500;
		margin-right: 1rem;
		opacity: 0.9;
		transition: opacity 150ms ease;
	}
	.secondary-link:hover {
		opacity: 1;
	}

	@media (max-width: 640px) {
		.cta-button {
			width: 100%;
		}
	}

	:global(.dark) .preview-card {
		background: #1b2321;
		border-color: rgba(255, 255, 255, 0.12);
	}

	:global(.dark) .cta-button.ghost {
		color: #86dfd6;
		border-color: #86dfd6;
	}
</style>
