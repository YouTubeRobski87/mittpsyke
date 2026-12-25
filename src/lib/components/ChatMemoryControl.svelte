<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { supabase } from '$lib/supabase';

	let { ownerId }: { ownerId: string } = $props();
	let stopped = $state(false);
	let confirming = $state(false);
	let busy = $state(true);
	let error = $state('');
	let message = $state('Kontrollerar AI-minnet…');
	let cancel = $state<HTMLButtonElement>();
	let start = $state<HTMLButtonElement>();
	let result: HTMLParagraphElement;

	onMount(() => { void checkStatus(); });

	async function checkStatus() {
		try {
			const { data, error: failure } = await supabase.rpc('chat_memory_stopped');
			const { data: auth } = await supabase.auth.getSession();
			if (failure || typeof data !== 'boolean' || auth.session?.user.id !== ownerId) throw new Error();
			stopped = data;
		} catch {
			error = 'Vi kunde inte kontrollera AI-minnet. Du kan ändå försöka radera det.';
		} finally {
			busy = false;
			message = '';
		}
	}

	async function confirm(open: boolean) {
		if (busy) return;
		error = '';
		confirming = open;
		await tick();
		(open ? cancel : start)?.focus();
	}

	async function forget() {
		if (busy || !confirming || stopped) return;
		busy = true;
		error = '';
		message = 'Raderar AI-minnet…';
		try {
			const { data, error: failure } = await supabase.rpc('forget_chat_memory', { expected_owner: ownerId });
			if (failure || data !== true) throw new Error();
			stopped = true;
			confirming = false;
			message = 'Klart. Ditt AI-minne är tomt.';
		} catch {
			message = '';
			error = 'Vi kunde inte bekräfta raderingen. Kontrollera att du är inloggad på rätt konto och försök igen.';
		} finally {
			busy = false;
			await tick();
			(stopped ? result : cancel)?.focus();
		}
	}
</script>

<div class="memory">
	<h3>AI-minne</h3>
	<p>Chatten kan spara upp till tio korta teman från dina samtal som stöd i nya chattar.</p>
	<p>Din chatthistorik, dagbok, dina reflektioner och övriga uppgifter finns kvar när du raderar minnet.
		Chatten kan fortfarande använda meddelanden i det öppna samtalet. Ett AI-anrop som redan skickats kan fortfarande slutföras.</p>
	<p role="status" tabindex="-1" bind:this={result}>{message}</p>
	{#if error}<p role="alert">{error}</p>{/if}
	{#if stopped}
		<p>AI-minnet är avstängt. Inga nya teman sparas för det här kontot.</p>
	{:else}
		<p id="memory-effect">När du raderar minnet slutar vi även att spara nya teman för kontot.
			Vi sparar bara ditt val för AI-minnet. Det går inte att slå på minnet igen här.</p>
		{#if confirming}
			<fieldset disabled={busy}>
				<legend>Vill du radera AI-minnet och stänga av det? Det går inte att ångra.</legend>
				<button type="button" bind:this={cancel} onclick={() => confirm(false)}
					onkeydown={(e) => { if (e.key === 'Escape') void confirm(false); }}>Avbryt</button>
				<button type="button" aria-describedby="memory-effect" onclick={forget}
					onkeydown={(e) => { if (e.key === 'Escape') void confirm(false); }}>Ja, radera och stäng av</button>
			</fieldset>
		{:else}
			<button type="button" disabled={busy} bind:this={start} aria-describedby="memory-effect"
				onclick={() => confirm(true)}>Radera AI-minnet</button>
		{/if}
	{/if}
</div>

<style>
	.memory { margin-block: 1rem 2rem; line-height: 1.6; overflow-wrap: anywhere; }
	p:not(:empty) { margin-block: .75rem; }
	fieldset { min-width: 0; border: 0; padding: 0; }
	button { min-height: 44px; max-width: 100%; margin: .5rem .5rem 0 0; padding: .6rem 1rem;
		border: 1px solid currentColor; border-radius: var(--radius-input); font-family: var(--font-heading);
		background: var(--theme-bg, hsl(var(--surface-soft))); color: inherit; cursor: pointer; }
	:focus-visible { outline: 3px solid currentColor; outline-offset: 3px; }
</style>
