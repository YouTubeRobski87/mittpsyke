<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { supabase } from '$lib/supabase';
	import { HEALTH_CONSENT_STORAGE_KEY, hasHealthConsentInMetadata, SENSITIVE_CONSENT_HEADER, SENSITIVE_CONSENT_VERSION } from '$lib/consent';
	import { REFLECTION_FETCH_LIMIT, REFLECTION_LIMIT, REFLECTION_PAGE_SIZE, type SavedReflection, type SummaryIdentity, type ReflectionContext } from '$lib/summary-reflection';

	let { accountId, current, context, library = false }: {
		accountId: string;
		current?: SummaryIdentity;
		context?: ReflectionContext;
		library?: boolean;
	} = $props();
	const endpoint = '/api/diary/insights/reflections';
	const dateTime = new Intl.DateTimeFormat('sv-SE', {
		dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Stockholm'
	});
	const day = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'long', timeZone: 'UTC' });
	const interval = (item: SummaryIdentity) =>
		day.formatRange(new Date(item.first_date), new Date(item.last_date));
	let saveContext = $state(false);
	let forget = $state(false);
	let items = $state<SavedReflection[]>([]);
	let query = $state('');
	let visible = $state(REFLECTION_PAGE_SIZE);
	const needle = $derived(query.trim().toLocaleLowerCase('sv-SE'));
	const matches = $derived(needle
		? items.filter(item => [item.content, item.ai_summary, item.ai_question]
			.some(text => text?.toLocaleLowerCase('sv-SE').includes(needle)))
		: items);
	let selected = $state<SavedReflection | null>(null);
	let draft = $state('');
	let editing = $state(false);
	let confirming = $state(false);
	let open = $state(false);
	let more = $state(false);
	let message = $state('');
	let pending = $state<AbortController | null>(null);
	let fetchingPages = $state(false);
	let savedText = $state<HTMLParagraphElement>();
	let input = $state<HTMLTextAreaElement>();
	let search = $state<HTMLInputElement>();
	let toggle = $state<HTMLButtonElement>();

	function clear() {
		pending?.abort();
		pending = null;
		fetchingPages = false;
		items = [];
		query = '';
		visible = REFLECTION_PAGE_SIZE;
		selected = null;
		draft = message = '';
		saveContext = forget = editing = confirming = open = more = false;
	}

	onMount(() => {
		const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
			if (event === 'SIGNED_OUT' || session?.user.id !== accountId ||
				!hasHealthConsentInMetadata(session.user.user_metadata)) clear();
		});
		const onStorage = (event: StorageEvent) => {
			if (event.key === null || (event.key === HEALTH_CONSENT_STORAGE_KEY && !event.newValue)) clear();
		};
		const restore = (event: PageTransitionEvent) => {
			if (library && event.persisted) void send('GET');
		};
		window.addEventListener('storage', onStorage);
		window.addEventListener('pageshow', restore);
		window.addEventListener('pagehide', clear);
		if (library) void send('GET');
		return () => {
			clear();
			subscription.unsubscribe();
			window.removeEventListener('pagehide', clear);
			window.removeEventListener('storage', onStorage);
			window.removeEventListener('pageshow', restore);
		};
	});

	async function send(method: 'GET' | 'POST' | 'PATCH' | 'DELETE') {
		if (pending) return;
		const controller = new AbortController();
		pending = controller;
		fetchingPages = method === 'GET';
		message = '';
		const content = draft.trim();
		const body = method === 'POST' ? {
			...current, content,
			...(saveContext && context ? { context: {
				save: true, ai_summary: context.ai_summary, ai_question: context.ai_question
			} } : {})
		}
			: method === 'PATCH' && forget ? { summary_id: selected?.summary_id, remove_context: true }
			: method === 'PATCH' ? { summary_id: selected?.summary_id, content }
			: method === 'DELETE' ? { summary_id: selected?.summary_id } : undefined;
		try {
			const { data: { session } } = await supabase.auth.getSession();
			if (controller.signal.aborted) return;
			if (!session || session.user.id !== accountId || session.user.is_anonymous) {
				clear();
				return;
			}
			// Biblioteket hämtar hela historiken i större sidor; Återblick visar tio i taget.
			const page = library ? '&limit=' + REFLECTION_FETCH_LIMIT : '';
			const response = await fetch(method === 'GET' ? endpoint + '?offset=' + items.length + page : endpoint, {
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
				// Sparas eller raderas något i en annan flik mellan två sidor förskjuts
				// offset. Samma reflektion får då inte visas två gånger.
				const known = new Set(items.map(item => item.summary_id));
				items = [...items, ...(data.items as SavedReflection[]).filter(item => !known.has(item.summary_id))];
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
					message = forget ? 'AI-sammanhanget är raderat. Ditt svar finns kvar.' : 'Reflektionen är sparad.';
				}
				saveContext = forget = editing = confirming = false;
				draft = '';
				// Spara-knappen försvinner. Flytta fokus till svaret eller det tomma fältet.
				await tick();
				if (!controller.signal.aborted) (selected ? savedText : current ? input : library ? search : toggle)?.focus();
			}
		} catch {
			if (!controller.signal.aborted) message = method === 'GET'
				? 'Det gick inte att läsa reflektionerna. Försök igen.'
				: 'Ändringen kunde inte bekräftas. Kontrollera dina sparade reflektioner.';
		} finally {
			if (pending === controller) {
				pending = null;
				fetchingPages = false;
				// Alla sidor hämtas i samma ordning oberoende av sökordet.
				if (library && method === 'GET' && more && !message) void send('GET');
			}
		}
	}

	async function returnToList() {
		query = '';
		selected = null;
		forget = false;
		message = '';
		await tick();
		(library ? search : toggle)?.focus();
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
		{#if library}
			{#if !selected}
				<label for="my-reflection-search">Sök i mina reflektioner</label>
				<input id="my-reflection-search" type="search" bind:this={search} bind:value={query} autocomplete="off"
					spellcheck="false" autocapitalize="off" oninput={() => visible = REFLECTION_PAGE_SIZE} />
				{#if !pending && (!open || more)}
					<button class="auth-button" onclick={() => send('GET')}>Hämta reflektioner</button>
				{:else if open && !pending && items.length}
					<p role="status">{matches.length ? (matches.length === 1 ? '1 reflektion' : matches.length + ' reflektioner') : 'Ingen reflektion matchar din sökning.'}</p>
				{/if}
			{/if}
		{:else}
			<button class="auth-button" bind:this={toggle} disabled={!!pending} aria-expanded={open}
				onclick={() => open ? clear() : send('GET')}>
				{open ? 'Dölj sparade reflektioner' : 'Mina sparade reflektioner'}
			</button>
		{/if}
		{#if open && !selected}
			{#each (library ? matches.slice(0, visible) : items) as item (item.summary_id)}
				<button class="auth-button entry" onclick={async () => { selected = item; message = ''; await tick(); savedText?.focus(); }} disabled={!!pending}>
					Återblick {dateTime.format(new Date(item.generated_at))}
					<span>{interval(item)}</span>
					{#if library}<span class="excerpt">{item.content.slice(0, 100)}{item.content.length > 100 ? '…' : ''}</span>{/if}
				</button>
			{/each}
			{#if library && matches.length > visible}
				<button class="auth-button" onclick={() => visible += REFLECTION_PAGE_SIZE}>Visa fler</button>
			{:else if !library && more}
				<button class="auth-button" disabled={!!pending} onclick={() => send('GET')}>Visa fler</button>
			{:else if !items.length}
				<p>Du har inga sparade reflektioner.</p>
			{/if}
		{/if}
	{/if}

	{#if current || selected}
		{#if !current && selected}
			{#if !editing && !confirming && !forget}
				<button class="auth-button" onclick={returnToList}>Tillbaka till alla reflektioner</button>
			{/if}
			<p>Återblick {dateTime.format(new Date(selected.generated_at))}</p>
			<p>Anteckningar från {interval(selected)}</p>
			{#if selected.ai_summary}
				<details>
					<summary>AI:s återblick</summary>
					<p class="text">{selected.ai_summary}</p>
				</details>
				{#if selected.ai_question}
					<h3>Reflektionsfrågan</h3>
					<p>{selected.ai_question}</p>
				{/if}
			{:else}
				<p>AI-återblicken och reflektionsfrågan finns inte sparade med det här svaret.</p>
			{/if}
		{/if}
		<svelte:element this={current ? 'h4' : 'h3'} id="own-reflection">Min egen reflektion</svelte:element>
		{#if !selected || editing}
			<p id="reflection-help">Ditt svar sparas med återblickens datum, tid och period. Det skickas inte till AI.</p>
			<textarea aria-labelledby="own-reflection" aria-describedby="reflection-help" bind:this={input}
				bind:value={draft} rows="4" maxlength={REFLECTION_LIMIT} placeholder="Skriv dina egna tankar här..."
				readonly={!!pending} autocomplete="off" spellcheck="false"></textarea>
			{#if !selected && current && context}
				<label class="choice">
					<input type="checkbox" bind:checked={saveContext} disabled={!!pending} aria-describedby="context-help" />
					Spara även AI-återblicken och reflektionsfrågan tillsammans med mitt svar.
				</label>
				<p id="context-help">Utan kryss sparas bara ditt svar och datumen. Med kryss sparas också AI-texten och frågan om den finns. Citat, möjliga dagboksutdrag och länkar till dagboken utelämnas.</p>
			{/if}
			<div class="actions">
				<button class="auth-button primary" disabled={!!pending || !draft.trim()}
					onclick={() => send(selected ? 'PATCH' : 'POST')}>Spara reflektion</button>
				{#if editing}
					<button class="auth-button" disabled={!!pending} onclick={() => { editing = false; draft = message = ''; }}>Avbryt</button>
				{/if}
			</div>
		{:else}
			<p class="text" bind:this={savedText} tabindex="-1">{selected.content}</p>
			{#if forget}
				<p>Radera den sparade AI-återblicken och frågan? Ditt svar finns kvar. Det går inte att ångra.</p>
				<div class="actions">
					<button class="auth-button" disabled={!!pending} onclick={() => forget = false}>Avbryt</button>
					<button class="auth-button" disabled={!!pending} onclick={() => send('PATCH')}>Ja, radera sammanhanget</button>
				</div>
			{:else if confirming}
				<p>Vill du radera reflektionen{selected.ai_summary ? ' och det sparade AI-sammanhanget' : ''}? Det går inte att ångra.</p>
				<div class="actions">
					<button class="auth-button" disabled={!!pending} onclick={() => confirming = false}>Avbryt</button>
					<button class="auth-button" disabled={!!pending} onclick={() => send('DELETE')}>Ja, radera</button>
				</div>
			{:else}
				<div class="actions">
					<button class="auth-button" onclick={edit}>Redigera</button>
					<button class="auth-button" onclick={() => { confirming = true; message = ''; }}>Radera</button>
					{#if selected.ai_summary}
						<button class="auth-button" onclick={() => { forget = true; message = ''; }}>Radera AI-sammanhang</button>
					{/if}
				</div>
			{/if}
		{/if}
	{/if}
	{#if current && selected && !editing && !confirming && !forget}
		<a href="/dashboard/reflektioner">Visa alla mina reflektioner</a>
	{/if}
	<p role="status">{pending
		? (library && open && fetchingPages ? 'Hämtar fler reflektioner… ' + items.length + ' hämtade hittills. Sökningen gäller de hämtade.' : 'Vänta lite…')
		: message}</p>
</div>

<style>
	.reflections { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.65rem; min-width: 0; }
	h3, h4, p { margin: 0; overflow-wrap: anywhere; }
	p:empty { display: none; }
	.text {
		white-space: pre-wrap;
		padding: 0.85rem;
		background: hsl(var(--surface-soft));
		border-radius: var(--radius-input);
		line-height: 1.6;
		scroll-margin-block: 5rem;
	}
	a { text-decoration: underline; padding-block: 0.6rem; }
	.excerpt { font-weight: 400; overflow-wrap: anywhere; }
	textarea { resize: vertical; }
	summary { cursor: pointer; font-weight: 600; padding-block: 0.75rem; }
	.choice { display: flex; gap: 0.7rem; align-items: flex-start; line-height: 1.5; cursor: pointer; }
	.choice input { flex: none; width: 1.25rem; height: 1.25rem; margin-top: 0.15rem; }
	#context-help { font-size: 0.94rem; color: hsl(var(--muted-foreground)); }
	input[type="search"], textarea {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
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
	.entry { display: grid; grid-template-columns: minmax(0, 1fr); text-align: left; overflow-wrap: anywhere; }
	.entry span { font-size: 0.9rem; }
</style>
