<script lang="ts">
	import { LifeBuoy, X } from 'lucide-svelte';
	import { CRISIS_CONTACTS } from '$lib/crisis-contacts';

	// Akut hjälp i headern. Innehållet är statiskt och fungerar utan AI,
	// inloggning och externa anrop. Den inbyggda <dialog> med showModal() ger
	// fokusfälla, Escape-stängning och att fokus återgår till knappen.
	// Inga öppningar loggas eller spåras.
	let dialogRef = $state<HTMLDialogElement | null>(null);

	// Knappen är en länk till den statiska reservsidan /akut (static/akut.html).
	// Utan JavaScript, eller om panelen inte går att öppna, leder den dit. Med
	// JavaScript öppnas panelen i stället. Ctrl-, cmd-, shift- och mittenklick
	// lämnas åt webbläsaren så att sidan kan öppnas i en ny flik.
	function open(event: MouseEvent) {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		if (!dialogRef || typeof dialogRef.showModal !== 'function') return;
		event.preventDefault();
		dialogRef.showModal();
	}

	function close() {
		dialogRef?.close();
	}

	function closeOnBackdrop(event: MouseEvent) {
		// Klick utanför panelen (på bakgrunden) stänger, klick i panelen gör det inte.
		if (event.target === dialogRef) close();
	}
</script>

<a
	href="/akut"
	class="akut-button"
	aria-haspopup="dialog"
	aria-controls="akut-hjalp-panel"
	data-sveltekit-reload
	onclick={open}
>
	<LifeBuoy size={16} aria-hidden="true" />
	<span>Akut hjälp</span>
</a>

<dialog
	bind:this={dialogRef}
	id="akut-hjalp-panel"
	class="akut-panel"
	aria-labelledby="akut-hjalp-title"
	onclick={closeOnBackdrop}
>
	<div class="akut-panel__inner">
		<div class="akut-panel__head">
			<h2 id="akut-hjalp-title">Akut hjälp</h2>
			<button type="button" class="akut-panel__close" onclick={close} aria-label="Stäng akut hjälp">
				<X size={20} aria-hidden="true" />
			</button>
		</div>
		<p class="akut-panel__lead">MittPsyke är inte akuthjälp. Här når du människor som kan hjälpa dig nu.</p>
		<ul class="akut-panel__list" role="list">
			{#each CRISIS_CONTACTS as contact (contact.href)}
				<li>
					<a
						class="akut-panel__link"
						href={contact.href}
						target={contact.external ? '_blank' : undefined}
						rel={contact.external ? 'noopener noreferrer' : undefined}
					>
						<strong>{contact.label}</strong>
						<span>{contact.description}</span>
					</a>
				</li>
			{/each}
		</ul>
	</div>
</dialog>

<style>
	.akut-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		min-height: 44px;
		min-width: 44px;
		padding: 0 0.85rem;
		border-radius: 999px;
		border: 1px solid rgba(253, 186, 116, 0.55);
		background: rgba(253, 186, 116, 0.1);
		color: #fed7aa;
		font-size: 0.875rem;
		font-weight: 600;
		white-space: nowrap;
		cursor: pointer;
	}

	.akut-button:hover {
		background: rgba(253, 186, 116, 0.18);
	}

	.akut-button:focus-visible {
		outline: 2px solid #fed7aa;
		outline-offset: 2px;
	}

	.akut-panel {
		width: min(28rem, calc(100vw - 2rem));
		max-height: calc(100dvh - 2rem);
		margin: auto;
		padding: 0;
		border: 1px solid hsl(var(--border));
		border-radius: var(--radius-card);
		background: hsl(var(--surface));
		color: hsl(var(--foreground));
	}

	.akut-panel::backdrop {
		background: rgba(5, 8, 14, 0.7);
	}

	.akut-panel__inner {
		display: grid;
		gap: 1rem;
		padding: 1.25rem;
	}

	.akut-panel__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	.akut-panel__head h2 {
		margin: 0;
		font-size: 1.25rem;
		font-weight: 600;
	}

	.akut-panel__close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border-radius: 999px;
		border: 1px solid hsl(var(--border));
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.akut-panel__close:focus-visible,
	.akut-panel__link:focus-visible {
		outline: 2px solid var(--primary-dark);
		outline-offset: 2px;
	}

	.akut-panel__lead {
		margin: 0;
		line-height: 1.6;
	}

	.akut-panel__list {
		display: grid;
		gap: 0.6rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.akut-panel__link {
		display: grid;
		gap: 0.15rem;
		min-height: 44px;
		padding: 0.8rem 0.95rem;
		border-radius: 12px;
		background: hsl(var(--surface-soft));
		color: inherit;
		text-decoration: none;
	}

	.akut-panel__link strong {
		font-size: 1rem;
	}

	.akut-panel__link span {
		color: hsl(var(--foreground) / 0.82);
		font-size: 0.9rem;
		line-height: 1.5;
	}
</style>
