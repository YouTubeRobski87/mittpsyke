<script lang="ts">
	import { enhance } from '$app/forms';
	import SEO from '$lib/components/SEO.svelte';
	import { CONTACT_FORM_EMAIL } from '$lib/contact';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form?: ActionData } = $props();
	let pending = $state(false);
</script>

<SEO canonical="https://mittpsyke.se/kontakt" />

<svelte:head>
	<title>Kontakta MittPsyke</title>
	<meta name="description" content="Skicka en fråga om MittPsyke eller rapportera ett tekniskt problem." />
	<meta name="referrer" content="same-origin" />
</svelte:head>

<div class="contact-shell">
	<h1>Kontakta MittPsyke</h1>
	<p>Har du en fråga om tjänsten eller vill du berätta om ett tekniskt problem? Skriv till oss här. Du behöver inget konto.</p>

	{#if form?.sent}
		<div class="contact-card" role="status">
			<h2>Tack, meddelandet är skickat</h2>
			<p>Om du får ett svar skickas det till e-postadressen du angav.</p>
		</div>
	{:else if data.available}
		<form class="contact-card" method="POST" use:enhance={() => {
			pending = true;
			return async ({ update }) => {
				try { await update({ reset: false }); }
				finally { pending = false; }
			};
		}}>
			{#if form?.notice}<p role="alert">{form.notice}</p>{/if}
			<div class="contact-field">
				<label for="contact-email">Din e-postadress</label>
				<input id="contact-email" name="email" type="email" autocomplete="email" required maxlength="254"
					value={form?.values?.email ?? ''} aria-invalid={Boolean(form?.fieldErrors?.email)}
					aria-describedby={form?.fieldErrors?.email ? 'contact-email-error' : undefined} />
				{#if form?.fieldErrors?.email}<p id="contact-email-error">{form.fieldErrors.email}</p>{/if}
			</div>
			<div class="contact-field">
				<label for="contact-message">Meddelande</label>
				<textarea id="contact-message" name="message" rows="6" required maxlength="2000"
					value={form?.values?.message ?? ''} aria-invalid={Boolean(form?.fieldErrors?.message)}
					aria-describedby={form?.fieldErrors?.message ? 'contact-message-error contact-privacy' : 'contact-privacy'}></textarea>
				{#if form?.fieldErrors?.message}<p id="contact-message-error">{form.fieldErrors.message}</p>{/if}
			</div>
			<div hidden><label for="contact-website">Lämna tomt</label><input id="contact-website" name="website" tabindex="-1" autocomplete="off" /></div>
			<p id="contact-privacy">Skriv inte personnummer, hälsouppgifter eller dagbokstext. Din e-postadress och ditt meddelande skickas till vår support via e-post så att vi kan hantera din fråga. Läs vår <a href="/integritet">integritetspolicy</a>.</p>
			<button type="submit" disabled={pending}>{pending ? 'Skickar…' : 'Skicka meddelande'}</button>
		</form>
	{:else}
		<div class="contact-card" role="status">
			<h2>Formuläret är inte tillgängligt just nu</h2>
			<p>Du kan skriva till <strong>{CONTACT_FORM_EMAIL}</strong>.</p>
		</div>
	{/if}

	{#if data.available && !form?.sent}
		<p>Du kan också mejla <strong>{CONTACT_FORM_EMAIL}</strong>.</p>
	{/if}
	<p class="contact-help">Formuläret är inte för akut hjälp. Vid akut fara, ring <a href="tel:112">112</a>. För annat stöd, se <a href="https://stodlinjer.se">Stödlinjer.se</a>.</p>
</div>

<style>
	.contact-shell {
		display: grid;
		gap: 1rem;
		max-width: 42rem;
		margin: 0 auto;
		padding: clamp(1.5rem, 5vw, 3rem) 1rem 2rem;
		line-height: 1.65;
		overflow-wrap: anywhere;
	}
	h1, h2, p { margin: 0; }
	h1, h2 { font-family: var(--font-heading); font-weight: 750; line-height: 1.2; }
	h1 { font-size: clamp(1.75rem, 5vw, 2.4rem); }
	h2 { font-size: 1.2rem; }
	.contact-card {
		display: grid;
		gap: 1rem;
		padding: clamp(1rem, 4vw, 1.5rem);
		border: 1px solid currentColor;
		border-color: color-mix(in srgb, currentColor 24%, transparent);
		border-radius: 1rem;
	}
	.contact-field { display: grid; gap: .35rem; min-width: 0; }
	label { font-weight: 650; }
	input, textarea {
		width: 100%; padding: .65rem .8rem; border: 1px solid currentColor;
		border-radius: .55rem; background: transparent; color: inherit; font: inherit;
	}
	textarea { resize: vertical; }
	a { text-decoration: underline; text-underline-offset: .15em; }
	button {
		justify-self: start; padding: .65rem 1rem; min-height: 44px;
		border-radius: .65rem; background: #26466f; color: #fff; font-weight: 650;
	}
	button:disabled { opacity: .7; cursor: wait; }
	:where(a, input, textarea, button):focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
	button:focus-visible { outline-color: #5b86b5; }
	.contact-help, #contact-privacy { font-size: .92rem; }
</style>
