<script lang="ts">
	import { dataflowCopy } from '$lib/dataflow-copy';
	import SEO from '$lib/components/SEO.svelte';
	import ProgressExamplePreview from '$lib/components/progress/ProgressExamplePreview.svelte';
	import HomeRecommendations from '$lib/components/home/HomeRecommendations.svelte';
	import { trackHomeCtaClick } from '$lib/analytics';
	import { BookOpen, MessageCircle } from 'lucide-svelte';
	import { PAGE_NAMES } from '$lib/navigation/page-names';
	import type { PageData } from './$types';

	let { data } = $props<{ data: PageData }>();

	// Inloggade ser också startsidan (beslut 2026-12-27). Deras dagbok och chatt
	// sparas på kontot, så gästens texter om webbläsarlagring och "ingen sparad
	// historik" stämmer inte för dem. Anonyma Supabase-sessioner räknas som gäster,
	// precis som den tidigare omdirigeringen gjorde.
	const signedIn = $derived(Boolean(data.authenticatedUser && !data.authenticatedUser.is_anonymous));

	// Anonyma skrivytan är kvar som destination - den är ett val inne i
	// produkten, inte startsidans löfte.
	const ANONYMOUS_WRITE_DESTINATION = '/dagbok?action=new';
	// Chatten är redan den riktiga, neutrala chattytan. Den ska vara lika direkt
	// från startsidan som skrivytan, utan en förklarande mellanvy.
	const ANONYMOUS_CHAT_DESTINATION = '/chat';
	// Avslutande CTA:ns sekundära väg. Registreringen tar med gästens utkast
	// (readDiaryDraft i /register) och Min sida erbjuder "Fortsätt skriva".
	const REGISTER_DESTINATION = '/register';
	// Inloggades väg vidare i stället för "Skapa konto".
	const DASHBOARD_DESTINATION = '/dashboard';
	// Integritetspolicyn beskriver både anonymt läge och vad som sparas med
	// konto, och är den länk som tidigare låg i Bakom-sektionen.
	const PRIVACY_DESTINATION = '/integritet';
	// Befintlig, korrekt stödväg. ASCII-värdnamn - aldrig ö i hostname och
	// aldrig punycode-varianten från PDF-exporten.
	const SUPPORT_LINES_URL = 'https://stodlinjer.se';

	function trackHomeCta(section: string, cta: string, href: string) {
		trackHomeCtaClick({ section, cta, href });
	}

</script>

<SEO canonical="https://mittpsyke.se/" />

