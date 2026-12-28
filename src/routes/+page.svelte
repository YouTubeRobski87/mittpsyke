<script lang="ts">
	import { dataflowCopy } from '$lib/dataflow-copy';
	import SEO from '$lib/components/SEO.svelte';
	import HomeRecommendations from '$lib/components/home/HomeRecommendations.svelte';
	import HomeProductDemo from '$lib/components/home/HomeProductDemo.svelte';
	import HomeRetrospectDemo from '$lib/components/home/HomeRetrospectDemo.svelte';
	import { trackHomeCtaClick } from '$lib/analytics';
	import { HOME_DIARY_DEMO, HOME_HERO_DIARY_TEXT } from '$lib/home-demo';
	import {
		Bookmark,
		BookOpen,
		Heart,
		Leaf,
		MessageCircle,
		Moon,
		NotebookText,
		PenLine,
		Repeat2,
		Timer
	} from 'lucide-svelte';
	import type { PageData } from './$types';

	let { data } = $props<{ data: PageData }>();

	// Inloggade ser också startsidan (beslut 2026-12-27). Deras dagbok och chatt
	// sparas på kontot, så gästens texter om webbläsarlagring och "ingen sparad
	// historik" stämmer inte för dem. Anonyma Supabase-sessioner räknas som gäster,
	// precis som den tidigare omdirigeringen gjorde.
	const signedIn = $derived(Boolean(data.authenticatedUser && !data.authenticatedUser.is_anonymous));

	// Anonyma skrivytan är kvar som destination - den är ett val inne i
	// produkten, inte startsidans löfte. Inloggade skickas vidare till sin dagbok.
	const ANONYMOUS_WRITE_DESTINATION = '/dagbok?action=new';
	// Chatten är redan den riktiga, neutrala chattytan. Den ska vara lika direkt
	// från startsidan som skrivytan, utan en förklarande mellanvy.
	const ANONYMOUS_CHAT_DESTINATION = '/chat';
	// Registreringen tar med gästens utkast (readDiaryDraft i /register).
	const REGISTER_DESTINATION = '/register';
	// Inloggades väg vidare i stället för "Skapa konto".
	const DASHBOARD_DESTINATION = '/dashboard';
	// Integritetspolicyn beskriver både anonymt läge och vad som sparas med konto.
	const PRIVACY_DESTINATION = '/integritet';
	const RETROSPECT_DESTINATION = '/framsteg';
	// Befintlig, korrekt stödväg. ASCII-värdnamn - aldrig ö i hostname och
	// aldrig punycode-varianten från PDF-exporten.
	const SUPPORT_LINES_URL = 'https://stodlinjer.se';

	// Guiderna pekar på befintliga samlingssidor.
	const GUIDES = [
		{ href: '/oro', title: 'Oro och stress', text: 'Förstå det som känns.', icon: Timer, tone: 'blue' },
		{ href: '/sovproblem', title: 'Sömn och återhämtning', text: 'Ge plats för vila.', icon: Moon, tone: 'green' },
		{ href: '/ensamhet', title: 'Ensamhet', text: 'Ord för det som känns.', icon: Heart, tone: 'violet' }
	] as const;

	function trackHomeCta(section: string, cta: string, href: string) {
		trackHomeCtaClick({ section, cta, href });
	}
</script>

<SEO canonical="https://mittpsyke.se/" />

<!-- Startsidan 2.1: gästens första intryck är dagboken. Inloggades hero från
     2.0 behålls; AI-informationen för gäster står vid chattingången nedan. -->
