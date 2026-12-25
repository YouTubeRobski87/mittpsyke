<script lang="ts">
	import DraftContinuityCard from '$lib/components/DraftContinuityCard.svelte';
	import SEO from '$lib/components/SEO.svelte';
</script>

<svelte:head>
	<title>Mitt MittPsyke | MittPsyke</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<SEO canonical="https://mittpsyke.se/dashboard" />

<section class="dashboard">
	<h1>Mitt MittPsyke</h1>
	<p class="dashboard__intro">
		En lugn överblick. Välj vad du vill göra just nu — skriva, samtala eller se tillbaka.
	</p>

	<!-- Utkastkontinuiteten bodde i Kvällstugan; den flyttade hit när
	     stugans gränssnitt avvecklades (renodling 2027 fas 2), så ett
	     lokalt utkast fortfarande hittas direkt efter inloggning. -->
	<DraftContinuityCard />

	<nav class="dashboard__choices" aria-label="Dina val">
		<a class="dashboard__choice" href="/skriv">
			<strong>Skriv i dagboken</strong>
			<span>Skriv av dig i din egen takt.</span>
		</a>
		<a class="dashboard__choice" href="/chat">
			<strong>Chatta med AI-samtalsstödet</strong>
			<span>Ett textbaserat stöd att sortera tankar med. Det ersätter inte mänskligt stöd.</span>
		</a>
		<a class="dashboard__choice" href="/dashboard/reflektioner">
			<strong>Mina reflektioner</strong>
			<span>Dina egna återblickar, med de senaste först.</span>
		</a>
		<a class="dashboard__choice" href="/framsteg">
			<strong>Framsteg</strong>
			<span>Se mönster i det du har skrivit över tid.</span>
		</a>
		<a class="dashboard__choice" href="/guider">
			<strong>Stödresurser och guider</strong>
			<span>Guider och övningar om bland annat ångest, oro och sömn.</span>
		</a>
		<a class="dashboard__choice" href="/dashboard/installningar">
			<strong>Inställningar</strong>
			<span>Integritet, AI-minne, export och konto.</span>
		</a>
	</nav>

	<p class="dashboard__crisis">
		Behöver du prata med en människa? Hitta stödlinjer på
		<a href="https://stodlinjer.se" rel="noopener">Stödlinjer.se</a>. Vid akut fara, ring
		<a href="tel:112">112</a>. Självmordslinjen nås på <a href="tel:90101">90101</a> och
		sjukvårdsrådgivning på <a href="tel:1177">1177</a>.
	</p>
</section>

<style>
	.dashboard {
		max-width: 44rem;
		margin: 0 auto;
		padding: 2rem 1rem 3rem;
		display: grid;
		gap: 1.25rem;
	}

	.dashboard__intro {
		margin: 0;
		color: hsl(var(--muted-foreground));
		line-height: 1.7;
	}

	.dashboard__choices {
		display: grid;
		gap: 0.75rem;
	}

	.dashboard__choice {
		display: grid;
		gap: 0.25rem;
		padding: 1rem 1.1rem;
		border: 1px solid hsl(var(--border));
		border-radius: var(--radius-card);
		background: hsl(var(--surface));
		color: inherit;
		text-decoration: none;
	}

	.dashboard__choice span {
		color: hsl(var(--muted-foreground));
		line-height: 1.6;
	}

	.dashboard__choice:focus-visible {
		outline: 2px solid hsl(var(--primary));
		outline-offset: 2px;
	}

	.dashboard__crisis {
		margin: 0;
		line-height: 1.7;
	}
</style>