<div class="home">
	<!-- 1. Hero -->
	<section class="home-hero" aria-labelledby="hero-title">
		<div class="home-inner hero-grid">
			<div class="hero-copy">
				<h1 id="hero-title">Skriv av dig i din egen takt.</h1>
				<p class="lead">
					{#if signedIn}
						Skriv i din dagbok eller chatta med AI. Det du sparar finns kvar på ditt konto, och i
						Återblick ser du vilka teman som återkommer över tid.
					{:else}
						Skriv i dagboken eller chatta med AI utan konto.
						Med konto kan du spara dagboksinlägg och se vilka teman som återkommer över tid.
					{/if}
				</p>
				<!-- Två valkort (beslut 2026-12-27, Robbans konceptskiss): dagbok och chatt
				     under varandra på mobil, bredvid varandra från 640 px. Samma kortdesign,
				     ikon, rubrik och fullbreddsknapp med samma höjd. Informationen om
				     databehandling står synlig i chattkortet och är inte hopfälld. -->
				<div class="hero-actions">
					<article class="hero-card hero-write-choice" aria-labelledby="hero-write-title">
						<BookOpen class="hero-card-icon" size={26} aria-hidden="true" />
						<h2 id="hero-write-title" class="hero-card-title">Din dagbok</h2>
						<p class="hero-card-text">Sätt ord på det som känns viktigt just nu.</p>
						<!-- Samma knappstil som Chatta med AI (beslut 2026-12-27): båda valen
						     är visuellt likvärdiga. -->
						<a
							class="cta-secondary hero-card-button"
							href={ANONYMOUS_WRITE_DESTINATION}
							onclick={() => trackHomeCta('hero', 'skriv_utan_konto', ANONYMOUS_WRITE_DESTINATION)}
						>
							Börja skriva
						</a>
						<p class="cta-micro">
							{#if signedIn}
								Du är inloggad. {dataflowCopy.savedDiary.storage}
							{:else}
								Skriv utan konto. När lokal lagring är tillgänglig sparas ditt utkast i den här webbläsaren.
							{/if}
						</p>
					</article>
					<article class="hero-card hero-chat-choice" aria-labelledby="hero-chat-title">
						<MessageCircle class="hero-card-icon" size={26} aria-hidden="true" />
						<h2 id="hero-chat-title" class="hero-card-title">{PAGE_NAMES.chat}</h2>
						<p class="hero-card-text">Ett utrymme för att sätta ord på dina tankar.</p>
						<a
							class="cta-secondary hero-card-button"
							href={ANONYMOUS_CHAT_DESTINATION}
							aria-describedby="hero-chat-info"
							onclick={() => trackHomeCta('hero', 'chatta', ANONYMOUS_CHAT_DESTINATION)}
						>
							Chatta med AI
						</a>
						<p class="cta-micro">Du chattar med en AI, inte en människa.</p>
						<div class="hero-card-info">
							<p class="hero-card-info-title">Så behandlas dina meddelanden</p>
							<p id="hero-chat-info" class="cta-micro">
								{dataflowCopy.guestChat.aiTransfer}
								{#if signedIn}
									{dataflowCopy.accountChat.storage}
								{:else}
									MittPsyke sparar ingen gästchatthistorik.
								{/if}
								<a class="cta-micro-link" href={PRIVACY_DESTINATION}>Läs mer</a>
							</p>
						</div>
					</article>
				</div>
			</div>

			<!-- Stugbilden är borttagen (beslut 2026-12-26): heron är en lugn
				 textkolumn i samma visuella identitet som Min sida. -->
			<div class="hero-after">
				<p class="product-path" aria-label="Så fungerar det: skriv, spara det du vill och se vad som återkommer.">
					<span aria-hidden="true">Skriv → spara det du vill → se vad som återkommer</span>
				</p>
				<p class="promise">Du behöver inte prestera något här. Inget bryts om du är borta.</p>
				<!-- Kopplingen till systersajten. -->
				<p class="partner-line">
					Vill du prata med en människa? Hitta stöd på
					<a class="cta-micro-link" href="https://stodlinjer.se/">Stödlinjer.se</a>.
				</p>
				<!-- Gränsdragningen ("inte vård", 112) står samlad i trygghetssektionen
					 längre ner, och layoutens sidfot upprepar 112/1177 på varje sida. -->
			</div>
		</div>
	</section>

	<div class="home-example-band">
		<div class="home-inner home-example">
			<ProgressExamplePreview context="home" />
		</div>
	</div>

	<!-- 2. Dagboken i tre steg -->
	<section class="home-section section-alt" aria-labelledby="how-title">
		<div class="home-inner">
			<div class="narrow">
				<h2 id="how-title">Så fungerar dagboken</h2>
			</div>
			<!-- role="list" behåller listsemantiken i Safari, som annars tappar den
				 när list-style tas bort. -->
			<ol class="place-map how-steps" role="list">
				<li>
					<h3>Skriv några ord</h3>
					<p>Prova att börja med ”Just nu tänker jag på …”</p>
				</li>
				<li>
					<h3>Spara det du vill</h3>
					<p>Med konto väljer du vilka inlägg du vill spara.</p>
				</li>
				<li>
					<h3>Se vad som återkommer</h3>
					<p>I Återblick ser du teman i dina sparade inlägg över tid.</p>
				</li>
			</ol>
		</div>
	</section>

	<!-- 3. Vad kontot ger. Utan landskapsbild (beslut 2026-12-26). -->
	<section class="home-section journey-promise-section" aria-labelledby="account-title">
		<div class="home-inner journey-promise-inner">
			<div class="journey-promise-copy">
				<p class="section-kicker">Med konto</p>
				<h2 id="account-title">En lugn plats att komma tillbaka till</h2>
				<p>Med ett konto kan du spara det du skriver och se tillbaka senare, i din egen takt.</p>
				<!-- Platserna beskrivs med samma korta formuleringar som i resten av
					 produkten (balder-copy.test.ts). -->
				<ul class="account-places" role="list">
					<li>Min sida samlar dina val på en lugn sida: skriva, samtala eller se tillbaka.</li>
					<li>
						Balder är MittPsykes lugna björn och finns som en stilla bild i Återblick. Ingen streak,
						ingen prestation och inget spel.
					</li>
					<li>I <a class="cta-micro-link" href="/framsteg">Återblick</a> ser du teman som återkommer i dina sparade anteckningar.</li>
				</ul>
				{#if signedIn}
					<a class="cta-secondary account-cta" href={DASHBOARD_DESTINATION}>Till Min sida</a>
				{:else}
					<a class="cta-secondary account-cta" href={REGISTER_DESTINATION}>Skapa konto</a>
				{/if}
			</div>
		</div>
	</section>

	<!-- Sektionen "Börja där du är" låg här. Den gick till samma destination som
		 hero-knappen och sa samma sak som mikrotexten under den, så den var en
		 ren dubblett. Integritetstexten (dataflowCopy.anonymousDiary.short) är
		 inte borttagen från sajten: den står kvar i sin fulla form på
		 /integritet, /anonym-dagbok-online, /skriv, /sa-fungerar-mittpsyke och
		 i dagbokens egen FAQ - alltså även på sidan besökaren landar på. -->

	<!-- 4. Läsning -->
	<section class="home-section" aria-labelledby="reading-title">
		<div class="home-inner narrow">
			<h2 id="reading-title">Guider när du behöver ord</h2>
			<p>Artiklar och övningar finns här om du hellre vill läsa än skriva just nu.</p>
			<a
				class="text-link"
				href="/guider"
				onclick={() => trackHomeCta('lasning', 'till_guiderna', '/guider')}
			>
				Till guiderna <span aria-hidden="true">→</span>
			</a>
		</div>
	</section>

	<!-- 5. Trygghet. Samlar det som tidigare stod på flera ställen: heroens
		 gränsdragning och Bakom-sektionens avsändare och
		 säkerhetsstycke. Upprepningen är borta, inte säkerheten: 112, 1177 och
		 Stödlinjer.se står kvar, och layoutens sidfot upprepar 112/1177 på varje
		 sida. Avsändaren följer det sajten redan säger - "Svensk tjänst" och att
		 Stödlinjer.se drivs av samma avsändare. -->
	<section class="home-section section-behind" aria-labelledby="trust-title">
		<div class="home-inner narrow">
			<h2 id="trust-title">Vad det här är och inte är</h2>
			<p>
				MittPsyke är ett stöd för reflektion — inte vård, behandling, diagnos eller akuthjälp.
				Tjänsten är svensk och byggd av Robert Claesson, som också driver Stödlinjer.se.
			</p>
			<p class="safety">
				Vid akut fara: <a href="tel:112">112</a>. Tankar på självmord: Mind Självmordslinjen
				<a href="tel:90101">90101</a>, dygnet runt. Vårdråd:
				<a href="https://www.1177.se" target="_blank" rel="noopener noreferrer">1177</a>. Fler
				stödlinjer:
				<a href={SUPPORT_LINES_URL} target="_blank" rel="noopener noreferrer" onclick={() => trackHomeCta('bakom', 'stodlinjer', SUPPORT_LINES_URL)}>Stödlinjer.se</a>
			</p>
			<a class="text-link" href={PRIVACY_DESTINATION}>
				Så hanteras det du skriver <span aria-hidden="true">→</span>
			</a>
		</div>
	</section>

	<!-- 6. Avslutande CTA. Kontot erbjuds igen här, efter att sidan förklarat
		 hela flödet. Mikrotexten är kontrollerad mot produkten: registreringen
		 visar gästens utkast, och med konto sparas inlägg så att de går att se
		 tillbaka på. Skrivandet utan konto är fortfarande den primära vägen. -->
	<section class="home-section section-alt" aria-labelledby="closing-title">
		<div class="home-inner narrow">
			<h2 id="closing-title">Börja med en mening</h2>
			<p>Du behöver inte veta vad du vill säga innan du börjar.</p>
			<div class="closing-actions">
				<a class="cta-primary" href={ANONYMOUS_WRITE_DESTINATION}>Börja skriva</a>
				{#if signedIn}
					<a class="cta-secondary" href={DASHBOARD_DESTINATION}>
						Till Min sida <span aria-hidden="true">→</span>
					</a>
				{:else}
					<a class="cta-secondary" href={REGISTER_DESTINATION}>
						Skapa konto och följ över tid <span aria-hidden="true">→</span>
					</a>
				{/if}
			</div>
			{#if !signedIn}
				<p class="cta-micro">Med konto kan du samla det du väljer att spara och se vad som återkommer eller förändras.</p>
			{/if}
		</div>
	</section>

	<!-- 7. Rekommendationer. Sist i huvudinnehållet, direkt före
		 sidfoten. Länkarna finns bara här och upprepas inte i sidfoten. -->
	<HomeRecommendations />
</div>

<style>
	:global(:root) {
		--home-text-inverted: #f5f5f2;
		--home-text-strong: #eef1f6;
		--home-text-soft: #e0e4ea;
		--home-text-cool: #d7e7ff;
		--home-text-on-primary: #ffffff;
		--home-text-muted: rgba(220, 225, 235, 0.78);
		--home-text-muted-strong: rgba(220, 225, 235, 0.86);
		--home-text-blue-muted-strong: rgba(160, 185, 220, 0.92);
		/* Behålls trots att startsidan inte längre använder dem: MittHemTeaser
		   refererar dem, och de här variablerna definieras globalt här. */
		--home-text-muted-body: rgba(220, 225, 235, 0.74);
		--home-text-muted-faint: rgba(220, 225, 235, 0.7);
		--home-card-border-soft: rgba(148, 163, 184, 0.14);
		--home-primary-soft: rgba(var(--home-primary-rgb), 0.15);
		--home-primary-text: #7db4e8;
		--home-section-bg: #162236;
		--home-section-bg-soft: #141e2e;
		--home-section-bg-important: #1a2530;
		--home-dark-bg: #0e1826;
		--home-dark-bg-soft: #0d1520;
		--home-dark-bg-important: #080e16;
		/* Mörkad från #3a7bd5 så vit text på knappen når WCAG AA (4,5:1) — den
		   ursprungliga tonen gav bara 4,22:1. Ny kontrast: ~5:1. */
		--home-primary: #346fc0;
		--home-primary-rgb: 52, 111, 192;
		--home-link: #93c5fd;
		--home-cta-shadow: rgba(30, 58, 138, 0.18);
		--home-cta-shadow-hover: rgba(30, 58, 138, 0.22);
	}

	.home {
		/* En gemensam innehållsbredd för alla startsidans sektioner, även
		   rekommendationerna. Sidmarginalen kommer från sektionernas padding. */
		--home-content-max: 1280px;
		width: 100%;
		color: var(--home-text-inverted);
	}

	/* Gemensam desktop-container. Under ~1280px viewport löser min() ut till
	   100%, så mobil och surfplatta beter sig exakt som förut. */
	.home-inner {
		width: min(var(--home-content-max), 100%);
		margin: 0 auto;
	}

	.narrow {
		max-width: 46rem;
	}

	.home-hero,
	.home-section {
		padding: clamp(1.5rem, 6vw, 3.8rem) 1.25rem;
		background: var(--home-section-bg);
		color: var(--home-text-soft);
	}

	.section-alt {
		background: var(--home-section-bg-soft);
	}

	.section-behind {
		background: var(--home-section-bg-important);
	}

	h1 {
		margin: 0;
		font-family: var(--font-heading);
		font-weight: 850;
		font-size: clamp(1.9rem, 4vw, 3rem);
		line-height: 1.06;
		letter-spacing: -0.025em;
		color: var(--home-text-inverted);
	}

	h2 {
		margin: 0;
		font-family: var(--font-heading);
		font-weight: 700;
		font-size: clamp(1.5rem, 3vw, 2.1rem);
		line-height: 1.12;
		letter-spacing: -0.02em;
		color: var(--home-text-strong);
	}

	.home-section p {
		margin: 0.8rem 0 0;
		font-size: 0.98rem;
		line-height: 1.65;
		color: var(--home-text-muted-strong);
	}

	/* Det centrala löftet får stor typografi och luft, men ingen kortyta,
	   knapp eller effekt som gör att det läses som en annons. */
	.journey-promise-section {
		padding-block: clamp(2.6rem, 6vw, 4.5rem);
		border-block: 1px solid rgba(156, 203, 183, 0.14);
		background: var(--home-section-bg-soft);
	}

	.journey-promise-inner {
		display: grid;
		gap: clamp(1.5rem, 4vw, 3rem);
		align-items: center;
	}

	.journey-promise-copy {
		max-width: 42rem;
	}

	.journey-promise-copy h2 {
		font-size: clamp(1.75rem, 4vw, 2.75rem);
		font-weight: 650;
		line-height: 1.15;
	}

	/* ── Hero ── */
	/* Heron använder samma container som övriga sektioner (--home-content-max).
	   En egen bredd gav en förskjutning på 20 px mot sektionerna nedanför från
	   cirka 1360 px skärmbredd (rättat 2026-12-27). */

	.hero-grid {
		display: grid;
		gap: clamp(1.6rem, 4vw, 2.5rem);
		align-items: center;
	}

	/* Läsbredden hålls kvar nära den tidigare (~506px) även när kolumnen växer,
	   så rubrik → ingress → CTA behåller sin hierarki. */
	.hero-copy,
	.hero-after {
		max-width: 40rem;
	}

	/* På mobil står flödesraden och löftet under bilden. Marginalen uppåt
	   ersätter den som .product-path hade mot texten ovanför. */
	.hero-after .product-path {
		margin-top: 0;
	}


	.cta-primary,
	.cta-secondary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		font-family: var(--font-heading);
		font-size: 0.92rem;
		font-weight: 700;
		border-radius: var(--radius-pill);
	}

	.cta-primary {
		padding: 0.7rem 1.35rem;
		background: var(--home-primary);
		color: var(--home-text-on-primary);
		box-shadow: 0 6px 18px var(--home-cta-shadow);
		transition: transform 0.15s ease, box-shadow 0.15s ease;
	}

	.cta-primary:hover,
	.cta-primary:focus-visible {
		transform: translateY(-1px);
		box-shadow: 0 8px 22px var(--home-cta-shadow-hover);
	}

	.cta-secondary {
		/* inline-flex kollapsar blankstegen mellan barnen, så pilen klistrade
		   i texten ("det↓"). Samma gap som .text-link använder. */
		gap: 0.4rem;
		padding: 0.7rem 0.25rem;
		color: var(--home-link);
		text-underline-offset: 3px;
	}

	/* ── Valkort i heron ── */
	.hero-actions {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
		margin-top: 1.5rem;
	}

	/* Mobil: flödesraden, löftet och stödraden avskiljs med en linje och
	   centreras under korten, som i konceptskissen. */
	@media (max-width: 639px) {
		.hero-after {
			padding-top: 1.4rem;
			border-top: 1px solid var(--home-card-border-soft);
			text-align: center;
		}

		.hero-after .partner-line {
			margin-inline: auto;
		}
	}

	.hero-card {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		min-width: 0;
		padding: 1.25rem 1.15rem 1.2rem;
		border: 1px solid var(--home-card-border-soft);
		border-radius: 1.1rem;
		background: var(--home-section-bg);
	}

	:global(.hero-card-icon) {
		color: var(--home-primary-text);
	}

	.hero-card-title {
		margin: 0.7rem 0 0;
		font-family: var(--font-heading);
		font-size: 1.3rem;
		line-height: 1.25;
		color: var(--home-text-strong);
	}

	.hero-card-text {
		margin: 0.35rem 0 0;
		color: var(--home-text-soft);
		line-height: 1.5;
	}

	/* Fullbreddsknappar med samma höjd i båda korten. */
	.hero-card-button {
		width: 100%;
		min-height: 48px;
		margin-top: 1rem;
		border-radius: 0.8rem;
	}

	.hero-card .cta-secondary {
		padding: 0.7rem 1rem;
		border: 1px solid var(--home-primary-text);
		text-decoration: none;
	}

	.hero-card .cta-micro {
		max-width: none;
		margin: 0.7rem 0 0;
	}

	.hero-card-info {
		margin-top: 0.8rem;
		padding: 0.75rem 0.85rem;
		border-radius: 0.7rem;
		background: var(--home-dark-bg);
	}

	.hero-card-info-title {
		margin: 0;
		font-size: 0.86rem;
		font-weight: 700;
		color: var(--home-text-soft);
	}

	.hero-card-info .cta-micro {
		margin-top: 0.3rem;
	}

	/* Från 640 px står korten bredvid varandra och får samma höjd, så att
	   knapparna hamnar på samma linje. På desktop får korten mer bredd än
	   ingressen (som behåller sin läsbredd). */
	@media (min-width: 640px) {
		.hero-actions {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: stretch;
		}
	}

	@media (min-width: 900px) {
		.hero-copy {
			max-width: 58rem;
		}

		.hero-copy .lead {
			max-width: 40rem;
		}
	}

	/* Ligger under CTA-raden och ska läsas efter knappen, inte konkurrera med
	   den: minsta storleken i heron och samma dämpade ton som gränsdragningen. */
	.cta-micro {
		margin: 0.5rem 0 0;
		max-width: 42ch;
		font-size: 0.86rem;
		line-height: 1.55;
		color: var(--home-text-muted);
	}

	.cta-micro-link {
		color: var(--home-link);
		text-decoration: underline;
		text-underline-offset: 3px;
		white-space: nowrap;
	}

	/* Samarbetsraden: samma dämpade ton som mikrotexten, något mindre, så att
	   den läses som en upplysning och aldrig konkurrerar med knapparna. */
	.partner-line {
		margin: 0.6rem 0 0;
		max-width: 42ch;
		font-size: 0.8rem;
		line-height: 1.55;
		color: var(--home-text-muted);
	}

	/* ── Avslutande CTA ── */
	/* Samma knappar som heron. Mikrotexten ligger i en .home-section, vars
	   styckestil annars skulle göra den lika stor som brödtexten. */
	.closing-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem 1.1rem;
		margin-top: 1.4rem;
	}

	.home-section .cta-micro {
		margin-top: 0.6rem;
		font-size: 0.86rem;
		line-height: 1.55;
		color: var(--home-text-muted);
	}

	/* ── Gemensamma länkar ── */
	.text-link {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 44px;
		margin-top: 0.9rem;
		color: var(--home-link);
		font-family: var(--font-heading);
		font-size: 0.92rem;
		font-weight: 650;
		text-underline-offset: 3px;
	}

	.safety {
		max-width: 72ch;
		font-size: 0.9rem;
		color: var(--home-text-muted);
	}

	.section-behind a {
		color: var(--home-text-cool);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	/* ── Responsivt ── */
	@media (min-width: 900px) {
		.hero-after .product-path {
			margin-top: 1rem;
		}

		/* Textsektionerna låg tidigare som en 46rem-kolumn centrerad i
		   viewporten - på 1440/1920 blev det en mobilstrimma i en tom yta.
		   Här delas de i stället upp redaktionellt: rubriken i en egen vänster-
		   kolumn, brödtext och länk till höger. Ytan används av layouten, inte
		   av längre rader. */
		.home-section .home-inner.narrow {
			max-width: none;
			display: grid;
			grid-template-columns: minmax(0, 24rem) minmax(0, 1fr);
			column-gap: clamp(2rem, 4vw, 4rem);
			align-items: start;
		}

		.home-section .home-inner.narrow > h2 {
			grid-column: 1;
			grid-row: 1;
		}

		.home-section .home-inner.narrow > :not(h2) {
			grid-column: 2;
		}

		/* Första stycket ska ligga i linje med rubrikens överkant. */
		.home-section .home-inner.narrow > p:first-of-type {
			margin-top: 0;
		}

		/* Raderna hålls läsbara även när kolumnen är bred. Tidigare gav
		   .narrow (46rem) ~94 tecken per rad; 62ch ger ~75. Kortare, inte längre. */
		.home-section p {
			max-width: 62ch;
		}

	}

	/* ── Dark mode — basen är redan mörk, fördjupa bara något ── */
	:global(.dark) .home-hero { background: var(--home-dark-bg); }
	:global(.dark) .home-section { background: var(--home-dark-bg); }
	:global(.dark) .section-alt { background: var(--home-dark-bg-soft); }
	:global(.dark) .section-behind { background: var(--home-dark-bg-important); }
</style>
