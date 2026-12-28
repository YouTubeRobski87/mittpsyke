<script lang="ts">
	// Startsidans fiktiva Återblick (startsidan 2.0). Visar samma två delar som
	// den riktiga Återblick visar: "Det som återkommer" (RecurringThemesCard) och
	// "Det som ofta fanns med under lättare dagar" (LighterDaysCard), med samma
	// påhittade siffror och citat som $lib/progress-example. Inga staplar, poäng
	// eller nyckeltal, eftersom produkten inte visar sådana. Statisk markup:
	// ingen AI och inga nätverksanrop.
	import { Leaf, MoonStar } from 'lucide-svelte';
	import {
		LIGHTER_DAYS_EXAMPLE,
		RECURRING_THEME_EXAMPLE,
		RECURRING_THEME_EXAMPLE_COUNT,
		RECURRING_THEME_EXAMPLE_OBSERVATION
	} from '$lib/progress-example';

	let { learnMoreHref }: { learnMoreHref: string } = $props();
</script>

<section class="retro" aria-labelledby="retro-title">
	<div class="retro-inner">
		<header class="retro-head">
			<p class="retro-kicker">Återblick</p>
			<h2 id="retro-title">Upptäck vad som återkommer.</h2>
			<p class="retro-lead">
				Se tillbaka på det du själv valt att spara. Mönster att reflektera över, inte medicinska
				slutsatser.
			</p>
		</header>

		<article class="retro-card" aria-labelledby="retro-card-title" data-testid="home-retrospect-demo">
			<header class="retro-card-head">
				<h3 id="retro-card-title">Din återblick</h3>
				<p class="retro-badge">Fiktivt exempel</p>
			</header>

			<div class="retro-grid">
				<div class="retro-block">
					<p class="retro-label">Det som återkommer</p>
					<h4 class="retro-theme">
						<MoonStar size={18} aria-hidden="true" />
						<span>{RECURRING_THEME_EXAMPLE.label}</span>
					</h4>
					<p class="retro-text">{RECURRING_THEME_EXAMPLE_COUNT}</p>
					<p class="retro-observation">{RECURRING_THEME_EXAMPLE_OBSERVATION}</p>
					<details class="retro-evidence">
						<summary>Visa underlaget</summary>
						<ul aria-label="Fiktiva dagbokscitat om sömn">
							{#each RECURRING_THEME_EXAMPLE.quotes as quote (quote.day)}
								<li>
									<strong>{quote.day}</strong>
									<blockquote>{quote.text}</blockquote>
								</li>
							{/each}
						</ul>
					</details>
				</div>

				<div class="retro-block">
					<p class="retro-label">Det som ofta fanns med under lättare dagar</p>
					<h4 class="retro-theme">
						<Leaf size={18} aria-hidden="true" />
						<span>{LIGHTER_DAYS_EXAMPLE.label}</span>
					</h4>
					<p class="retro-text">{LIGHTER_DAYS_EXAMPLE.note}</p>
					<p class="retro-observation">{LIGHTER_DAYS_EXAMPLE.comparison}</p>
					<details class="retro-evidence">
						<summary>Visa underlaget</summary>
						<ul aria-label="Fiktiva dagbokscitat om promenader">
							{#each LIGHTER_DAYS_EXAMPLE.quotes.slice(0, 2) as quote (quote.day)}
								<li>
									<strong>{quote.day} · humör {quote.mood} av 10</strong>
									<blockquote>{quote.text}</blockquote>
								</li>
							{/each}
						</ul>
					</details>
				</div>
			</div>

			<p class="retro-foot">
				Återblicken visar vad som fanns med, inte vad som orsakade måendet. Ett tema visas först när
				det funnits i minst 3 anteckningar under minst 2 olika veckor. Exemplet är påhittat.
			</p>
		</article>

		<p class="retro-after">
			Med konto kan du se din egen Återblick.
			<a href={learnMoreHref}>Läs mer om Återblick <span aria-hidden="true">→</span></a>
		</p>
	</div>
</section>

<style>
	.retro {
		padding: clamp(2.5rem, 7vw, 4.5rem) 1.25rem;
		background: var(--home-section-bg-soft);
		color: var(--home-text-soft);
	}

	.retro-inner {
		width: min(var(--home-content-max, 1280px), 100%);
		margin: 0 auto;
	}

	.retro-head {
		max-width: 40rem;
		margin: 0 auto;
		text-align: center;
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

	.retro-kicker {
		margin: 0 0 0.4rem;
		font-family: var(--font-heading);
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--home-text-muted-strong);
	}

	.retro-lead {
		margin: 0.7rem 0 0;
		line-height: 1.6;
		color: var(--home-text-muted-strong);
	}

	.retro-card {
		max-width: 58rem;
		margin: 2rem auto 0;
		padding: 1.25rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 1.1rem;
		background: var(--home-card-bg);
	}

	.retro-card-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding-bottom: 0.9rem;
		border-bottom: 1px solid var(--home-card-border-strong);
	}

	.retro-card h3 {
		margin: 0;
		font-family: var(--font-heading);
		font-size: 1.1rem;
		color: var(--home-text-strong);
	}

	.retro-badge {
		margin: 0;
		padding: 0.2rem 0.6rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 999px;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--home-text-cool);
	}

	.retro-grid {
		display: grid;
		gap: 0.9rem;
		margin-top: 1rem;
	}

	.retro-block {
		padding: 1rem 1.1rem;
		border-radius: 0.9rem;
		background: var(--home-dark-bg);
	}

	.retro-label {
		margin: 0;
		font-size: 0.82rem;
		color: var(--home-text-muted-strong);
	}

	.retro-theme {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		margin: 0.35rem 0 0;
		font-family: var(--font-heading);
		font-size: 1.15rem;
		color: var(--home-text-strong);
	}

	.retro-theme :global(svg) {
		color: var(--home-primary-text);
	}

	.retro-text {
		margin: 0.5rem 0 0;
		line-height: 1.55;
		color: var(--home-text-inverted);
	}

	.retro-observation {
		margin: 0.35rem 0 0;
		font-size: 0.9rem;
		line-height: 1.55;
		color: var(--home-text-muted-strong);
	}

	.retro-evidence {
		margin-top: 0.7rem;
	}

	.retro-evidence summary {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: var(--home-link);
		font-weight: 650;
		cursor: pointer;
	}

	.retro-evidence summary:focus-visible {
		outline: 2px solid var(--home-focus);
		outline-offset: 2px;
		border-radius: 0.3rem;
	}

	.retro-evidence ul {
		display: grid;
		gap: 0.5rem;
		margin: 0.3rem 0 0;
		padding: 0;
		list-style: none;
	}

	.retro-evidence strong {
		font-size: 0.8rem;
		color: var(--home-text-muted-strong);
	}

	.retro-evidence blockquote {
		margin: 0.15rem 0 0;
		font-style: italic;
		color: var(--home-text-soft);
	}

	.retro-foot {
		margin: 1rem 0 0;
		font-size: 0.86rem;
		line-height: 1.55;
		color: var(--home-text-muted-strong);
	}

	.retro-after {
		margin: 1.1rem 0 0;
		text-align: center;
		font-size: 0.92rem;
		color: var(--home-text-muted-strong);
	}

	.retro-after a {
		color: var(--home-link);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	@media (min-width: 720px) {
		.retro-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