<div class="home">
	<!-- 1. Hero -->
	<section class={signedIn ? 'home-hero' : 'home-hero home-hero--guest'} aria-labelledby="hero-title">
		<div class="home-inner hero-grid">
			<div class="hero-copy">
				{#if signedIn}
					<p class="hero-kicker">Ditt utrymme för reflektion</p>
					<h1 id="hero-title">Skriv av dig i din egen takt.</h1>
					<p class="lead">
						Skriv i din dagbok eller chatta med AI. Det du sparar finns kvar på ditt konto, och i
						Återblick ser du vilka teman som återkommer över tid.
					</p>
					<div class="hero-actions">
						<a class="hero-button" href={ANONYMOUS_WRITE_DESTINATION} onclick={() => trackHomeCta('hero', 'skriv_utan_konto', ANONYMOUS_WRITE_DESTINATION)}>
							<BookOpen size={20} aria-hidden="true" /> Börja skriva
						</a>
						<a class="hero-button" href={ANONYMOUS_CHAT_DESTINATION} aria-describedby="hero-chat-info" onclick={() => trackHomeCta('hero', 'chatta', ANONYMOUS_CHAT_DESTINATION)}>
							<MessageCircle size={20} aria-hidden="true" /> Chatta med AI
						</a>
					</div>
					<p class="hero-note">
						Du är inloggad. {dataflowCopy.savedDiary.storage}
					</p>
					<div class="hero-ai-info">
						<p class="hero-ai-title">Så behandlas dina meddelanden</p>
						<p class="hero-ai-text">
							<span id="hero-chat-info">
								Du chattar med en AI, inte en människa. {dataflowCopy.guestChat.aiTransfer}
								{dataflowCopy.accountChat.storage}
							</span>
							<a class="cta-micro-link" href={PRIVACY_DESTINATION}>Läs mer</a>
						</p>
					</div>
				{:else}
					<p class="hero-kicker">Ditt personliga utrymme för reflektion</p>
					<h1 id="hero-title">Dina tankar. Din plats. Din takt.</h1>
					<p class="lead">Skriv av dig, reflektera över din vardag och upptäck vad som återkommer över tid. Utan krav på prestation eller att ha alla svar.</p>
					<div class="hero-actions">
						<a class="hero-button hero-button-primary" href={ANONYMOUS_WRITE_DESTINATION} onclick={() => trackHomeCta('hero', 'skriv_utan_konto', ANONYMOUS_WRITE_DESTINATION)}>
							<PenLine size={20} aria-hidden="true" /> Börja skriva
						</a>
						<a class="hero-button hero-button-secondary" href="#upptack-mittpsyke">Upptäck MittPsyke <span aria-hidden="true">↓</span></a>
					</div>
					<p class="hero-identity"><span class="swedish-flag" aria-hidden="true"></span> Svensk plattform <span aria-hidden="true">·</span> Börja utan konto</p>
					<p class="hero-note">{dataflowCopy.anonymousDiary.hero}</p>
				{/if}
			</div>

			<!-- Fiktiv bild av skrivytan. För gäster syns den även på mobil; för
			     inloggade behålls 2.0:s desktopplacering. Den är dekorativ för
			     skärmläsare eftersom exemplet läses i produktdelen nedan. -->
			<div class="hero-preview" aria-hidden="true">
				<div class="hero-preview-head">
					<span class="hero-preview-title"><NotebookText size={20} /> Min dagbok</span>
					<span class="pill">Fiktivt exempel</span>
				</div>
				<div class="hero-preview-bar">
					<span>{HOME_DIARY_DEMO.heading}</span>
					{#if !signedIn}<span>{HOME_DIARY_DEMO.status}</span>{/if}
				</div>
				<p class="hero-preview-text">{HOME_HERO_DIARY_TEXT}</p>
				{#if signedIn}
					<p class="hero-preview-foot">{dataflowCopy.savedDiary.storage}</p>
				{/if}
			</div>
		</div>
	</section>

	{#if !signedIn}
		<section class="home-values" aria-label="Det här erbjuder MittPsyke">
			<div class="home-inner">
				<ul class="home-values-list" role="list">
					<li><NotebookText size={28} aria-hidden="true" /><h2>Din personliga dagbok</h2><p>En plats för dina egna ord.</p></li>
					<li><Repeat2 size={28} aria-hidden="true" /><h2>Upptäck dina teman</h2><p>Se vad som återkommer.</p></li>
					<li><Leaf size={28} aria-hidden="true" /><h2>Helt kravlöst</h2><p>Inga poäng eller prestationskrav.</p></li>
					<li><MessageCircle size={28} aria-hidden="true" /><h2>Frivilligt AI-stöd</h2><p>Ett samtalsstöd när du själv vill.</p></li>
				</ul>
			</div>
		</section>
	{/if}

	<div class="home-band">
		<div class="home-inner band-inner">
			<p>Du behöver inte prestera något här. Inget bryts om du är borta.</p>
			<!-- Kopplingen till systersajten. -->
			<p>
				<a class="band-link" href="https://stodlinjer.se/">
					Vill du prata med en människa? Hitta stöd på Stödlinjer.se <span aria-hidden="true">→</span>
				</a>
			</p>
		</div>
	</div>

	<!-- 2. Så ser MittPsyke ut: dagbok och chatt (växel på mobil). -->
	<HomeProductDemo
		{signedIn}
		writeHref={ANONYMOUS_WRITE_DESTINATION}
		chatHref={ANONYMOUS_CHAT_DESTINATION}
		privacyHref={PRIVACY_DESTINATION}
	/>

	<!-- 3. Återblick som fiktivt exempel. -->
	<HomeRetrospectDemo learnMoreHref={RETROSPECT_DESTINATION} />

	<!-- 4. Tre steg. Ersätter flödesraden i heron, så att samma sak inte står två gånger. -->
	<section class="home-section" aria-labelledby="how-title">
		<div class="home-inner">
			<header class="section-head">
				<h2 id="how-title">Så enkelt kan du börja</h2>
			</header>
			<!-- role="list" behåller listsemantiken i Safari. -->
			<ol class="step-cards" role="list">
				<li class="step-card">
					<span class="step-number" aria-hidden="true">01</span>
					<PenLine size={22} aria-hidden="true" />
					<h3>Skriv</h3>
					<p>Börja med några ord i dagboken.</p>
				</li>
				<li class="step-card">
					<span class="step-number" aria-hidden="true">02</span>
					<Bookmark size={22} aria-hidden="true" />
					<h3>Spara</h3>
					<p>Med konto väljer du vilka inlägg du vill behålla.</p>
				</li>
				<li class="step-card">
					<span class="step-number" aria-hidden="true">03</span>
					<NotebookText size={22} aria-hidden="true" />
					<h3>Se tillbaka</h3>
					<p>I Återblick ser du teman som återkommer över tid.</p>
				</li>
			</ol>
		</div>
	</section>

	<!-- 5. Utan konto och med konto, som likvärdiga val. Ingen kolumn är
	     markerad som rekommenderad. Balder-raden är borttagen från startsidan
	     (beslut 2026-12-27) och Balder finns kvar i Återblick. -->
	<section class="home-section section-alt" aria-labelledby="account-title">
		<div class="home-inner">
			<header class="section-head">
				<h2 id="account-title">Du väljer hur du vill använda MittPsyke</h2>
				<p>Det går bra att börja utan konto och skapa ett senare.</p>
			</header>
			<div class="compare">
				<div class="compare-card">
					<h3>Utan konto</h3>
					<ul role="list">
						<li>Skriv ett dagboksutkast direkt.</li>
						<li>Utkastet stannar i webbläsaren när lokal lagring fungerar.</li>
						<li>Chatta med AI efter separat samtycke. Samtalet sparas inte som historik hos MittPsyke.</li>
						<li>Läs guider och artiklar.</li>
					</ul>
				</div>
				<div class="compare-card">
					<h3>Med konto</h3>
					<ul role="list">
						<li>Spara de dagboksinlägg du vill behålla.</li>
						<li>Läs dina anteckningar igen senare.</li>
						<li>Se återkommande teman i Återblick när underlaget räcker och du har gett samtycke.</li>
						<li>Radera inlägg eller ditt konto när du vill.</li>
					</ul>
				</div>
			</div>
			<p class="section-after">
				{#if signedIn}
					<a class="text-link" href={DASHBOARD_DESTINATION}>Till Min sida <span aria-hidden="true">→</span></a>
				{:else}
					<a class="text-link" href={REGISTER_DESTINATION}>Skapa konto <span aria-hidden="true">→</span></a>
				{/if}
			</p>
		</div>
	</section>

	<!-- 6. Läsning -->
	<section class="home-section" aria-labelledby="reading-title">
		<div class="home-inner">
			<header class="section-head">
				<h2 id="reading-title">När du behöver förstå mer</h2>
				<p>Kunskap, perspektiv och övningar i lugn takt.</p>
			</header>
			<ul class="guide-cards" role="list">
				{#each GUIDES as guide (guide.href)}
					{@const Icon = guide.icon}
					<li>
						<a
							class="guide-card guide-{guide.tone}"
							href={guide.href}
							onclick={() => trackHomeCta('lasning', 'guide', guide.href)}
						>
							<Icon size={22} aria-hidden="true" />
							<span class="guide-label">Guide</span>
							<span class="guide-title">{guide.title}</span>
							<span class="guide-text">{guide.text}</span>
							<span class="guide-arrow" aria-hidden="true">→</span>
						</a>
					</li>
				{/each}
			</ul>
			<p class="section-after">
				<a class="text-link" href="/guider" onclick={() => trackHomeCta('lasning', 'till_guiderna', '/guider')}>
					Utforska alla guider <span aria-hidden="true">→</span>
				</a>
			</p>
		</div>
	</section>

	<!-- 7. Trygghet. Samma ordalydelse som tidigare: avsändare, gränser och
	     akutvägar. Layoutens sidfot upprepar 112/1177/Bris på varje sida. -->
	<section class="home-section section-behind" aria-labelledby="trust-title">
		<div class="home-inner">
			<header class="section-head">
				<h2 id="trust-title">Trygghet och transparens</h2>
				<p>Det ska vara enkelt att förstå vad MittPsyke är och var du kan få annat stöd.</p>
			</header>
			<div class="trust-cards">
				<div class="trust-card">
					<h3>Ett stöd för reflektion</h3>
					<p>
						MittPsyke är ett stöd för reflektion — inte vård, behandling, diagnos eller akuthjälp.
						Tjänsten är svensk och byggd av Robert Claesson, som också driver Stödlinjer.se.
					</p>
					<a class="text-link" href={PRIVACY_DESTINATION}>
						Så hanteras det du skriver <span aria-hidden="true">→</span>
					</a>
				</div>
				<div class="trust-card">
					<h3>Vill du prata med en människa?</h3>
					<p class="safety">
						Vid akut fara: <a href="tel:112">112</a>. Tankar på självmord: Mind Självmordslinjen
						<a href="tel:90101">90101</a>, dygnet runt. Vårdråd:
						<a href="https://www.1177.se" target="_blank" rel="noopener noreferrer">1177</a>. Fler
						stödlinjer:
						<a href={SUPPORT_LINES_URL} target="_blank" rel="noopener noreferrer" onclick={() => trackHomeCta('bakom', 'stodlinjer', SUPPORT_LINES_URL)}>Stödlinjer.se</a>
					</p>
				</div>
			</div>
		</div>
	</section>

	<!-- 8. Avslutande CTA. -->
	<section class="home-section section-alt" aria-labelledby="closing-title">
		<div class="home-inner">
			<header class="section-head">
				<h2 id="closing-title">Börja med en mening</h2>
				<p>Du behöver inte veta vad du vill säga innan du börjar. Det räcker att börja där du är.</p>
			</header>
			<div class="closing-actions">
				<a class="hero-button closing-button" href={ANONYMOUS_WRITE_DESTINATION}>Börja skriva</a>
			</div>
		</div>
	</section>

	<!-- 9. Rekommendationer. Sist i huvudinnehållet, direkt före sidfoten. -->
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
		/* Startsidan 2.0: kort, kanter, fokus och guidekortens toner. Kanten har
		   minst 1,5:1 mot sektionen så att korten syns tydligt. */
		--home-card-bg: #1c2a3b;
		--home-card-bg-selected: #284566;
		--home-card-border-strong: rgba(148, 163, 184, 0.32);
		--home-focus: #7dd3fc;
		--home-primary-hover: #2c62ad;
		--home-bubble-person: #2b4a6d;
		--home-guide-blue: #243b55;
		--home-guide-green: #24423c;
		--home-guide-violet: #383152;
	}

	.home {
		/* En gemensam innehållsbredd för alla startsidans sektioner. */
		--home-content-max: 1280px;
		width: 100%;
		color: var(--home-text-inverted);
	}

	.home-inner {
		width: min(var(--home-content-max), 100%);
		margin: 0 auto;
	}

	.home-hero,
	.home-section {
		padding: clamp(2.5rem, 7vw, 4.5rem) 1.25rem;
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
		font-size: clamp(2rem, 4.4vw, 3.4rem);
		line-height: 1.06;
		letter-spacing: -0.025em;
		color: var(--home-text-inverted);
	}

	h2 {
		margin: 0;
		font-family: var(--font-heading);
		font-weight: 750;
		font-size: clamp(1.6rem, 3.2vw, 2.4rem);
		line-height: 1.12;
		letter-spacing: -0.02em;
		color: var(--home-text-strong);
	}

	h3 {
		margin: 0;
		font-family: var(--font-heading);
		font-size: 1.15rem;
		color: var(--home-text-strong);
	}

	/* ── Hero ── */
	.hero-grid {
		display: grid;
		gap: 2rem;
		align-items: center;
	}

	.hero-copy {
		max-width: 38rem;
	}

	.hero-kicker {
		margin: 0 0 0.7rem;
		font-family: var(--font-heading);
		font-size: 0.85rem;
		font-weight: 700;
		letter-spacing: 0.03em;
		color: var(--home-link);
	}

	.lead {
		margin: 1rem 0 0;
		font-size: 1.05rem;
		line-height: 1.6;
		color: var(--home-text-soft);
	}

	.hero-actions {
		display: grid;
		gap: 0.7rem;
		margin-top: 1.6rem;
	}

	/* Samma knapp för båda valen: fylld, vit text, 5:1 mot bakgrunden. */
	.hero-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.55rem;
		min-height: 50px;
		padding: 0.75rem 1.4rem;
		border-radius: 0.8rem;
		background: var(--home-primary);
		color: var(--home-text-on-primary);
		font-family: var(--font-heading);
		font-size: 1rem;
		font-weight: 750;
		text-decoration: none;
		box-shadow: 0 6px 18px var(--home-cta-shadow);
		transition: background-color 0.15s ease, box-shadow 0.15s ease;
	}

	.hero-button:hover {
		background: var(--home-primary-hover);
		box-shadow: 0 8px 22px var(--home-cta-shadow-hover);
	}

	.hero-button:focus-visible,
	.guide-card:focus-visible,
	.text-link:focus-visible,
	.band-link:focus-visible {
		outline: 2px solid var(--home-focus);
		outline-offset: 3px;
	}

	.hero-note {
		margin: 0.8rem 0 0;
		font-size: 0.88rem;
		line-height: 1.55;
		color: var(--home-text-muted-strong);
	}

	.hero-ai-info {
		margin-top: 1rem;
		padding: 0.8rem 0.95rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 0.8rem;
		background: var(--home-card-bg);
	}

	.hero-ai-title {
		margin: 0;
		font-size: 0.86rem;
		font-weight: 700;
		color: var(--home-text-strong);
	}

	.hero-ai-text {
		margin: 0.3rem 0 0;
		font-size: 0.86rem;
		line-height: 1.55;
		color: var(--home-text-muted-strong);
	}

	.cta-micro-link {
		color: var(--home-link);
		text-decoration: underline;
		text-underline-offset: 3px;
		white-space: nowrap;
	}

	.hero-preview {
		display: none;
	}

	.pill {
		padding: 0.2rem 0.6rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 999px;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--home-text-cool);
	}

	/* ── Bandet under heron ── */
	.home-band {
		padding: 1.1rem 1.25rem;
		border-block: 1px solid var(--home-card-border-strong);
		background: var(--home-section-bg-soft);
	}

	.band-inner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1.5rem;
	}

	.band-inner p {
		margin: 0;
		font-size: 0.95rem;
		line-height: 1.55;
		color: var(--home-text-soft);
	}

	.band-link,
	.text-link {
		color: var(--home-link);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	/* ── Sektionsrubriker: centrerade i alla sektioner ── */
	.section-head {
		max-width: 44rem;
		margin: 0 auto;
		text-align: center;
	}

	.section-head p {
		margin: 0.7rem 0 0;
		line-height: 1.6;
		color: var(--home-text-muted-strong);
	}

	.section-after {
		margin: 1.4rem 0 0;
		text-align: center;
	}

	.text-link {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 44px;
		font-family: var(--font-heading);
		font-weight: 650;
	}

	/* ── Tre steg ── */
	.step-cards {
		display: grid;
		gap: 0.9rem;
		margin: 2rem 0 0;
		padding: 0;
		list-style: none;
	}

	.step-card {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.45rem;
		padding: 1.3rem 1.1rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 1rem;
		background: var(--home-card-bg);
		text-align: center;
		color: var(--home-primary-text);
	}

	.step-number {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--home-text-muted-strong);
	}

	.step-card p {
		margin: 0;
		font-size: 0.92rem;
		line-height: 1.5;
		color: var(--home-text-muted-strong);
	}

	/* ── Utan och med konto ── */
	.compare {
		display: grid;
		gap: 1rem;
		margin-top: 2rem;
	}

	.compare-card {
		padding: 1.25rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 1.1rem;
		background: var(--home-card-bg);
	}

	.compare-card h3 {
		padding-bottom: 0.8rem;
		border-bottom: 1px solid var(--home-card-border-strong);
	}

	.compare-card ul {
		display: grid;
		gap: 0.7rem;
		margin: 0.9rem 0 0;
		padding: 0;
		list-style: none;
	}

	.compare-card li {
		position: relative;
		padding-left: 1rem;
		line-height: 1.55;
		color: var(--home-text-soft);
	}

	.compare-card li::before {
		content: '';
		position: absolute;
		left: 0;
		top: 0.65em;
		width: 0.3rem;
		height: 0.3rem;
		border-radius: 50%;
		background: var(--home-primary-text);
	}

	/* ── Guider ── */
	.guide-cards {
		display: grid;
		gap: 0.9rem;
		margin: 2rem 0 0;
		padding: 0;
		list-style: none;
	}

	.guide-card {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		height: 100%;
		padding: 1.3rem 1.25rem;
		border-radius: 1rem;
		color: var(--home-text-inverted);
		text-decoration: none;
	}

	.guide-blue { background: var(--home-guide-blue); }
	.guide-green { background: var(--home-guide-green); }
	.guide-violet { background: var(--home-guide-violet); }

	.guide-label {
		margin-top: 0.4rem;
		font-size: 0.8rem;
		color: var(--home-text-soft);
	}

	.guide-title {
		font-family: var(--font-heading);
		font-size: 1.15rem;
		font-weight: 750;
	}

	.guide-text {
		font-size: 0.95rem;
		color: var(--home-text-soft);
	}

	.guide-arrow {
		margin-top: 0.4rem;
		font-size: 1.1rem;
	}

	.guide-card:hover .guide-title {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	/* ── Trygghet ── */
	.trust-cards {
		display: grid;
		gap: 1rem;
		margin-top: 2rem;
	}

	.trust-card {
		padding: 1.25rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 1.1rem;
		background: var(--home-card-bg);
	}

	.trust-card p {
		margin: 0.6rem 0 0;
		line-height: 1.6;
		color: var(--home-text-soft);
	}

	.trust-card a:not(.text-link) {
		color: var(--home-text-cool);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.trust-card .text-link {
		margin-top: 0.4rem;
	}

	/* ── Avslutande CTA ── */
	.closing-actions {
		display: flex;
		justify-content: center;
		margin-top: 1.6rem;
	}

	.closing-button {
		min-width: 14rem;
	}

	/* ── Responsivt ── */
	@media (min-width: 480px) {
		.hero-actions {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 720px) {
		.step-cards,
		.guide-cards {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}

		.compare,
		.trust-cards {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 900px) {
		.hero-grid {
			grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
			gap: clamp(2rem, 5vw, 5rem);
		}

		.hero-actions {
			max-width: 30rem;
		}

		.hero-preview {
			display: flex;
			flex-direction: column;
			gap: 0.9rem;
			padding: 1.4rem;
			border: 1px solid var(--home-card-border-strong);
			border-radius: 1.2rem;
			background: var(--home-card-bg);
			color: var(--home-text-soft);
		}

		.hero-preview-head {
			display: flex;
			align-items: center;
			justify-content: space-between;
			padding-bottom: 0.9rem;
			border-bottom: 1px solid var(--home-card-border-strong);
		}

		.hero-preview-title {
			display: inline-flex;
			align-items: center;
			gap: 0.5rem;
			font-family: var(--font-heading);
			font-weight: 750;
			color: var(--home-text-strong);
		}

		.hero-preview-bar {
			display: flex;
			justify-content: space-between;
			font-size: 0.86rem;
			color: var(--home-text-muted-strong);
		}

		.hero-preview-text {
			margin: 0;
			padding: 1.1rem 1.2rem;
			border-radius: 0.9rem;
			background: var(--home-dark-bg);
			font-size: 1.05rem;
			line-height: 1.6;
			color: var(--home-text-inverted);
		}

		.hero-preview-foot {
			margin: 0;
			font-size: 0.84rem;
			line-height: 1.55;
			color: var(--home-text-muted-strong);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.hero-button {
			transition: none;
		}
	}

	/* Startsidan 2.1: enbart gästens första skärm. Tonerna och typsnitten
	   kommer från 2.0; skymningen byggs med CSS utan bildhämtning. */
	.home-hero--guest {
		background:
			radial-gradient(ellipse at 74% 32%, rgba(119, 160, 191, 0.24), transparent 44%),
			linear-gradient(180deg, #10243b 0%, #1b3853 63%, #0e1b2b 100%);
	}

	.home-hero--guest .hero-grid {
		gap: clamp(2.5rem, 5vw, 5rem);
	}

	.home-hero--guest .hero-copy {
		max-width: 43rem;
	}

	.home-hero--guest .hero-kicker {
		font-size: 0.88rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}

	.home-hero--guest h1 {
		max-width: 13ch;
		font-size: clamp(2.55rem, 5.2vw, 4.65rem);
		line-height: 1.04;
	}

	.home-hero--guest .lead {
		max-width: 37rem;
		font-size: clamp(1.05rem, 1.8vw, 1.22rem);
	}

	.home-hero--guest .hero-actions {
		max-width: 31rem;
	}

	.home-hero--guest .hero-button-primary {
		background: var(--home-primary-text);
		color: var(--home-dark-bg);
	}

	.home-hero--guest .hero-button-primary:hover {
		background: #9acaf1;
	}

	.home-hero--guest .hero-button-secondary {
		border: 1px solid var(--home-link);
		background: rgba(14, 24, 38, 0.36);
		color: var(--home-text-inverted);
		box-shadow: none;
	}

	.home-hero--guest .hero-button-secondary:hover {
		background: rgba(147, 197, 253, 0.16);
	}

	.hero-identity {
		margin: 1.1rem 0 0;
		font-size: 0.96rem;
		font-weight: 600;
		color: var(--home-text-strong);
	}

	.swedish-flag {
		display: inline-block;
		width: 1.3rem;
		height: 0.82rem;
		margin-right: 0.25rem;
		border-radius: 0.1rem;
		background:
			linear-gradient(to right, transparent 31%, #fecc00 31% 43%, transparent 43%),
			linear-gradient(to bottom, transparent 42%, #fecc00 42% 59%, transparent 59%),
			#006aa7;
		vertical-align: -0.07rem;
	}

	.home-hero--guest .hero-note {
		margin-top: 0.4rem;
	}

	.home-hero--guest .hero-preview {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
		width: min(100%, 34rem);
		margin: 0 auto 0.65rem;
		padding: clamp(0.9rem, 2.5vw, 1.45rem);
		border: 10px solid #142b43;
		border-radius: 1.3rem;
		background: linear-gradient(155deg, #e4edf5, #b9cee0);
		box-shadow: 0 26px 50px rgba(4, 12, 24, 0.36);
		color: #19314b;
	}

	.home-hero--guest .hero-preview-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding-bottom: 0.8rem;
		border-bottom: 1px solid rgba(25, 49, 75, 0.25);
	}

	.home-hero--guest .hero-preview-title {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-family: var(--font-heading);
		font-weight: 750;
		color: #19314b;
	}

	.home-hero--guest .pill {
		border-color: rgba(25, 49, 75, 0.38);
		color: #19314b;
	}

	.home-hero--guest .hero-preview-bar {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		font-size: 0.84rem;
		color: #29445f;
	}

	.home-hero--guest .hero-preview-text {
		margin: 0;
		padding: 1.15rem;
		border-radius: 0.8rem;
		background: rgba(255, 255, 255, 0.74);
		color: #19314b;
		font-size: 1.05rem;
		line-height: 1.6;
	}

	.home-hero--guest .hero-preview-foot {
		margin: 0;
		font-size: 0.78rem;
		line-height: 1.5;
		color: #29445f;
	}

	.home-values {
		padding: 1.5rem 1.25rem 2.5rem;
		border-top: 1px solid rgba(147, 197, 253, 0.24);
		background: linear-gradient(180deg, #0e1b2b, var(--home-section-bg-soft));
	}

	.home-values-list {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.65rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.home-values-list li {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.35rem;
		padding: 0.9rem 0.45rem;
		text-align: center;
	}

	.home-values-list :global(svg) {
		box-sizing: content-box;
		padding: 0.8rem;
		border-radius: 50%;
		background: rgba(147, 197, 253, 0.13);
		color: var(--home-link);
	}

	.home-values-list h2 {
		margin: 0.35rem 0 0;
		font-size: clamp(0.94rem, 3vw, 1.08rem);
		line-height: 1.24;
	}

	.home-values-list p {
		margin: 0;
		font-size: 0.9rem;
		line-height: 1.45;
		color: var(--home-text-muted-strong);
	}

	@media (max-width: 359px) {
		.home-hero--guest .hero-preview-head { align-items: flex-start; flex-direction: column; }
	}

	@media (min-width: 900px) {
		.home-hero--guest { padding-block: clamp(4rem, 7vw, 6.5rem); }
		.home-values-list { grid-template-columns: repeat(4, minmax(0, 1fr)); }
		.home-values-list li + li { border-left: 1px solid rgba(147, 197, 253, 0.22); }
	}

	/* ── Dark mode: basen är redan mörk, fördjupa bara något ── */
	:global(.dark) .home-hero:not(.home-hero--guest) { background: var(--home-dark-bg); }
	:global(.dark) .home-section { background: var(--home-dark-bg); }
	:global(.dark) .section-alt { background: var(--home-dark-bg-soft); }
	:global(.dark) .section-behind { background: var(--home-dark-bg-important); }
</style>
