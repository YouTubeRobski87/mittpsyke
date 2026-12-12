<script lang="ts">
	import {
		ArrowRight,
		Feather,
		MessageCircle,
		MoonStar,
		Newspaper,
		PenLine,
		Sparkles,
		TrendingUp
	} from 'lucide-svelte';
	import CompanionAvatar from '$lib/components/CompanionAvatar.svelte';
	import { MIN_PERIOD_SUMMARY_ENTRIES } from '$lib/progress-period-summary';
	import { progressHref, DEFAULT_PROGRESS_PERIOD } from '$lib/progress-url';

	let {
		overview
	}: {
		overview: {
			displayName: string | null;
			entryCount: number | null;
			/** Månadens ord, om något är publicerat. */
			monthlyWord?: string | null;
		};
	} = $props();

	const hasEntries = $derived((overview.entryCount ?? 0) > 0);
	const greeting = $derived(
		overview.displayName ? `Välkommen tillbaka, ${overview.displayName}` : 'Välkommen tillbaka'
	);
	const primaryLabel = $derived(overview.entryCount === 0 ? 'Skriv din första rad' : 'Skriv en stund');
	// Vägen tillbaka till "Det du har skrivit" i Framsteg. Raden räknar inte
	// och kräver inget: den säger vad som finns, eller vad som blir möjligt.
	// Gränsen är densamma som för texten i Framsteg, som själv säger till om
	// underlaget ändå inte räcker (t.ex. anteckningar utan text).
	const writtenHref = progressHref('insights', DEFAULT_PROGRESS_PERIOD);
	const canReadWritten = $derived((overview.entryCount ?? 0) >= MIN_PERIOD_SUMMARY_ENTRIES);
	const signal = $derived(
		hasEntries
			? 'I Återblick kan du med tiden se vilka teman som återkommer i dina anteckningar.'
			: 'Det finns inget att hålla igång. Kom tillbaka när du vill.'
	);
</script>

