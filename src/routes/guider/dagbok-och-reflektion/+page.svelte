<script lang="ts">
	import SocialText from '$lib/components/SocialText.svelte';
	import SEO from '$lib/components/SEO.svelte';
	import DiaryHero from '$lib/components/DiaryHero.svelte';
	import { dataflowCopy } from '$lib/dataflow-copy';

	const title = 'Dagbok och reflektion över tid';
	const description =
		'Tre sätt att skriva dagbok och några frågor att återvända till när du vill upptäcka återkommande teman och förändringar i ditt mående.';

	const faqItems = [
		{
			question: 'Hur hjälper dagboksskrivande mig att reflektera?',
			answer:
				'När du skriver ner en tanke går det att läsa den igen senare. Prova att jämföra några anteckningar för att se vad som återkommer eller har förändrats.'
		},
		{
			question: 'Vad är skillnaden mellan dagbok och AI-chatt på MittPsyke?',
			answer: `${dataflowCopy.anonymousDiary.short} ${dataflowCopy.guestChat.aiTransfer}`
		},
		{
			question: 'Hur ofta behöver jag skriva?',
			answer:
				'Skriv när det känns hanterbart. Om du vill jämföra anteckningar kan du återvända till samma fråga ibland. Några rader räcker.'
		}
	];

	const faqSchema = {
		'@context': 'https://schema.org',
		'@type': 'FAQPage',
		mainEntity: faqItems.map((item) => ({
			'@type': 'Question',
			name: item.question,
			acceptedAnswer: {
				'@type': 'Answer',
				text: item.answer
			}
		}))
	};

	const articleSchema = {
		'@context': 'https://schema.org',
		'@type': 'WebPage',
		headline: title,
		description,
		url: 'https://mittpsyke.se/guider/dagbok-och-reflektion',
		publisher: {
			'@type': 'Organization',
			name: 'MittPsyke',
			url: 'https://mittpsyke.se'
		},
		inLanguage: 'sv-SE'
	};
</script>

<SEO canonical="https://mittpsyke.se/guider/dagbok-och-reflektion" />

<SocialText
	title={`${title} | MittPsyke`}
	description={description}
/>

<svelte:head>
	<title>{title} | MittPsyke</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta name="twitter:card" content="summary" />
	{@html `<script type="application/ld+json">${JSON.stringify(articleSchema)}<\/script>`}
	{@html `<script type="application/ld+json">${JSON.stringify(faqSchema)}<\/script>`}
</svelte:head>

<DiaryHero
	variant="diary-landing"
	{title}
	subtitle="Prova enkla sätt att skriva och läsa tillbaka när du vill förstå vad som återkommer i din vardag."
	secondaryHref="/framsteg"
	secondaryLabel="Se exempel på Återblick"
/>

<div class="page">
	<div class="page-container">
		<section class="section">
			<h2>Från en första anteckning till något att läsa tillbaka</h2>
			<p>
				Skriv gärna något om vad som hände och hur det kändes. När du läser tillbaka kan du jämföra
				anteckningar från olika dagar och fundera på vad som återkommer.
			</p>
			<p>
				Du kan börja skriva ett lokalt utkast utan konto. Om du har konto kan du också aktivt välja
				AI-reflektion för ett sparat inlägg. Då ber MittPsyke först om ett separat samtycke.
			</p>
		</section>

		<section class="section">
			<h2>Tre sätt att använda dagboken</h2>
			<ul>
				<li>
					<strong>Fri tömning:</strong> Skriv allt utan filter. Sortera tankar, töm huvudet.
				</li>
				<li>
					<strong>Strukturerad reflektion:</strong> Svara på en fråga, t.ex. "Vad var svårt idag och varför?"
				</li>
				<li>
					<strong>Stämningslogg:</strong> Notera ditt mående ibland och läs tillbaka när du vill se vad som återkommer.
				</li>
			</ul>
			<p>
				Vill du prova en av frågorna? Du kan <a class="context-link" href="/skriv">skriva en första rad</a>
				medan du har den i tankarna.
			</p>
		</section>

		<section class="section">
			<h2>Läs tillbaka och leta efter mönster</h2>
			<p>
				Välj några anteckningar från olika tillfällen. Vad nämner du ofta? Vad verkar ha ändrats?
				Ett återkommande tema kan ge dig något att fundera på. Anteckningarna visar vad du lade märke till just då.
			</p>
			<p>
				I <a class="context-link" href="/framsteg">Återblick</a> kan du se ett fiktivt exempel. Med konto bygger din egen återblick
				på det du väljer att spara. Du kan också prova <a class="context-link" href="/ovningar/daglig-reflektionsmall">en enkel reflektionsmall</a>.
			</p>
		</section>

		<section class="section">
			<h2>Kombinera med AI-stöd</h2>
			<p>
				Med ett konto kan du få AI-genererade reflektioner på dina inlägg – en lugn, kort
				sammanfattning som hjälper dig att förstå vad du just skrivit. Det ersätter inte terapi men
				kan ge ett extra lager av insikt.
			</p>
			<p>
				Vill du samtala istället för att skriva? Öppna <a href="/chat">AI-chatten</a> och reflektera
				vidare i dialog.
			</p>
		</section>

		<section class="section">
			<h2>Vanliga frågor</h2>
			<div class="faq-list">
				{#each faqItems as item}
					<article class="faq-item">
						<h3>{item.question}</h3>
						<p>{item.answer}</p>
					</article>
				{/each}
			</div>
		</section>

		<section class="section">
			<h2>Nästa steg</h2>
			<p>
				Börja med <a href="/dagbok">dagboken</a>, läs om
				<a href="/anonym-dagbok-online">anonym dagbok online</a> eller se
				<a href="/framsteg">ett exempel på Återblick</a>. Redo att spara din historia?
				<a href="/register">Skapa konto</a>.
			</p>
			<p>
				Vill du läsa vidare? Hitta fler <a class="context-link" href="/blogg/amne/dagbok-och-reflektion">artiklar om dagbok och reflektion</a>.
			</p>
			<p>
				För den som vill skriva mer fritt finns även en
				<a href="https://bystorify.se/" target="_blank" rel="noopener noreferrer">AI-dagbok på svenska</a>
				som hjälper till att fånga och utveckla vardagens reflektioner.
			</p>
		</section>

		<p class="support-note">
			MittPsyke ersätter inte vård. Vid akut fara: 112. För vårdråd: 1177.
		</p>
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
		margin-bottom: 0.35rem;
	}

	p,
	li {
		font-family: var(--font-body);
		font-size: clamp(1rem, 0.95rem + 0.45vw, 1.08rem);
		line-height: 1.7;
		margin: 0;
	}

	p + p {
		margin-top: 0.65rem;
	}

	ul {
		margin: 0;
		padding-left: 1.1rem;
		display: grid;
		gap: 0.5rem;
	}

	.faq-list {
		display: grid;
		gap: 0.85rem;
	}

	.faq-item {
		border-radius: 16px;
		border: 1px solid hsl(var(--border));
		background: hsl(var(--surface));
		padding: 1rem 1.1rem;
		display: grid;
		gap: 0.35rem;
	}

	.faq-item p {
		color: hsl(var(--foreground) / 0.82);
	}

	.support-note {
		margin: 0;
		font-size: 0.85rem;
		color: hsl(var(--muted-foreground));
	}
</style>
