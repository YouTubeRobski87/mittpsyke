<script lang="ts">
	// "Det du har skrivit": en sammanhängande AI-text om hela dagboken, med
	// klickbara hänvisningar till anteckningarna den bygger på.
	//
	// Flödet är alltid: välj anteckningar -> granska och godkänn -> skriv texten.
	// Urvalet och godkännandet är två egna steg, så godkännandet aldrig ligger
	// bakom hela listan. Inget AI-anrop görs utan godkännandet, och servern
	// kontrollerar samtyckena igen. Sparande av sammanhang kräver ett eget val.
	// Ändrat urval eller återkallat samtycke tömmer allt som visas.
	import { onDestroy, onMount } from 'svelte';
	import SummaryReflections from './SummaryReflections.svelte';
	import type { SummaryIdentity, ReflectionContext } from '$lib/summary-reflection';
	import ConsentGate from '$lib/components/ConsentGate.svelte';
	import {
		createHealthConsentRecord,
		hasHealthConsentInMetadata,
		HEALTH_CONSENT_STORAGE_KEY,
		DIARY_AI_RESET_CHANNEL,
		SENSITIVE_CONSENT_HEADER,
		SENSITIVE_CONSENT_VERSION
	} from '$lib/consent';
	import { diaryEntryHref } from '$lib/diary-entry-link';
	import {
		MIN_PERIOD_SUMMARY_ENTRIES,
		type PeriodSummaryPreview,
		type PeriodSummaryResult,
		type PeriodSummarySource
	} from '$lib/progress-period-summary';
	import { supabase } from '$lib/supabase';

	// 'select' är urvalet, 'confirm' är granskningen och godkännandet.
	type Step = 'idle' | 'preview' | 'select' | 'confirm' | 'generate' | 'result';
	type MonthGroup = { key: string; label: string; entries: PeriodSummaryPreview['entries'] };

	const ENDPOINT = '/api/diary/insights/period-summary';
	/** Samma tak som servern läser (SUMMARY_ROW_LIMIT). */
	const SUMMARY_ROW_LIMIT_LABEL = '1 000';

	let step = $state<Step>('idle');
	let preview = $state<PeriodSummaryPreview | null>(null);
	let { accountId }: { accountId?: string } = $props();
	type GeneratedSummary = PeriodSummaryResult & { identity: SummaryIdentity; context: ReflectionContext };
	let result = $state<GeneratedSummary | null>(null);
	let confirmed = $state(false);
	/** Anteckningar användaren valt bort i granskningen. Skickas aldrig. */
	let omitted = $state<string[]>([]);
	const includedEntries = $derived(preview ? preview.entries.filter(({ entryId }) => !omitted.includes(entryId)) : []);
	let needsHealthConsent = $state(false);
	let needsAiConsent = $state(false);
	let basisOpen = $state(false);
	let message = $state('');
	let insufficient = $state(false);
	let request: AbortController | undefined;
	let resultHeading = $state<HTMLElement | null>(null);
	/** Månader användaren har fällt ut i urvalet. Hopfällda från början. */
	let openMonths = $state<string[]>([]);
	/** Anteckningar vars hela text är utfälld. Annars visas två rader. */
	let expandedEntries = $state<string[]>([]);
	/** Den hopfällda listan i granskningen, som visar exakt det som skickas. */
	let confirmListOpen = $state(false);
	let confirmHeading = $state<HTMLElement | null>(null);
	let reviewButton = $state<HTMLButtonElement | null>(null);
	let stickyRow = $state<HTMLDivElement | null>(null);
	let viewportHeight = $state(0);
	let stickyHeight = $state(0);
	/**
	 * Raden nålas bara fast när den får plats. Vid 200 % text tar antalet och
	 * knappen var sin rad, och raden blir nästan tre gånger så hög: på en kort
	 * skärm skulle den äta över en tredjedel av vyn. Då ligger den kvar i
	 * flödet i stället och rullas fram som vanligt innehåll. Höjden måste
	 * mätas — CSS kan inte jämföra radens höjd med skärmens, och `rem` i en
	 * mediefråga räknas mot webbläsarens grundstorlek, inte mot appens.
	 */
	const stickyTooTall = $derived(viewportHeight > 0 && stickyHeight > viewportHeight * 0.3);

	$effect(() => {
		const row = stickyRow;
		if (!row) return;
		const read = () => {
			viewportHeight = window.innerHeight;
			stickyHeight = row.offsetHeight;
		};
		read();
		// Radens höjd ändras med textstorlek och bredd, vyns med fönstret.
		const watcher = new ResizeObserver(read);
		watcher.observe(row);
		window.addEventListener('resize', read);
		return () => {
			watcher.disconnect();
			window.removeEventListener('resize', read);
		};
	});
	let confirmationBox = $state<HTMLInputElement | null>(null);

	const longDate = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	const shortDate = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	const shortDateWithYear = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
	const currentYear = String(new Date().getFullYear());
	const toDate = (date: string) => new Date(`${date}T12:00:00Z`);
	const formatLong = (date: string | null) => (date ? longDate.format(toDate(date)) : '');
	// Året visas bara när anteckningen är från ett annat år än i år.
	const formatShort = (date: string) =>
		(date.startsWith(currentYear) ? shortDate : shortDateWithYear).format(toDate(date));
	const formatMood = (mood: number) => mood.toLocaleString('sv-SE', { maximumFractionDigits: 1 });
	const noteWord = (count: number) => (count === 1 ? 'anteckning' : 'anteckningar');
	const monthLabel = new Intl.DateTimeFormat('sv-SE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
	const formatMonth = (date: string) => {
		const text = monthLabel.format(toDate(date));
		return text.charAt(0).toUpperCase() + text.slice(1);
	};

	/** Anteckningarna månadsvis. Listan är redan kronologisk, så en genomgång räcker. */
	const monthGroups = $derived.by<MonthGroup[]>(() => {
		const groups: MonthGroup[] = [];
		for (const entry of preview?.entries ?? []) {
			const key = entry.date.slice(0, 7);
			const last = groups.at(-1);
			if (last?.key === key) last.entries.push(entry);
			else groups.push({ key, label: formatMonth(entry.date), entries: [entry] });
		}
		return groups;
	});
	/**
	 * Månadskort lönar sig när de komprimerar listan. Mätt vid 390 px: 40
	 * anteckningar över 19 månader går från 5 443 px platt till 1 908 px
	 * hopfällt. Under tre månader finns det inget att komprimera.
	 */
	const useMonthGroups = $derived(monthGroups.length >= 3);
	const allSelected = $derived(omitted.length === 0);
	const tooFewSelected = $derived(includedEntries.length < MIN_PERIOD_SUMMARY_ENTRIES);
	const selectionLocked = $derived(step === 'generate');
	/**
	 * Datumen i godkännandet gäller det som faktiskt skickas, inte hela
	 * förhandsvisningen. Listan är kronologisk, precis som serverns urval, så
	 * första och sista posten räcker. Servern räknar om samma sak efter `omit`.
	 */
	const includedFirstDate = $derived(includedEntries[0]?.date ?? null);
	const includedLastDate = $derived(includedEntries.at(-1)?.date ?? null);
	/** Allt markerat från samma dag: då är "från X till X" bara förvirrande. */
	const includedSingleDay = $derived(includedFirstDate !== null && includedFirstDate === includedLastDate);

	/** Tömmer allt som visas. Används vid ändrat urval och återkallat samtycke. */
	function reset() {
		request?.abort();
		request = undefined;
		step = 'idle';
		preview = null;
		result = null;
		confirmed = false;
		omitted = [];
		needsAiConsent = false;
		basisOpen = false;
		insufficient = false;
		openMonths = [];
		expandedEntries = [];
		confirmListOpen = false;
	}

	function clearForHealthConsent() {
		reset();
		needsHealthConsent = true;
		message = '';
	}

	onMount(() => {
		const handleStorage = (event: StorageEvent) => {
			if (
				event.storageArea === localStorage &&
				(event.key === null || (event.key === HEALTH_CONSENT_STORAGE_KEY && event.newValue === null))
			) {
				clearForHealthConsent();
			}
		};
		const {
			data: { subscription }
		} = supabase.auth.onAuthStateChange((event, session) => {
			if (event === 'SIGNED_OUT') reset();
			else if (session && session.user.id !== accountId) reset();
			else if (event === 'USER_UPDATED' && !hasHealthConsentInMetadata(session?.user.user_metadata)) {
				clearForHealthConsent();
			}
		});
		let channel: BroadcastChannel | undefined;
		try {
			channel = new BroadcastChannel(DIARY_AI_RESET_CHANNEL);
			channel.onmessage = reset;
		} catch {
			// Serverns kontroll gäller även utan stöd för BroadcastChannel.
		}
		window.addEventListener('storage', handleStorage);
		return () => {
			channel?.close();
			window.removeEventListener('storage', handleStorage);
			subscription.unsubscribe();
		};
	});
	onDestroy(() => request?.abort());

	async function authHeaders(): Promise<Record<string, string> | null> {
		const {
			data: { session }
		} = await supabase.auth.getSession();
		if (!session || session.user.id !== accountId) return null;
		return {
			Authorization: `Bearer ${session.access_token}`,
			[SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION
		};
	}

	function describeFailure(reason: unknown): string {
		switch (reason) {
			case 'rate-limit':
				return 'Vänta en minut innan du ber om en ny text.';
			case 'daily-limit':
				return 'Du har bett om fem texter i dag. Du kan göra en ny i morgon.';
			case 'withheld':
				return 'En text kan inte visas för de här anteckningarna. Dina anteckningar finns kvar i dagboken.';
			case 'invalid-response':
				return 'Det gick inte att ta fram en text som kunde kontrolleras mot dina anteckningar. Du kan försöka igen om en stund.';
			default:
				return 'Det gick inte att ta fram texten just nu. Försök igen om en stund.';
		}
	}

	async function loadPreview() {
		if (request) return;
		const controller = new AbortController();
		request = controller;
		step = 'preview';
		message = '';
		insufficient = false;
		try {
			const headers = await authHeaders();
			if (controller.signal.aborted) return;
			if (!headers) throw new Error();
			const response = await fetch(ENDPOINT, {
				headers,
				signal: controller.signal,
				cache: 'no-store'
			});
			const payload = await response.json().catch(() => ({}));
			if (controller.signal.aborted) return;
			if (response.status === 403 && payload.reason === 'health-consent') {
				clearForHealthConsent();
				return;
			}
			if (response.status === 422 && payload.reason === 'insufficient-data') {
				insufficient = true;
				step = 'idle';
				return;
			}
			if (!response.ok || !Array.isArray(payload.entries)) throw new Error();
			preview = payload as PeriodSummaryPreview;
			confirmed = false;
			omitted = [];
			openMonths = [];
			expandedEntries = [];
			confirmListOpen = false;
			step = 'select';
		} catch {
			if (!controller.signal.aborted) {
				step = 'idle';
				message = 'Det gick inte att hämta dina anteckningar just nu. Försök igen om en stund.';
			}
		} finally {
			if (request === controller) request = undefined;
		}
	}

	async function generate() {
		if (request || !preview || !confirmed || includedEntries.length < MIN_PERIOD_SUMMARY_ENTRIES) return;
		const controller = new AbortController();
		request = controller;
		step = 'generate';
		message = '';
		try {
			const headers = await authHeaders();
			if (controller.signal.aborted) return;
			if (!headers) throw new Error();
			const response = await fetch(ENDPOINT, {
				method: 'POST',
				headers: { ...headers, 'Content-Type': 'application/json' },
				body: JSON.stringify({ snapshotId: preview.snapshotId, confirmed: true, omit: omitted }),
				signal: controller.signal
			});
			const payload = await response.json().catch(() => ({}));
			if (controller.signal.aborted) return;
			if (response.status === 403 && payload.reason === 'health-consent') {
				clearForHealthConsent();
				return;
			}
			if (response.status === 403 && payload.reason === 'ai-consent') {
				// Dagbokens AI-samtycke saknas. Godkännandet per tillfälle gavs innan
				// användaren visste om det, så det nollställs och måste ges om efteråt.
				needsAiConsent = true;
				confirmed = false;
				step = 'confirm';
				// Knappen användaren tryckte på byts mot grinden, så fokus måste flyttas.
				queueMicrotask(() => confirmHeading?.focus());
				return;
			}
			if (response.status === 409) {
				// Urvalet är inte längre det användaren godkände. Inget gammalt får synas.
				reset();
				message = 'Dina anteckningar har ändrats sedan du granskade dem. Granska urvalet igen innan du fortsätter.';
				return;
			}
			if (response.status === 422 && payload.reason === 'insufficient-data') {
				reset();
				insufficient = true;
				return;
			}
			if (response.status === 422 && payload.reason === 'too-few-selected') {
				// Urvalet behöver ändras, så användaren ska tillbaka till urvalssteget.
				confirmed = false;
				step = 'select';
				message = `Välj minst ${MIN_PERIOD_SUMMARY_ENTRIES} anteckningar att ta med.`;
				return;
			}
			if (!response.ok || !Array.isArray(payload.paragraphs)) {
				step = 'confirm';
				message = describeFailure(payload.reason);
				return;
			}
			result = payload as GeneratedSummary;
			confirmed = false;
			basisOpen = false;
			step = 'result';
			// Flytta fokus till resultatet så att skärmläsare och tangentbord hamnar rätt.
			queueMicrotask(() => resultHeading?.focus());
		} catch {
			if (!controller.signal.aborted) {
				step = 'confirm';
				message = describeFailure(null);
			}
		} finally {
			if (request === controller) request = undefined;
		}
	}

	async function saveHealthConsent() {
		const { data, error } = await supabase.auth.updateUser({
			data: { health_data_processing_consent: createHealthConsentRecord() }
		});
		if (error || !hasHealthConsentInMetadata(data.user?.user_metadata)) throw new Error();
		needsHealthConsent = false;
		await loadPreview();
	}

	async function saveAiConsent() {
		const headers = await authHeaders();
		if (!headers) throw new Error();
		const response = await fetch('/api/consent/diary-ai', { method: 'POST', headers });
		if (!response.ok) throw new Error();
		needsAiConsent = false;
		message = 'Samtycket är sparat. Godkänn urvalet nedan och tryck på Skriv texten.';
		// Grinden försvinner, så fokus flyttas till det som nu behöver göras.
		queueMicrotask(() => confirmationBox?.focus());
	}

	/** Ett ändrat urval kräver ett nytt godkännande, så godkännandet alltid gäller exakt det som skickas. */
	function toggleEntry(entryId: string, include: boolean) {
		omitted = include ? omitted.filter((id) => id !== entryId) : [...omitted, entryId];
		confirmed = false;
	}

	/** Hela månaden på en gång. Nollställer godkännandet på samma sätt. */
	function toggleMonth(group: MonthGroup, include: boolean) {
		const ids = group.entries.map(({ entryId }) => entryId);
		omitted = include
			? omitted.filter((id) => !ids.includes(id))
			: [...omitted, ...ids.filter((id) => !omitted.includes(id))];
		confirmed = false;
	}

	function toggleAll() {
		omitted = allSelected ? (preview?.entries ?? []).map(({ entryId }) => entryId) : [];
		confirmed = false;
	}

	/** Fäller ut en månad och lägger tillbaka fokus på samma knapp efter omritningen. */
	function toggleMonthOpen(key: string) {
		openMonths = openMonths.includes(key) ? openMonths.filter((id) => id !== key) : [...openMonths, key];
	}

	function toggleEntryText(entryId: string) {
		expandedEntries = expandedEntries.includes(entryId)
			? expandedEntries.filter((id) => id !== entryId)
			: [...expandedEntries, entryId];
	}

	/** Urval -> granskning. Inget skickas här, det kräver godkännandet i nästa steg. */
	function goToConfirm() {
		if (!preview || tooFewSelected) return;
		confirmListOpen = false;
		message = '';
		step = 'confirm';
		queueMicrotask(() => confirmHeading?.focus());
	}

	/** Granskning -> urval, med fokus tillbaka på knappen användaren kom ifrån. */
	function backToSelect() {
		if (step !== 'confirm') return;
		step = 'select';
		queueMicrotask(() => reviewButton?.focus());
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && step === 'confirm') backToSelect();
	}

	function hideSummary() {
		reset();
		message = '';
	}
</script>

{#snippet sourceLinks(sources: PeriodSummarySource[])}
	{' '}<span class="period-summary-sources"
		>({#each sources as source, index (source.ref)}{@const href = diaryEntryHref(source.entryId)}{#if index > 0}{', '}{/if}{#if href}<a {href} aria-label={`Läs anteckningen från ${formatLong(source.date)}`}
					>{formatShort(source.date)}</a
				>{:else}{formatShort(source.date)}{/if}{/each})</span
	>
{/snippet}

{#snippet entryList(entries: PeriodSummaryPreview['entries'], labelledBy: string)}
	<ol class="period-summary-entries" aria-labelledby={labelledBy}>
		{#each entries as entry (entry.ref)}
			<li>
				<p class="period-summary-entry-meta">
					<time datetime={entry.date}>{formatLong(entry.date)}</time>
					{#if entry.mood !== null}<span>· humör {formatMood(entry.mood)} av 10</span>{/if}
				</p>
				<p class="period-summary-entry-text">{entry.text}</p>
			</li>
		{/each}
	</ol>
{/snippet}

{#snippet selectableEntry(entry: PeriodSummaryPreview['entries'][number])}
	{@const included = !omitted.includes(entry.entryId)}
	{@const expanded = expandedEntries.includes(entry.entryId)}
	<li class:period-summary-entry-omitted={!included}>
		<label class="period-summary-entry-toggle">
			<input
				type="checkbox"
				checked={included}
				disabled={selectionLocked}
				onchange={(event) => toggleEntry(entry.entryId, event.currentTarget.checked)}
				aria-label={`Ta med anteckningen från ${formatLong(entry.date)}`}
			/>
			Ta med
		</label>
		<p class="period-summary-entry-meta">
			<time datetime={entry.date}>{formatLong(entry.date)}</time>
			{#if entry.mood !== null}<span>· humör {formatMood(entry.mood)} av 10</span>{/if}
		</p>
		<p
			id={`period-summary-entry-text-${entry.entryId}`}
			class="period-summary-entry-text"
			class:period-summary-entry-clamped={!expanded}
		>
			{entry.text}
		</p>
		<!--
			Knappen visas alltid. Den satt tidigare bakom ett teckenantal, men
			antalet tecken säger ingenting om huruvida texten klipps: rutan klipper
			vid två rader, och en kort anteckning med egna radbrytningar blir tre
			rader på vilken skärm som helst. Samma sak händer vid 320 px bredd och
			200 % text, där två rader rymmer ett tjugotal tecken. Den enda gräns som
			hade fångat alla fallen är så låg att den i praktiken är alla
			anteckningar, och då är en alltid synlig knapp både enklare och ärligare
			än mätlogik per anteckning.
		-->
		<button
			type="button"
			class="period-summary-link"
			aria-expanded={expanded}
			aria-controls={`period-summary-entry-text-${entry.entryId}`}
			onclick={() => toggleEntryText(entry.entryId)}
		>
			{expanded ? 'Visa mindre' : 'Visa hela'}<span class="sr-only">
				<!-- "texten" och inte "anteckningen": servern kortar långa anteckningar
					innan de visas, så det som fälls ut är utdraget som skickas. -->
				&nbsp;av texten från {formatLong(entry.date)}</span
			>
		</button>
	</li>
{/snippet}

{#snippet monthCard(group: MonthGroup)}
	{@const picked = group.entries.filter(({ entryId }) => !omitted.includes(entryId)).length}
	{@const open = openMonths.includes(group.key)}
	<li class="period-summary-month">
		<div class="period-summary-month-head">
			<label class="period-summary-month-pick">
				<input
					type="checkbox"
					checked={picked === group.entries.length}
					indeterminate={picked > 0 && picked < group.entries.length}
					disabled={selectionLocked}
					onchange={(event) => toggleMonth(group, event.currentTarget.checked)}
					aria-label={`${group.label}, ${picked} av ${group.entries.length} valda`}
				/>
				<span class="period-summary-month-name">{group.label}</span>
			</label>
			<button
				type="button"
				class="period-summary-month-toggle"
				aria-expanded={open}
				aria-controls={`period-summary-month-${group.key}`}
				onclick={() => toggleMonthOpen(group.key)}
			>
				<span aria-hidden="true">{picked} av {group.entries.length}</span>
				<span class="period-summary-chevron" class:period-summary-chevron-open={open} aria-hidden="true"
				></span>
				<span class="sr-only">{open ? 'Dölj' : 'Visa'} anteckningarna i {group.label}</span>
			</button>
		</div>
		<ol
			id={`period-summary-month-${group.key}`}
			class="period-summary-entries period-summary-entries-nested"
			hidden={!open}
		>
			{#each group.entries as entry (entry.ref)}{@render selectableEntry(entry)}{/each}
		</ol>
	</li>
{/snippet}

<svelte:window onkeydown={handleKeydown} />

<div class="period-summary" data-testid="period-summary">
	<strong>Valfri AI-tolkning · Hela dagboken</strong>
	<h2 id="period-summary-heading">Det du har skrivit</h2>
	<p>Periodvalet ovan gäller inte här. AI kan misstolka det du skrivit. Du väljer själv vilka anteckningar som får ingå.</p>
	<p class="period-summary-lead">
		En sammanhängande text om allt du har skrivit i dagboken: det som återkommer, det som har förändrats och
		det du själv lyft fram. Varje del länkar till anteckningarna den bygger på.
	</p>

	{#if needsHealthConsent}
		<ConsentGate
			idPrefix="period-summary-health-consent"
			title="Innan MittPsyke visar dina anteckningar"
			dataLabel="Dina sparade dagbokstexter"
			serviceLabel="MittPsyke för att visa urvalet till texten"
			requireExplicitConfirmation
			onAccept={saveHealthConsent}
		/>
	{:else if step === 'result' && result}
		<section class="period-summary-result" aria-labelledby="period-summary-result-heading">
			<h3 id="period-summary-result-heading" tabindex="-1" bind:this={resultHeading}>Så här har du skrivit</h3>

			<div class="period-summary-prose">
				{#each result.paragraphs as paragraph, index (index)}
					<p>
						{#each paragraph as segment, part (part)}{#if 'sources' in segment}
								{@render sourceLinks(segment.sources)}{:else}{segment.text}{/if}{/each}
					</p>
				{/each}
			</div>

			{#if result.question}
				<p class="period-summary-question">{result.question}</p>
			{/if}

			<p class="period-summary-note">
				AI-text som bygger på {result.basis.entryCount}
				{noteWord(result.basis.entryCount)} från {formatLong(result.basis.firstDate)} till
				{formatLong(result.basis.lastDate)}. Datumen i texten länkar till anteckningarna. Läs dem gärna själv,
				det är du som vet vad de betyder. AI-texten sparas bara om du väljer det när du sparar ditt svar.
			</p>

			{#if result.identity && accountId}
				<SummaryReflections {accountId} current={result.identity} context={result.context} />
			{/if}

			<div class="period-summary-actions">
				<button
					type="button"
					class="auth-button"
					aria-expanded={basisOpen}
					aria-controls="period-summary-basis"
					onclick={() => (basisOpen = !basisOpen)}
				>
					{basisOpen ? 'Dölj underlaget' : 'Visa underlaget'}
				</button>
				<button type="button" class="auth-button" onclick={hideSummary}>Dölj texten</button>
			</div>
			<div id="period-summary-basis" hidden={!basisOpen}>
				{#if basisOpen && preview}
					<h4 id="period-summary-basis-heading">Anteckningarna som texten bygger på</h4>
					{@render entryList(includedEntries, 'period-summary-basis-heading')}
				{/if}
			</div>
		</section>
	{:else if step === 'select' && preview}
		<section class="period-summary-select" aria-labelledby="period-summary-select-heading">
			<h3 id="period-summary-select-heading">Välj vad texten får bygga på</h3>
			{#if preview.capped}
				<p class="period-summary-note">
					Alla {preview.availableCount} anteckningar ryms inte. Därför skickas {preview.entryCount} som är
					jämnt spridda från den första till den senaste, och långa anteckningar kortas.
				</p>
			{/if}
			{#if preview.truncated}
				<p class="period-summary-note">
					Dagboken har fler än {SUMMARY_ROW_LIMIT_LABEL} anteckningar. Bara de senaste {SUMMARY_ROW_LIMIT_LABEL}
					är med i urvalet, så de allra äldsta kommer inte med.
				</p>
			{/if}
			{#if preview.excludedCount > 0}
				<p class="period-summary-note">
					{preview.excludedCount} {noteWord(preview.excludedCount)} tas inte med. Dina anteckningar finns kvar
					som de är i dagboken.
				</p>
			{/if}
			{#if preview.skippedCount > 0}
				<p class="period-summary-note">
					{preview.skippedCount} {noteWord(preview.skippedCount)} hoppas över eftersom de är mycket korta eller ser
					ut som inklistrad text. MittPsykes egna reflektioner i incheckningar skickas inte heller.
				</p>
			{/if}
			<p class="period-summary-note">
				Ta bort bocken vid sådant du inte vill att texten ska bygga på, till exempel tester eller text du klistrat
				in. Inget skickas förrän du har godkänt urvalet i nästa steg.
			</p>

			<div class="period-summary-select-toolbar">
				<p class="period-summary-note">
					Hela dagboken, från {formatLong(preview.firstDate)} till {formatLong(preview.lastDate)}.
				</p>
				<button type="button" class="period-summary-link" disabled={selectionLocked} onclick={toggleAll}>
					{allSelected ? 'Avmarkera alla' : 'Markera alla'}
				</button>
			</div>

			{#if useMonthGroups}
				<ul class="period-summary-months" aria-labelledby="period-summary-select-heading">
					{#each monthGroups as group (group.key)}{@render monthCard(group)}{/each}
				</ul>
			{:else}
				<ol class="period-summary-entries" aria-labelledby="period-summary-select-heading">
					{#each preview.entries as entry (entry.ref)}{@render selectableEntry(entry)}{/each}
				</ol>
			{/if}

		</section>
		<!--
			Raden ligger utanför sektionen med flit. En sticky-position kan aldrig
			lyfta elementet ovanför sin behållare, och vid 200 % text börjar
			sektionen först 1 060 px ned, alltså under vikten. Med kortet som
			behållare nålas raden fast så snart kortet syns, i alla textstorlekar.
		-->
		<div class="period-summary-sticky" class:period-summary-sticky-flow={stickyTooTall} bind:this={stickyRow}>
			<p class="period-summary-sticky-count">
				{includedEntries.length} av {preview.entries.length} valda
				{#if tooFewSelected}<small>Minst {MIN_PERIOD_SUMMARY_ENTRIES} behövs</small>{/if}
			</p>
			<button
				type="button"
				class="auth-button primary"
				bind:this={reviewButton}
				disabled={tooFewSelected || selectionLocked}
				onclick={goToConfirm}
			>
				Granska urval
			</button>
		</div>
	{:else if (step === 'confirm' || step === 'generate') && preview}
		<section class="period-summary-review" aria-labelledby="period-summary-review-heading">
			<h3 id="period-summary-review-heading" tabindex="-1" bind:this={confirmHeading}>
				Det här skickas till OpenAI
			</h3>
			<p id="period-summary-processing">
				Texten i de {includedEntries.length}
				{noteWord(includedEntries.length)} du har markerat,{' '}
				{#if includedSingleDay}från {formatLong(includedFirstDate)}{:else}från {formatLong(includedFirstDate)} till
					{formatLong(includedLastDate)}{/if}, med datum och humörvärden. OpenAI har sitt säte i USA. Ditt kontonamn
				och din e-postadress skickas inte, men texterna skickas precis som du skrev dem, även namn och
				andra uppgifter som står i dem. AI-texten sparas inte automatiskt.
			</p>
			<p class="period-summary-note">
				Sammanställningen gäller hela dagboken. Periodvalet på sidan påverkar den inte.
			</p>

			<button
				type="button"
				class="period-summary-link"
				aria-expanded={confirmListOpen}
				aria-controls="period-summary-confirm-list"
				onclick={() => (confirmListOpen = !confirmListOpen)}
			>
				{confirmListOpen ? 'Dölj de markerade anteckningarna' : 'Visa de markerade anteckningarna'}
			</button>
			<div id="period-summary-confirm-list" hidden={!confirmListOpen}>
				{#if confirmListOpen}
					{@render entryList(includedEntries, 'period-summary-review-heading')}
				{/if}
			</div>

			{#if needsAiConsent}
				<ConsentGate
					idPrefix="period-summary-ai-consent"
					title="Innan AI skriver om dina anteckningar"
					dataLabel={`De ${includedEntries.length} anteckningar du precis har granskat`}
					serviceLabel="OpenAI för att skriva texten"
					requireExplicitConfirmation
					onAccept={saveAiConsent}
				/>
				<p class="period-summary-note">
					Du behöver inte ge samtycket. Du kan gå tillbaka till urvalet eller avbryta, och ingenting skickas.
				</p>
			{:else}
				<label class="period-summary-confirmation">
					<input
						type="checkbox"
						bind:this={confirmationBox}
						bind:checked={confirmed}
						disabled={selectionLocked}
					/>
					Jag har granskat urvalet och godkänner att OpenAI behandlar just de {includedEntries.length} markerade
					anteckningarna för att skriva texten.
				</label>
			{/if}
			<!-- Vägarna ut ligger utanför grinden, så de finns kvar även när AI-samtycket saknas. -->
			<div class="period-summary-actions">
				{#if !needsAiConsent}
					<button
						type="button"
						class="auth-button primary"
						aria-describedby="period-summary-processing"
						disabled={!confirmed || selectionLocked || tooFewSelected}
						onclick={generate}
					>
						{step === 'generate' ? 'Skriver texten…' : 'Skriv texten'}
					</button>
				{/if}
				<button type="button" class="auth-button" disabled={selectionLocked} onclick={backToSelect}>
					Tillbaka till urvalet
				</button>
				<button type="button" class="auth-button" disabled={selectionLocked} onclick={hideSummary}>
					Avbryt
				</button>
			</div>
			{#if step === 'generate'}
				<p class="period-summary-note" role="status">Skriver texten. Det kan ta upp till en halv minut.</p>
			{/if}
		</section>
	{:else}
		{#if insufficient}
			<p class="period-summary-note" data-testid="period-summary-insufficient">
				En text blir möjlig när det finns minst {MIN_PERIOD_SUMMARY_ENTRIES} anteckningar med text i dagboken.
				Det finns inget du behöver hålla igång.
			</p>
		{/if}
		<button
			type="button"
			class="auth-button primary"
			disabled={step === 'preview'}
			onclick={loadPreview}
			data-testid="period-summary-start"
		>
			{step === 'preview' ? 'Hämtar dina anteckningar…' : 'Sammanfatta mina anteckningar'}
		</button>
		<p class="period-summary-note">
			Gäller allt du har skrivit, oavsett vald period. Du får först se exakt vilka anteckningar som skulle
			skickas, och inget skickas förrän du har godkänt dem.
		</p>
	{/if}

	{#if step === 'idle' && !needsHealthConsent && accountId}
		<SummaryReflections {accountId} />
	{/if}

	<p class="period-summary-message" role="status" aria-live="polite">{message}</p>
</div>

<style>
	.period-summary {
		/*
		 * Gränser som bär struktur, inte dekoration. Månadskortet och den kompakta
		 * raden har samma bakgrund som ytan bakom, så konturen är det enda som
		 * skiljer dem åt. --border ger 1,48:1 mot --surface, under de 3:1 som
		 * WCAG 1.4.11 kräver när konturen bär information. Den här komponenten
		 * använder därför en egen, ljusare gräns. Det globala tokenet är orört.
		 */
		--period-summary-structural-border: hsl(220 10% 44%);
		/*
		 * Rullmarginalen måste vara större än den kompakta radens höjd, annars
		 * kan ett fokuserat element hamna under raden. Raden är 64 px vid vanlig
		 * text och 191 px vid 200 %, där antalet och knappen tar var sin rad.
		 * 7rem ger 112 px respektive 224 px. Testet mäter att den räcker.
		 */
		--period-summary-focus-gap: 7rem;
		/*
		 * Vid 320 px bredd och 200 % text går kortet 4 px utanför skärmen: 309
		 * px i en vy på 305. Felet syns på inledningsraden, men sitter inte
		 * där. Kortet är ett rutnät med en kolumn, och kolumnen kan aldrig bli
		 * smalare än kortets minsta innehållsbredd — det bredaste ord som inte
		 * kan brytas. Uppmätt blir den 274,6 px mot en innehållsyta på 237, och
		 * den hålls uppe av flera långa sammansatta ord, inte av ett enda
		 * element: göms ledtexten sjunker kolumnen bara till 253,9. Därför
		 * tillåts brytning inuti ord i hela kortet. Regeln ärvs, men verkar
		 * bara på ord som annars inte ryms; ingenting klipps, ingen text
		 * ändras och ingen tryckyta krymper.
		 */
		overflow-wrap: anywhere;
	}

	.period-summary,
	.period-summary-select,
	.period-summary-review,
	.period-summary-result {
		display: grid;
		gap: 0.85rem;
	}

	h2,
	h3,
	h4,
	p,
	ol {
		margin: 0;
	}

	h3 {
		font-size: 1.1rem;
	}

	h4 {
		font-size: 1rem;
	}

	h3:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 4px;
	}

	.period-summary-lead {
		line-height: 1.6;
	}

	/* Läsbar radlängd på breda skärmar. */
	.period-summary p,
	.period-summary li {
		max-width: 68ch;
	}

	.period-summary-result {
		padding: 1rem;
		border: 1px solid hsl(var(--border));
		border-radius: 0.75rem;
		background: hsl(var(--surface-soft, var(--muted)));
		line-height: 1.65;
	}

	.period-summary-prose {
		display: grid;
		gap: 0.9rem;
		font-size: 1.02rem;
		line-height: 1.75;
	}

	.period-summary-prose p {
		overflow-wrap: anywhere;
	}

	.period-summary-question {
		font-weight: 600;
	}

	.period-summary-sources {
		color: hsl(var(--muted-foreground));
		font-size: 0.9em;
	}

	/* Tryckytan förstoras utan att radavståndet i löptexten ändras. */
	.period-summary-sources a {
		display: inline-block;
		white-space: nowrap;
		padding-block: 0.6rem;
		margin-block: -0.6rem;
		color: inherit;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.period-summary-entries {
		display: grid;
		gap: 0.75rem;
		padding: 0.75rem;
		list-style: none;
		border: 1px solid hsl(var(--border));
		border-radius: 0.75rem;
		background: hsl(var(--surface));
	}

	/* display: grid ovan vinner annars över hidden-attributet. */
	.period-summary-entries[hidden] {
		display: none;
	}

	/* Listan inuti ett månadskort har redan kortets ram runt sig. */
	.period-summary-entries-nested {
		border: 0;
		border-top: 1px solid hsl(var(--border));
		border-radius: 0;
		background: none;
	}

	.period-summary-entries li {
		display: grid;
		gap: 0.2rem;
	}

	.period-summary-entries li + li {
		padding-top: 0.75rem;
		border-top: 1px solid hsl(var(--border));
	}

	.period-summary-entry-toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		min-height: 44px;
		font-size: 0.9rem;
	}

	.period-summary-entry-toggle input {
		width: 1.15rem;
		height: 1.15rem;
	}

	.period-summary-entry-omitted .period-summary-entry-text {
		opacity: 0.45;
		text-decoration: line-through;
	}

	.period-summary-entry-text {
		line-height: 1.55;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.period-summary-entry-meta,
	.period-summary-note,
	.period-summary-message {
		font-size: 0.9rem;
		color: hsl(var(--muted-foreground));
	}

	/* Två rader i urvalet, hela texten i granskningen eller på begäran. */
	.period-summary-entry-clamped {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}

	/* Textknapp med full tryckyta utan att se ut som en knapp. */
	.period-summary-link {
		justify-self: start;
		min-height: 44px;
		padding: 0 0.15rem;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-size: 0.9rem;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.period-summary-link:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.period-summary-select-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.2rem 1rem;
	}

	/*
	 * Tangentbordsfokus får aldrig hamna under den kompakta raden. Marginalen
	 * måste sitta på det som faktiskt fokuseras: webbläsaren rullar fram det
	 * elementet, inte dess behållare. Enbart behållarna räckte inte för
	 * kryssrutan i det sista månadskortet.
	 */
	.period-summary-month,
	.period-summary-entries li,
	.period-summary-select :is(input, button, label) {
		scroll-margin-block-end: var(--period-summary-focus-gap);
	}

	.period-summary-months {
		display: grid;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.period-summary-month {
		border: 1px solid var(--period-summary-structural-border);
		border-radius: 0.75rem;
		background: hsl(var(--surface));
	}

	/* Vid 200 % text ryms inte namn och antal på samma rad. Utan brytning
	   sätter raden kortets minsta bredd och hela sidan flödar över. */
	.period-summary-month-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		padding-left: 0.75rem;
	}

	.period-summary-month-pick {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		min-width: 0;
		min-height: 44px;
		cursor: pointer;
	}

	.period-summary-month-pick input {
		width: 1.15rem;
		height: 1.15rem;
	}

	.period-summary-month-name {
		font-weight: 600;
	}

	.period-summary-month-toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
		margin-left: auto;
		padding: 0 0.75rem;
		border: 0;
		border-radius: 0.6rem;
		background: none;
		color: hsl(var(--muted-foreground));
		font: inherit;
		font-size: 0.88rem;
		white-space: nowrap;
		cursor: pointer;
	}

	.period-summary-chevron {
		width: 0.5rem;
		height: 0.5rem;
		border-right: 2px solid currentColor;
		border-bottom: 2px solid currentColor;
		transform: translateY(-2px) rotate(45deg);
	}

	.period-summary-chevron-open {
		transform: translateY(2px) rotate(225deg);
	}

	/*
	 * Kompakt rad med bara antal och åtgärd, så att godkännandet går att nå utan
	 * att rulla förbi listan. sticky, inte fixed: raden ligger kvar i flödet och
	 * kan därför aldrig täcka navigationen eller den akuta hjälpen.
	 */
	.period-summary-sticky {
		position: sticky;
		bottom: 0;
		z-index: 1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		/*
		 * Mellanrummet i sidled är 0,5rem och inte 1rem därför att raden annars
		 * bryts på en 320 px bred skärm: antalet mäter 115 px, knappen 143 px,
		 * och radens bredd är 271 px. Med 1rem behövs 275 px — fyra för mycket,
		 * och raden går från 68 px till 103 px. Med 0,5rem behövs 266,5 px.
		 * Ingen text och ingen tryckyta är krympt; bara luften mellan dem.
		 */
		gap: 0.5rem;
		padding: 0.6rem 0 calc(0.6rem + env(safe-area-inset-bottom, 0px));
		border-top: 1px solid var(--period-summary-structural-border);
		background: hsl(var(--surface));
	}

	.period-summary-sticky-count {
		font-size: 0.95rem;
		font-weight: 600;
		white-space: nowrap;
	}

	.period-summary-sticky-count small {
		display: block;
		font-size: 0.78rem;
		font-weight: 400;
		color: hsl(var(--muted-foreground));
	}

	/* På mycket låga skärmar tar raden för stor andel, då får den följa med. */
	/*
	 * Två vägar till samma sak: på en låg skärm är en fastnålad rad i vägen
	 * även vid vanlig text, och när raden mätts till mer än 30 % av vyn är den
	 * det oavsett skärmhöjd. I båda fallen ligger den kvar i flödet, där den
	 * går att rulla fram utan att skymma något.
	 */
	@media (max-height: 520px) {
		.period-summary-sticky {
			position: static;
		}
	}

	.period-summary-sticky-flow {
		position: static;
	}

	.period-summary-message:empty {
		display: none;
	}

	/* Hela etiketten är tryckytan. På breda skärmar ryms texten på en rad, så
	   utan en minsta höjd blir ytan bara 24 px. */
	.period-summary-confirmation {
		display: flex;
		align-items: flex-start;
		min-height: 44px;
		padding-block: 0.35rem;
		gap: 0.55rem;
		line-height: 1.5;
	}

	.period-summary-confirmation input {
		flex: none;
		width: 1.15rem;
		height: 1.15rem;
		margin-top: 0.2rem;
	}

	.period-summary-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}

	button {
		min-height: 44px;
	}
</style>