<section class="signed-home" aria-labelledby="signed-home-title">
	<div class="signed-home-inner">
		<section class="returning" aria-labelledby="signed-home-title">
			<div class="returning-copy">
				<p class="eyebrow">Mitt Hem</p>
				<h1 id="signed-home-title">{greeting}</h1>
				<p class="returning-lead">
					{#if overview.entryCount === 0}
						Din dagbok börjar med det du vill skriva. Några ord räcker.
					{:else}
						Skriv något nytt eller läs en anteckning i din egen takt.
					{/if}
				</p>
				<div class="diary-actions">
					<a class="primary-action" href="/dagbok/checkin#skriv-sjalv">
						<PenLine size={18} aria-hidden="true" />
						{primaryLabel}
						<ArrowRight size={18} aria-hidden="true" />
					</a>
					{#if hasEntries}
						<a class="signal-link" href="/dagbok/checkin#senaste-inlagg">Läs dina anteckningar</a>
					{:else if overview.entryCount === null}
						<a class="signal-link" href="/dagbok/checkin">Öppna dagboken</a>
					{/if}
				</div>
			</div>

			<aside class="companion-note" aria-label="Balder, din följeslagare">
				<CompanionAvatar size="xl" decorative />
				<div>
					<p>Balder, din följeslagare.</p>
					<span>En lugn närvaro i Mitt Hem och Kvällstugan, utan krav på prestation.</span>
				</div>
			</aside>
		</section>

		<p class="personal-signal">
			<Sparkles size={16} aria-hidden="true" />
			{#if overview.entryCount === null}
				<span>Just nu går det inte att se hur många anteckningar du har.</span>
			{:else if canReadWritten}
				<span>
					Vill du se vad som återkommer?
					<a class="signal-link" href={writtenHref}>Utforska din återblick</a>
				</span>
			{:else}
				<span>{signal}</span>
			{/if}
		</p>

		<section class="places" aria-labelledby="places-title">
			<div class="section-heading">
				<h2 id="places-title">Dina platser</h2>
			</div>

			<div class="places-layout">
				<a class="home-place" href="/framsteg">
					<img
						src="/images/scenes/progress-cabin-lakeside-afternoon-800.webp"
						alt=""
						width="800"
						height="450"
						loading="lazy"
						decoding="async"
					/>
					<span class="home-place-shade" aria-hidden="true"></span>
					<span class="place-copy">
						<span class="place-icon"><TrendingUp size={20} aria-hidden="true" /></span>
						<span>
							<strong>Återblick</strong>
							<small>Se vad som återkommer i det du skrivit, över tid.</small>
						</span>
						<ArrowRight size={20} aria-hidden="true" />
					</span>
				</a>

				<div class="other-places">
					<div class="route-grid" aria-label="Fler platser i MittPsyke">
						<a href="/dashboard/kvallsstugan">
							<MoonStar size={19} aria-hidden="true" />
							<span><strong>Kvällstugan</strong><small>Stäm av kvällen och lägg undan det du inte behöver bära vidare just nu.</small></span>
						</a>
						<a href="/chat">
							<MessageCircle size={19} aria-hidden="true" />
							<span><strong>Chatta med AI</strong><small>Prata en stund när det hjälper att sortera.</small></span>
						</a>
						<a href="/blogg">
							<Newspaper size={19} aria-hidden="true" />
							<span><strong>Artiklar</strong><small>Ord och perspektiv när du hellre vill läsa.</small></span>
						</a>
						<!-- Månadens ord fanns bara i sidfoten. Här blir det ett stilla fjärde
						     kort: ordet och en fråga att stanna vid, utan krav på att svara. -->
						{#if overview.monthlyWord}
							<a href="/manadens-ord">
								<Feather size={19} aria-hidden="true" />
								<span><strong>Månadens ord</strong><small>{overview.monthlyWord}. Några rader och en fråga att stanna vid, om du vill.</small></span>
							</a>
						{/if}
					</div>
				</div>
			</div>
		</section>
	</div>
</section>

<style>
	.signed-home {
		min-height: calc(100vh - 8rem);
		padding: clamp(1.1rem, 3vw, 2.5rem) 1rem clamp(2.5rem, 6vw, 5rem);
		background:
			radial-gradient(circle at 85% 0%, var(--dashboard-bg-accent), transparent 31rem),
			linear-gradient(180deg, var(--dashboard-bg-start), var(--dashboard-bg-end));
		color: var(--color-dashboard-text);
	}

	.signed-home-inner {
		width: min(var(--portal-max), 100%);
		margin: 0 auto;
	}

	.returning {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: clamp(1.5rem, 5vw, 4rem);
		align-items: center;
		padding: clamp(1.5rem, 4vw, 3rem);
		border: 1px solid var(--color-dashboard-border);
		border-radius: clamp(1.4rem, 3vw, 2rem);
		background: var(--color-dashboard-surface);
		box-shadow: 0 16px 40px var(--shadow-color);
	}

	.eyebrow {
		margin: 0 0 0.45rem;
		font-family: var(--font-heading);
		font-size: 0.76rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--color-dashboard-text-muted);
	}

	h1,
	h2,
	p {
		margin-top: 0;
	}

	h1 {
		max-width: 16ch;
		overflow-wrap: anywhere;
		margin-bottom: 0;
		font-size: clamp(2rem, 5vw, 3.45rem);
		color: var(--color-dashboard-text);
	}

	.returning-lead {
		max-width: 43ch;
		margin: 0.8rem 0 0;
		color: var(--color-dashboard-text-muted);
	}

	.diary-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem 1.25rem;
		margin-top: 1.1rem;
	}

	.diary-actions .signal-link {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}

	.primary-action {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 46px;
		padding: 0.72rem 1rem;
		border-radius: var(--radius-pill);
		background: var(--color-primary);
		color: white;
		font-family: var(--font-heading);
		font-weight: 700;
		box-shadow: 0 8px 18px rgba(var(--primary-rgb), 0.18);
		transition: transform 150ms ease, box-shadow 150ms ease;
	}

	.primary-action :global(svg:last-child) {
		margin-left: 0.1rem;
	}

	.primary-action:hover,
	.primary-action:focus-visible {
		transform: translateY(-1px);
		box-shadow: 0 10px 22px rgba(var(--primary-rgb), 0.26);
	}

	.primary-action:focus-visible {
		outline: 3px solid rgba(var(--primary-rgb), 0.34);
		outline-offset: 2px;
	}

	.companion-note {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		max-width: 17rem;
		padding: 0.85rem 1rem;
		border-radius: 1.25rem;
		background: color-mix(in srgb, var(--color-dashboard-surface-strong) 82%, transparent);
		color: var(--color-dashboard-text);
	}

	.companion-note :global(.companion-avatar) {
		flex: 0 0 auto;
		--companion-avatar-size: 5rem;
	}

	.companion-note p {
		margin-bottom: 0.1rem;
		font-family: var(--font-heading);
		font-weight: 650;
	}

	.companion-note span {
		font-size: 0.84rem;
		line-height: 1.45;
		color: var(--color-dashboard-text-muted);
	}

	.personal-signal {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		margin: 1.1rem 0 0;
		padding-left: 0.2rem;
		font-size: 0.92rem;
		color: var(--color-dashboard-text-muted);
	}

	.signal-link {
		color: var(--color-dashboard-text);
		font-weight: 650;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.signal-link:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 2px;
		border-radius: 0.25rem;
	}

	.personal-signal :global(svg) {
		flex: 0 0 auto;
		margin-top: 0.2em;
		color: var(--color-primary);
	}

	.places {
		margin-top: clamp(2.2rem, 6vw, 4.5rem);
	}

	.section-heading h2 {
		margin-bottom: 0;
		font-size: clamp(1.55rem, 3vw, 2.25rem);
		color: var(--color-dashboard-text);
	}

	.places-layout {
		display: grid;
		grid-template-columns: minmax(16rem, 0.86fr) minmax(0, 1.14fr);
		gap: 1rem;
		margin-top: 1.15rem;
	}

	.home-place,
	.route-grid a {
		position: relative;
		min-width: 0;
		overflow: hidden;
		border: 1px solid var(--color-dashboard-border);
		border-radius: 1.25rem;
		background: var(--color-dashboard-surface);
		transition: transform 150ms ease, border-color 150ms ease, background 150ms ease;
	}

	.home-place {
		display: grid;
		min-height: 23rem;
		isolation: isolate;
		color: white;
	}

	.home-place img {
		position: absolute;
		inset: 0;
		z-index: -2;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 35% center;
	}

	.home-place-shade {
		position: absolute;
		inset: 0;
		z-index: -1;
		background: linear-gradient(180deg, transparent 25%, rgb(10 20 33 / 0.88) 100%);
	}

	.place-copy {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: 0.75rem;
		align-items: end;
		align-self: end;
		padding: 1.2rem;
	}

	.place-copy strong,
	.route-grid strong {
		display: block;
		font-family: var(--font-heading);
		font-size: 1rem;
		font-weight: 700;
	}

	.place-copy small,
	.route-grid small {
		display: block;
		margin-top: 0.15rem;
		font-size: 0.84rem;
		line-height: 1.45;
		color: inherit;
		opacity: 0.82;
	}

	.place-icon {
		display: grid;
		width: 2.35rem;
		height: 2.35rem;
		place-items: center;
		border: 1px solid rgb(255 255 255 / 0.2);
		border-radius: 0.8rem;
		background: rgb(255 255 255 / 0.12);
	}

	.other-places {
		display: grid;
		gap: 1rem;
	}

	.route-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1rem;
	}

	.route-grid a {
		display: flex;
		align-items: flex-start;
		gap: 0.7rem;
		min-height: 8.45rem;
		padding: 1rem;
		color: var(--color-dashboard-text);
	}

	.route-grid :global(svg) {
		flex: 0 0 auto;
		margin-top: 0.15rem;
		color: var(--color-primary);
	}

	.home-place:hover,
	.home-place:focus-visible,
	.route-grid a:hover,
	.route-grid a:focus-visible {
		border-color: var(--primary-border-soft);
		background-color: color-mix(in srgb, var(--color-dashboard-surface-strong) 88%, var(--primary) 12%);
		transform: translateY(-2px);
	}

	.home-place:hover,
	.home-place:focus-visible {
		background-color: transparent;
	}

	@media (max-width: 760px) {
		.returning,
		.places-layout {
			grid-template-columns: minmax(0, 1fr);
		}

		.returning {
			gap: 1.25rem;
		}

		.companion-note {
			max-width: none;
		}

		.home-place {
			min-height: 17rem;
		}
	}

	@media (max-width: 430px) {
		.signed-home {
			padding-inline: 0.75rem;
		}

		.returning {
			padding: 1.2rem;
		}

		.route-grid {
			grid-template-columns: minmax(0, 1fr);
		}

		.route-grid a {
			min-height: auto;
		}

		.companion-note :global(.companion-avatar) {
			--companion-avatar-size: 4rem;
		}
	}

	@media (max-width: 320px) {
		.primary-action {
			width: 100%;
			justify-content: center;
		}

		.companion-note {
			align-items: flex-start;
			padding: 0.75rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.primary-action,
		.home-place,
		.route-grid a {
			transition: none;
			transform: none !important;
		}
	}
</style>
