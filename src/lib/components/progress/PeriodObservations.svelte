<script lang="ts">
	import type { ProgressWindow } from '$lib/progress-window';
	import { HELPFUL_REMINDER_LABELS, HELPFUL_REMINDER_OPTIONS } from '$lib/progress-helpful-reminders';

	import type { PeriodComparison } from '$lib/progress-mood';

	let { windows, days, truncated, comparison }: {
		windows: ProgressWindow[];
		comparison: PeriodComparison | null;
		days: number;
		truncated: boolean;
	} = $props();

	const date = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	const number = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
	const range = (part: ProgressWindow) => date.format(new Date(part.start)) + ' – ' + date.format(new Date(part.end));
	const first = $derived(windows[0]);
	const last = $derived(windows.at(-1));
	const hasMood = $derived(windows.some(part => part.samples > 0));
	const position = (value: number) => ((value - 1) / 9 * 100) + '%';
	let helpToggle = $state<HTMLElement>();
	let choices = $state<string[]>([]);
	const saved = $derived(HELPFUL_REMINDER_OPTIONS.map(item => {
		const parts = windows.map(part => ({
			label: range(part),
			count: part.helpful?.find(mark => mark.item === item)?.count ?? 0
		})).filter(part => part.count > 0);
		return { item, parts, total: parts.reduce((sum, part) => sum + part.count, 0) };
	}).filter(row => row.total > 0));
	const selected = $derived(HELPFUL_REMINDER_OPTIONS.map(item => ({
		label: HELPFUL_REMINDER_LABELS[item],
		parts: windows.filter(part => choices.includes(part.start + item)).map(range)
	})).filter(item => item.parts.length));
</script>

<div class="observations" data-testid="period-observations">
	<strong>Observationer utan AI · {days} dagar</strong>
	<h2 id="observations-title">Ditt mående över tid</h2>
	{#if truncated}
		<p>Alla anteckningar fick inte plats i underlaget. Därför visas ingen jämförelse för perioden.</p>
	{:else if first && last}
		{#if hasMood}
			<p>Varje punkt visar snittet av dina dagsmedelvärden på skalan 1 till 10. Varje dag med svar väger lika mycket. Strecket mellan lägsta och högsta svar visar hur svaren varierade. Dagar utan svar räknas inte med.</p>
			<ol aria-label="Självrapporterat mående">
				{#each windows as part}
					<li>
						<b>{range(part)}</b>
						{#if part.mean !== null}
							<span>{number.format(part.mean)} av 10</span>
							<div class="scale" aria-hidden="true">
								{#if part.range}
									<div class="span" style:left={position(part.range.min)} style:right={position(11 - part.range.max)}></div>
								{/if}
								<i style:left={position(part.mean)}></i>
							</div>
							<small>{part.samples} svar under {part.days} {part.days === 1 ? 'dag' : 'dagar'}{#if part.range && part.range.min !== part.range.max} · {number.format(part.range.min)} till {number.format(part.range.max)}{/if}</small>
						{:else}
							<span>Inga svar</span>
						{/if}
					</li>
				{/each}
			</ol>
			{#if comparison}
				<p>Snittet var {number.format(comparison.firstAverage)} under {comparison.firstLabel} och {number.format(comparison.lastAverage)} under {comparison.lastLabel}. Siffrorna säger inte vad som påverkade ditt mående.</p>
			{:else}
				<p>Det finns få svar i början eller slutet. Enstaka dagar kan väga tungt i snittet.</p>
			{/if}
		{:else}
			<p>Det finns inga skattningar av ditt mående under de här {days} dagarna.</p>
		{/if}
		{#if first.themes.length}
			<h3>Hur ofta teman återkom</h3>
			<p>Antal anteckningar med temat av alla med text. Ord och taggar kan ge träffar som inte stämmer för dig.</p>
			{#each first.themes as theme, index}
				<details>
					<summary>{theme.label}</summary>
					<ul>
						{#each windows as part}
							<li><span>{range(part)}</span>
								{#if part.entries}
									<b>{part.themes[index].count} av {part.entries}</b>
								{:else}
									<span>Ingen text</span>
								{/if}
							</li>
						{/each}
					</ul>
				</details>
			{/each}
		{/if}
		{#if saved.length}
			<section aria-labelledby="saved-helpful-title" data-testid="saved-helpful">
				<h3 id="saved-helpful-title">Det du markerat som hjälpsamt i dagboken</h3>
				<p>Här räknas bara dina egna val. Ett inlägg kan ha flera markeringar.</p>
				{#each saved as row (row.item)}
					<details>
						<summary>{HELPFUL_REMINDER_LABELS[row.item]} · {row.total} inlägg</summary>
						<ul>
							{#each row.parts as part}
								<li><span>{part.label}</span><b>{part.count} inlägg</b></li>
							{/each}
						</ul>
					</details>
				{/each}
			</section>
		{/if}
		<details>
			<summary bind:this={helpToggle}>Vad upplevde du som hjälpsamt?</summary>
			<p>Här kan du prova dig fram. Valen här försvinner vid omladdning eller periodbyte. Vill du spara något som hjälpte kan du markera det när du skriver ett nytt dagboksinlägg.</p>
			{#each windows as part}
				<details>
					<summary>{range(part)}</summary>
					<fieldset>
						<legend>Det här hjälpte mig {range(part)}</legend>
						{#each HELPFUL_REMINDER_OPTIONS as item}
							<label><input type="checkbox" autocomplete="off" value={part.start + item} bind:group={choices} />
								{HELPFUL_REMINDER_LABELS[item]}</label>
						{/each}
					</fieldset>
				</details>
			{/each}
			<div aria-live="polite">
				{#if selected.length}
					<h3>Dina tillfälliga val</h3>
					{#each selected as item}
						<p><b>{item.label}</b> · {item.parts.length} av {windows.length} delar<br />{item.parts.join(', ')}</p>
					{/each}
					<button type="button" class="auth-button" onclick={() => { choices = []; helpToggle?.focus(); }}>Rensa tillfälliga val</button>
				{/if}
			</div>
		</details>
	{/if}
</div>

<style>
	.observations { display: grid; gap: 0.85rem; overflow-wrap: anywhere; min-width: 0; line-height: 1.55; }
	h2, h3, p, ol, ul { margin: 0; }
	strong, small { font-size: 0.9rem; }
	ol, ul { list-style: none; padding: 0; }
	li { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem; padding: 0.55rem 0; }
	small { width: 100%; }
	.scale { width: 100%; height: 5px; background: hsl(var(--border)); border-radius: 1rem; margin: 0.35rem 0.55rem; position: relative; }
	.span { position: absolute; height: 100%; background: currentColor; border-radius: inherit; opacity: 0.7; }
	i { position: absolute; top: 50%; transform: translate(-50%, -50%); width: 15px; height: 15px; border-radius: 50%; background: currentColor; }
	details { border-top: 1px solid hsl(var(--border)); min-width: 0; }
	summary { font-weight: 600; cursor: pointer; padding: 0.8rem 0; }
	details p { margin-bottom: 0.8rem; }
	fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
	label { display: flex; align-items: center; gap: 0.65rem; min-height: 44px; cursor: pointer; }
	input { width: 1.15rem; height: 1.15rem; }
	:focus-visible { outline: 3px solid currentColor; outline-offset: 3px; }
</style>
