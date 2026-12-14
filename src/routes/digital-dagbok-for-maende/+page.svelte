<script lang="ts">
	import SocialText from '$lib/components/SocialText.svelte';
	import SEO from '$lib/components/SEO.svelte';
	import DiaryHero from '$lib/components/DiaryHero.svelte';
	import InBrief from '$lib/components/InBrief.svelte';
</script>

<SEO canonical="https://mittpsyke.se/digital-dagbok-for-maende" />

<SocialText
	title="Digital dagbok för mående | MittPsyke"
	description="Läs om lokala utkast, sparade anteckningar och återkommande teman i Återblick."
/>

<svelte:head>
	<title>Digital dagbok för mående – så fungerar den | MittPsyke</title>
	<meta
		name="description"
		content="Så fungerar MittPsykes digitala dagbok. Skriv ett lokalt utkast utan konto, välj vilka inlägg du sparar och se mönster över tid i Återblick."
	/>
	<meta property="og:type" content="website" />
	<meta name="twitter:card" content="summary" />
</svelte:head>

<DiaryHero
	variant="diary-landing"
	title="Digital dagbok för ditt mående"
	subtitle="Du kan börja skriva direkt och välja senare om du vill spara."
	ctaLabel="Börja skriva dagbok online"
	secondaryHref="/anonym-dagbok-online"
	secondaryLabel="Så fungerar dagboken"
/>

<div class="page">
	<div class="page-container">
		<InBrief
			lead="MittPsyke är en kravlös digital dagbok. Du kan skriva direkt utan konto och välja senare om du vill spara. Det finns inga streaks att hålla och inget som börjar om."
		/>

		<section class="section">
			<h2>När skrivande hjälper dig att landa</h2>
			<p>
				Dagboken är ett dagboksverktyg för reflektion, inte prestation. Du kan skriva kort eller långt, följa känslor
				över tid och återvända när du behöver.
			</p>
		</section>

		<section class="section">
			<h2>Vad MittPsyke erbjuder</h2>
			<ul>
				<li><a href="/dagbok">Dagbok</a> och <a href="/anonym-dagbok-online">anonym dagbok online</a> för att skriva av dig i din egen takt.</li>
				<li><a href="/framsteg">Exempel på Återblick</a>. Med konto kan du se teman som återkommer i de anteckningar du sparar.</li>
				<li><a class="context-link" href="/guider/dagbok-och-reflektion">Så kan du reflektera över ditt mående över tid</a>.</li>
				<li><a href="/chat">AI-chatten</a> när du vill reflektera vidare i samtal.</li>
				<li><a href="/guider">Guider</a> och <a href="/ovningar">övningar</a> som stöd kring det du skriver om.</li>
			</ul>
		</section>

		<section class="section">
			<h2>Nästa steg</h2>
			<p>
				Om du vill spara historik över tid kan du <a href="/register">skapa konto</a>. Mer om hur
				tjänsten fungerar finns på <a href="/om-mittpsyke">Om MittPsyke</a>.
			</p>
			<p class="links-row">
				<a href="/anonym-dagbok-online">Läs om anonym dagbok</a>
				<a href="/framsteg">Se exempel på Återblick</a>
				<a href="/dagbok?action=new">Börja skriva dagbok</a>
				<a href="/register">Skapa konto</a>
			</p>
		</section>

		<section class="section faq">
			<h2>Vanliga frågor</h2>
			<h3>Måste jag skriva varje dag?</h3>
			<p>Nej. Dagboken är till för att användas i din egen takt, när det känns hjälpsamt.</p>
			<h3>Kan jag följa mitt mående över tid?</h3>
			<p>Ja. Med konto kan du välja att spara inlägg och se tillbaka på återkommande teman och förändringar i Återblick.</p>
			<h3>Kan jag kombinera dagboken med chatten?</h3>
			<p>Ja. Du kan skriva av dig i dagboken och välja att öppna AI-chatten om du vill reflektera vidare i ett samtal.</p>
		</section>
	</div>
</div>

<style>
	.context-link {
		text-decoration: underline;
		text-underline-offset: 0.18em;
	}

	.page {
		padding: clamp(1.5rem, 4vw, 2rem) clamp(1.25rem, 4vw, 1.5rem) clamp(3.2rem, 8vw, 4rem);
	}

	.page-container {
		max-width: 840px;
		margin: 0 auto;
		display: grid;
		gap: clamp(1.3rem, 3vw, 1.8rem);
	}

	.section {
		max-width: 720px;
	}

	h2,
	h3 {
		font-family: var(--font-heading);
		margin: 0;
		letter-spacing: -0.02em;
	}

	h2 {
		font-size: 1.3rem;
		margin-bottom: 0.6rem;
	}

	h3 {
		font-size: 1rem;
		margin-top: 0.9rem;
	}

	p,
	li {
		font-family: var(--font-body);
		font-size: clamp(1rem, 0.95rem + 0.45vw, 1.08rem);
		line-height: 1.7;
		margin: 0;
	}

	ul {
		margin: 0;
		padding-left: 1.1rem;
		display: grid;
		gap: 0.35rem;
	}

	.links-row {
		margin-top: 0.75rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.7rem;
	}

	.faq p + h3 {
		margin-top: 1rem;
	}

</style>
