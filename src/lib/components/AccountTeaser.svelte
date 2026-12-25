<script lang="ts">
	export let variant: 'dashboard' | 'progress' = 'dashboard';
	export let mode: 'standalone' | 'overlay' = 'standalone';

	const titleId = `account-teaser-title-${variant}`;
	const isOverlay = mode === 'overlay';
	const title =
		variant === 'progress'
			? 'Fortsätt härifrån och börja se din utveckling över tid.'
			: 'Skapa ett konto när du vill spara det du lämnar här.';
	const description =
		variant === 'progress'
			? 'Med ett konto kan du spara det du väljer och se vad som återkommer eller förändras när du kommer tillbaka.'
			: 'Då kan dina texter och din plats finnas kvar när du vill återvända.';
	const secondaryAction =
		isOverlay
			? { href: '/', label: 'Till startsidan' }
			: { href: '/login', label: 'Jag har redan konto' };
	const openLinks = [
		{
			href: '/chat',
			label: 'Chatta anonymt',
			description: 'Skriv några ord i lugn takt.'
		},
		{
			href: '/guider',
			label: 'Guider',
			description: 'Läs när du vill förstå mer.'
		},
		{
			href: '/ovningar',
			label: 'Verktyg',
			description: 'Hitta en enkel övning för stunden.'
		},
		{
			href: '/dagbok?action=new',
			label: 'Anonym dagbok',
			description: 'Skriv fritt utan konto här och nu.'
		}
	];
</script>

<section class="account-teaser" class:account-teaser--overlay={isOverlay} aria-labelledby={titleId}>
	<div class="teaser-copy">
		<p class="eyebrow">{variant === 'progress' ? 'När du vill spara' : 'När du vill spara platsen'}</p>
		<h2 id={titleId}>{title}</h2>
		<p>{description}</p>
	</div>

	<div class="account-actions" aria-label="Kontolänkar">
		<a class="primary-action" href="/register">Skapa konto</a>
		<a class="secondary-action" href={secondaryAction.href}>{secondaryAction.label}</a>
	</div>

	{#if !isOverlay}
		<nav class="open-links" aria-label="Öppna delar utan konto">
			{#each openLinks as link}
				<a href={link.href}>
					<strong>{link.label}</strong>
					<span>{link.description}</span>
				</a>
			{/each}
		</nav>
	{/if}
</section>

<style>
	.account-teaser {
		display: grid;
		gap: 1.1rem;
		padding: clamp(1.1rem, 2vw, 1.45rem);
		border-radius: 8px;
		/* Mörka ytor ur appens tokens. Kortet var byggt för ljust läge och blev
		   nästan oläsligt när texten följde det permanenta mörka temat. */
		border: 1px solid hsl(var(--border));
		background: hsl(var(--surface) / 0.9);
		box-shadow: 0 16px 38px rgba(0, 0, 0, 0.28);
		backdrop-filter: blur(18px);
		color: hsl(var(--foreground));
	}

	.account-teaser--overlay {
		gap: 0.85rem;
		max-width: min(28rem, 100%);
		padding: clamp(0.95rem, 2vw, 1.2rem);
		background: hsl(var(--surface) / 0.94);
		box-shadow: 0 18px 44px rgba(0, 0, 0, 0.34);
	}

	.teaser-copy {
		display: grid;
		gap: 0.45rem;
		max-width: 46rem;
	}

	.eyebrow {
		margin: 0;
		color: hsl(var(--muted-foreground));
		font-size: 0.78rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h2 {
		margin: 0;
		font-size: clamp(1.18rem, 2vw, 1.55rem);
		line-height: 1.25;
		letter-spacing: 0;
	}

	.account-teaser--overlay h2 {
		font-size: clamp(1rem, 1.45vw, 1.22rem);
	}

	p {
		margin: 0;
		color: hsl(var(--muted-foreground));
		line-height: 1.65;
	}

	.account-teaser--overlay p {
		font-size: 0.9rem;
		line-height: 1.55;
	}

	.account-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.7rem;
	}

	.primary-action,
	.secondary-action {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 2.55rem;
		padding: 0.65rem 1rem;
		border-radius: 8px;
		font-weight: 700;
		text-decoration: none;
	}

	.account-teaser--overlay .primary-action,
	.account-teaser--overlay .secondary-action {
		min-height: 2.25rem;
		padding: 0.5rem 0.78rem;
		font-size: 0.86rem;
	}

	.primary-action {
		background: #557c68;
		color: #fff;
		box-shadow: 0 10px 24px rgba(85, 124, 104, 0.16);
	}

	.secondary-action {
		border: 1px solid hsl(var(--border));
		background: hsl(var(--surface-soft));
		color: hsl(var(--foreground));
	}

	.open-links {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.65rem;
	}

	.open-links a {
		display: grid;
		gap: 0.25rem;
		min-height: 4.9rem;
		padding: 0.8rem;
		border-radius: 8px;
		border: 1px solid hsl(var(--border));
		background: hsl(var(--surface-soft) / 0.7);
		color: inherit;
		text-decoration: none;
	}

	.open-links strong {
		font-size: 0.92rem;
	}

	.open-links span {
		color: hsl(var(--muted-foreground));
		font-size: 0.82rem;
		line-height: 1.45;
	}

	@media (max-width: 760px) {
		.open-links {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 460px) {
		.account-actions,
		.open-links {
			grid-template-columns: 1fr;
		}

		.primary-action,
		.secondary-action {
			width: 100%;
		}
	}
</style>
