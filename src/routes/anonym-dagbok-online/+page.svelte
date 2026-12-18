<script lang="ts">
	import SocialText from '$lib/components/SocialText.svelte';
	import SEO from '$lib/components/SEO.svelte';
	import DiaryHero from '$lib/components/DiaryHero.svelte';
	import InBrief from '$lib/components/InBrief.svelte';
	import { dataflowCopy } from '$lib/dataflow-copy';
</script>

<SEO canonical="https://mittpsyke.se/anonym-dagbok-online" />

<SocialText
	title="Anonym dagbok online – måendedagbok utan konto | MittPsyke"
	description="En kravlös måendedagbok i webbläsaren. Skriv utan konto, utan streaks eller poäng. Utan konto stannar utkastet i din webbläsare."
/>

<svelte:head>
	<!-- Titeln börjar fortfarande med "Anonym dagbok online", som sidan redan rankar för. -->
	<title>Anonym dagbok online – måendedagbok utan konto | MittPsyke</title>
	<meta
		name="description"
		content="En kravlös måendedagbok direkt i webbläsaren. Skriv av dig utan konto, utan streaks eller poäng. Utan konto stannar utkastet i din webbläsare."
	/>
	<meta property="og:type" content="website" />
	<meta name="twitter:card" content="summary" />
</svelte:head>

<DiaryHero
	variant="diary-landing"
	title="Anonym dagbok online"
	subtitle={dataflowCopy.anonymousDiary.short}
	ctaLabel="Börja skriva anonym dagbok"
	secondaryHref="/digital-dagbok-for-maende"
	secondaryLabel="Så fungerar dagboken"
/>

<div class="page">
	<div class="page-container">
		<!-- Svarsstycket namnger kategorin och de tre skillnaderna rakt ut, så att
		     sökmotorer och AI-assistenter kan citera det direkt. -->
		<InBrief
			lead={`MittPsykes anonyma dagbok är en kravlös digital dagbok för ditt mående: en måendedagbok du kan börja skriva i direkt, utan konto. Det finns inga streaks eller poäng att hålla uppe, och ingenting bryts om du är borta. Med konto kan du spara det du väljer och se återkommande teman i Återblick. ${dataflowCopy.anonymousDiary.short}`}
		/>

		<section class="section">
			<h2>När du bara vill skriva av dig</h2>
			<p>
				Det behöver inte vara perfekt eller genomtänkt. Dagboken kan vara en lugn plats för sådant som är
				svårt att säga högt eller svårt att förstå i stunden.
			</p>
		</section>

		<section class="section">
			<h2>Vad MittPsyke erbjuder</h2>
			<ul>
				<li><a href="/digital-dagbok-for-maende">Digital dagbok för mående</a> när du vill ha mer struktur.</li>
				<li><a href="/framsteg">Återblick</a> för att se hur återkommande teman kan se ut. Din egen återblick kräver konto och sparade anteckningar.</li>
				<li><a href="/chatta-anonymt">Chatta anonymt utan konto</a> när du vill reflektera vidare i samtal.</li>
				<li><a href="/hjalp-vid-angest-online">Hjälp vid ångest online</a> och <a href="/om-mittpsyke">Om MittPsyke</a> om du vill läsa vidare.</li>
			</ul>
		</section>

		<section class="section">
			<h2>Nästa steg</h2>
			<p>
				Om du vill spara historik och få en egen plats över tid kan du <a href="/register">skapa konto</a>.
				Du kan också börja skriva direkt och välja senare om du vill spara.
			</p>
			<p>
				Vill du läsa mer om varför det här kan hjälpa? Läs guiden
				<a href="/guider/anonym-dagbok-online">Så kan anonym dagbok online hjälpa dig att sortera tankar</a>.
			</p>
			<p class="links-row">
				<a href="/dagbok?action=new">Börja skriva anonym dagbok</a>
				<a href="/framsteg">Se återblick</a>
				<a href="/register">Skapa konto</a>
			</p>
		</section>

		<section class="section faq">
			<h2>Vanliga frågor</h2>
			<h3>Måste jag ha konto?</h3>
			<p>Nej. Du kan börja skriva direkt och skapa ett konto först om du vill spara inlägg över tid.</p>
			<h3>Finns det streaks eller poäng?</h3>
			<p>Nej. Det finns inga streaks eller poäng. Du skriver när du vill, och ingenting bryts om du är borta en tid.</p>
			<h3>Är detta anonymt?</h3>
			<p>
				Utan konto behöver du inte lämna några uppgifter om dig själv. {dataflowCopy.anonymousDiary.transfer}
				{dataflowCopy.anonymousDiary.storage}
			</p>
			<h3>Vad sparas om jag skapar konto?</h3>
			<p>Med konto väljer du själv vilka inlägg du sparar. De sparade inläggen kan du sedan se tillbaka på i Återblick.</p>
			<h3>Var börjar jag om jag bara vill skriva av mig?</h3>
			<p>Börja med några få rader. Det räcker långt som första steg.</p>
		</section>
	</div>
</div>

<style>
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

