<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { supabase } from '$lib/supabase';
	import { hasHealthConsentInMetadata, SENSITIVE_CONSENT_HEADER, SENSITIVE_CONSENT_VERSION } from '$lib/consent';
	import { REFLECTION_LIMIT, type SavedReflection, type SummaryIdentity } from '$lib/summary-reflection';

	let { accountId, current }: { accountId: string; current?: SummaryIdentity } = $props();
	const endpoint = '/api/diary/insights/reflections';
	const dateTime = new Intl.DateTimeFormat('sv-SE', {
		dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Europe/Stockholm'
	});
	let items = $state<SavedReflection[]>([]);
	let selected = $state<SavedReflection | null>(null);
	let draft = $state('');
	let editing = $state(false);
	let confirming = $state(false);
	let open = $state(false);
	let more = $state(false);
	let message = $state('');
	let pending = $state<AbortController | null>(null);
	let input = $state<HTMLTextAreaElement>();
	let toggle = $state<HTMLButtonElement>();

	function clear() {
		pending?.abort();
		pending = null;
		items = [];
		selected = null;
		draft = message = '';
		editing = confirming = open = more = false;
	}

	onMount(() => {
		const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
			if (event === 'SIGNED_OUT' || session?.user.id !== accountId ||
				!hasHealthConsentInMetadata(session.user.user_metadata)) clear();
		});
		window.addEventListener('pagehide', clear);
		return () => {
			clear();
			subscription.unsubscribe();
			window.removeEventListener('pagehide', clear);
		};
	});

	async function send(method: 'GET' | 'POST' | 'PATCH' | 'DELETE') {
		if (pending) return;
		const controller = new AbortController();
		pending = controller;
		message = '';
		const content = draft.trim();
		const body = method === 'POST' ? { ...current, content }
			: method === 'PATCH' ? { summary_id: selected?.summary_id, content }
			: method === 'DELETE' ? { summary_id: selected?.summary_id } : undefined;
		try {
			const { data: { session } } = await supabase.auth.getSession();
			if (controller.signal.aborted) return;
			if (!session || session.user.id !== accountId || session.user.is_anonymous) {
				clear();
				return;
			}
			const response = await fetch(method === 'GET' ? endpoint + '?offset=' + items.length : endpoint, {
				method, signal: controller.signal, cache: 'no-store',
				headers: {
					Authorization: 'Bearer ' + session.access_token,
					[SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION,
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(body)
			});
			if (controller.signal.aborted) return;
			if (response.status === 401 || response.status === 403) {
				clear();
				message = 'Kontrollera din inloggning och ditt samtycke för hälsodata.';
				return;
			}
			if (!response.ok) throw new Error();
			const data = await response.json();
			if (controller.signal.aborted) return;
			if (method === 'GET') {
				items = [...items, ...data.items];
				more = data.more;
				open = true;
			} else {
				if (method === 'DELETE') {
					items = items.filter(item => item.summary_id !== selected?.summary_id);
					selected = null;
					message = 'Reflektionen är raderad.';
				} else {
					selected = data;
					items = items.map(item => item.summary_id === data.summary_id ? data : item);
					message = 'Reflektionen är sparad.';
				}
				editing = confirming = false;
				draft = '';
			}
		} catch {
			if (!controller.signal.aborted) message = method === 'GET'
				? 'Det gick inte att läsa reflektionerna. Försök igen.'
				: 'Ändringen kunde inte bekräftas. Kontrollera dina sparade reflektioner.';
		} finally {
			if (pending === controller) pending = null;
		}
	}

	async function edit() {
		draft = selected?.content ?? '';
		message = '';
		editing = true;
		await tick();
		input?.focus();
	}
</script>

<div class="reflections">
	{#if !current}
		<button class="auth-button" bind:this={toggle} disabled={!!pending} aria-expanded={open}
			onclick={() => open ? clear() : send('GET')}>
			{open ? 'Dölj sparade reflektioner' : 'Mina sparade reflektioner'}
		</button>
		{#if open && !selected}
			{#each items as item (item.summary_id)}
				<button class="auth-button entry" onclick={() => { selected = item; message = ''; }} disabled={!!pending}>
					Återblick {dateTime.format(new Date(item.generated_at))}
					<span>{item.first_date} – {item.last_date}</span>
				</button>
			{/each}
			{#if more}
				<button class="auth-button" disabled={!!pending} onclick={() => send('GET')}>Visa fler</button>
			{:else if !items.length}
				<p>Du har inga sparade reflektioner.</p>
			{/if}
		{/if}
	{/if}

	{#if current || selected}
		<h4 id="own-reflection">Min egen reflektion</h4>
		{#if !current && selected}
			<p>Återblick {dateTime.format(new Date(selected.generated_at))} · {selected.first_date} – {selected.last_date}</p>
		{/if}
		{#if !selected || editing}
			<p id="reflection-help">Frivilligt. Bara din egen text sparas med återblickens datum och tid. Den skickas inte till AI.</p>
			<textarea aria-labelledby="own-reflection" aria-describedby="reflection-help" bind:this={input}
				bind:value={draft} rows="4" maxlength={REFLECTION_LIMIT} placeholder="Skriv dina egna tankar här..."
				readonly={!!pending} autocomplete="off" spellcheck="false"></textarea>
			<div class="actions">
				<button class="auth-button primary" disabled={!!pending || !draft.trim()}
					onclick={() => send(selected ? 'PATCH' : 'POST')}>Spara reflektion</button>
				{#if editing}
					<button class="auth-button" disabled={!!pending} onclick={() => { editing = false; draft = message = ''; }}>Avbryt</button>
				{/if}
			</div>
		{:else}
			<p class="text">{selected.content}</p>
			{#if confirming}
				<p>Vill du radera reflektionen? Det går inte att ångra.</p>
				<div class="actions">
					<button class="auth-button" disabled={!!pending} onclick={() => confirming = false}>Avbryt</button>
					<button class="auth-button" disabled={!!pending} onclick={() => send('DELETE')}>Ja, radera</button>
				</div>
			{:else}
				<div class="actions">
					<button class="auth-button" onclick={edit}>Redigera</button>
					<button class="auth-button" onclick={() => { confirming = true; message = ''; }}>Radera</button>
					{#if !current}
						<button class="auth-button" onclick={() => { selected = null; message = ''; toggle?.focus(); }}>Till listan</button>
					{/if}
				</div>
			{/if}
		{/if}
	{/if}
	<p role="status">{pending ? 'Vänta lite…' : message}</p>
</div>

<style>
	.reflections { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.65rem; min-width: 0; }
	h4, p { margin: 0; overflow-wrap: anywhere; }
	p:empty { display: none; }
	.text { white-space: pre-wrap; }
	textarea {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		resize: vertical;
		padding: 0.8rem;
		border: 1px solid var(--color-dashboard-border);
		border-radius: 0.9rem;
		background: hsl(var(--surface-soft));
		color: inherit;
		font: inherit;
		font-size: 1rem;
	}
	.actions { display: flex; flex-wrap: wrap; gap: 0.6rem; }
	button { min-height: 44px; max-width: 100%; white-space: normal; justify-self: start; }
	.entry { display: grid; text-align: left; }
	.entry span { font-size: 0.9rem; }
</style>
