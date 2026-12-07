<script lang="ts">
	import { onMount, tick } from 'svelte';
	import ConsentGate from '$lib/components/ConsentGate.svelte';
	import {
		EVENING_CHECKIN_FLOW_VERSION,
		EVENING_THEMES,
		getEveningParkingBuckets,
		getEveningParkingPrompt,
		MAX_EVENING_THOUGHT_LENGTH,
		canAdvanceEveningFlow,
		type EveningParkingBucket,
		type EveningThemeId
	} from '$lib/evening-checkin';
	import {
		grantSensitiveConsent,
		hasSensitiveConsent,
		SENSITIVE_CONSENT_HEADER,
		SENSITIVE_CONSENT_VERSION,
		type HealthConsentRecord
	} from '$lib/consent';
	import { supabase } from '$lib/supabase';
	import {
		isEveningInteriorMemory,
		type EveningInteriorMemory
	} from '$lib/evening-interior-memory';
	import { getEveningNextStepPrompt, getEveningNextSteps } from '$lib/evening-next-steps';

	let { oncomplete = (_saved: boolean, _memory?: EveningInteriorMemory) => {} }: {
		oncomplete?: (saved: boolean, memory?: EveningInteriorMemory) => void;
	} = $props();

	type Step = 1 | 2 | 3 | 4;

	let step = $state<Step>(1);
	let themeId = $state<EveningThemeId | null>(null);
	// Steg tre följer temat: en lugn kväll ska inte få frågan vad som ska lösas.
	const parkingBuckets = $derived(getEveningParkingBuckets(themeId));
	const parkingPrompt = $derived(getEveningParkingPrompt(themeId));
	let thought = $state('');
	let parkingBucket = $state<EveningParkingBucket | null>(null);
	let hasHealthDataConsent = $state(false);
	let consentLoading = $state(true);
	let saving = $state(false);
	let saveError = $state('');
	let saved = $state(false);
	let finishedWithoutSaving = $state(false);
	let stepHeading = $state<HTMLElement | null>(null);
	// Rent lokalt val. Att stanna kvar sparas inte, mäts inte och navigerar
	// ingenstans - det tystar bara nästa steg för den här stunden.
	let stayingHere = $state(false);
	// Avslutet hade tidigare en hemlänk till gamla dashboarden. Sedan
	// Kvällstugan själv blev startplatsen skulle den länken bara ha navigerat
	// till samma route den redan visas på, så den ersätts av ett rent lokalt
	// stäng-val i stället - ingen navigation, ingen sparning, ingen mätning.
	let closed = $state(false);

	function goToStep(next: Step) {
		step = next;
		saveError = '';
		void tick().then(() => stepHeading?.focus());
	}

	// Byter man tema efter att ha valt i steg tre kan det valet höra till den
	// andra uppsättningen. Då nollställs det hellre än följer med till en fråga
	// där det inte fanns.
	function selectTheme(next: EveningThemeId) {
		themeId = next;
		if (parkingBucket && !getEveningParkingBuckets(next).some((b) => b.id === parkingBucket)) {
			parkingBucket = null;
		}
	}

	function continueFromTheme() {
		if (!canAdvanceEveningFlow(1, { themeId, parkingBucket })) return;
		goToStep(2);
	}

	function continueFromThought() {
		goToStep(3);
	}

	function continueFromParking() {
		if (!canAdvanceEveningFlow(3, { themeId, parkingBucket })) return;
		goToStep(4);
	}

	async function persistUserConsent(consent: HealthConsentRecord) {
		const { error } = await supabase.auth.updateUser({
			data: { health_data_processing_consent: consent }
		});
		if (!error) await supabase.auth.refreshSession();
	}

	function acceptHealthConsent() {
		const consent = grantSensitiveConsent();
		hasHealthDataConsent = true;
		void persistUserConsent(consent);
	}

	function finishWithoutSaving() {
		finishedWithoutSaving = true;
		oncomplete(false);
	}

	// Ångerväg tillbaka från avslutet utan sparning. Svaren ligger kvar i state,
	// så det enda som behövs är att öppna avslutet igen och lämna tillbaka
	// fokus - ingenting behöver skrivas om och ingenting sparas här.
	function returnToAnswers() {
		finishedWithoutSaving = false;
		saveError = '';
		void tick().then(() => stepHeading?.focus());
	}

	async function saveAndFinish() {
		if (!themeId || !parkingBucket || saving || saved || finishedWithoutSaving) return;
		saving = true;
		saveError = '';

		try {
			const response = await fetch('/api/evening-checkins', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					[SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION
				},
				body: JSON.stringify({
					themeId,
					thought: thought.trim() || null,
					parkingBucket,
					flowVersion: EVENING_CHECKIN_FLOW_VERSION
				})
			});
			const payload = (await response.json().catch(() => null)) as {
				error?: string;
				interiorMemory?: unknown;
			} | null;

			if (!response.ok) {
				saveError = payload?.error ?? 'Kunde inte spara just nu. Du kan fortfarande avsluta utan att spara.';
				return;
			}

			saved = true;
			oncomplete(
				true,
				isEveningInteriorMemory(payload?.interiorMemory) ? payload.interiorMemory : undefined
			);
		} catch {
			saveError = 'Kunde inte nå servern. Du kan fortfarande avsluta utan att spara.';
		} finally {
			saving = false;
		}
	}

	onMount(async () => {
		const {
			data: { session }
		} = await supabase.auth.getSession();
		hasHealthDataConsent = hasSensitiveConsent(session?.user.user_metadata);
		consentLoading = false;
	});
</script>

{#if consentLoading}
	<p class="evening-loading">Laddar kvällsincheckningen…</p>
{:else if !hasHealthDataConsent}
	<ConsentGate
		title="Innan du börjar"
		dataLabel="Det du väljer eller skriver i kvällsincheckningen"
		serviceLabel="MittPsyke om du väljer att spara kvällsincheckningen"
		onAccept={acceptHealthConsent}
	/>
{:else}
	<section class="evening-flow" aria-labelledby="evening-flow-title">
		<p class="evening-step" aria-live="polite">Steg {step} av 4</p>

		{#if step === 1}
			<div class="evening-step-content">
				<h2 id="evening-flow-title" bind:this={stepHeading} tabindex="-1">Hur är det ikväll?</h2>
				<!-- Beskriver bara det som faktiskt händer. Payoffen nämns först vid
					 sparvalet nedan, där den är relevant - se evening-checkin-copy.test.ts. -->
				<p class="evening-hint">Ingenting sparas förrän du själv väljer det.</p>
				<div class="evening-options" aria-label="Välj det som passar bäst">
					{#each EVENING_THEMES as theme}
						<button
							type="button"
							class:selected={themeId === theme.id}
							aria-pressed={themeId === theme.id}
							onclick={() => selectTheme(theme.id)}
						>
							{theme.label}
						</button>
					{/each}
				</div>
				<button class="evening-primary" type="button" disabled={!themeId} onclick={continueFromTheme}>
					Fortsätt
				</button>
			</div>
		{:else if step === 2}
			<div class="evening-step-content">
				<h2 id="evening-flow-title" bind:this={stepHeading} tabindex="-1">Vad tar mest plats just nu?</h2>
				<p class="evening-hint">Några ord räcker. Du kan också lämna det tomt.</p>
				<label class="sr-only" for="evening-thought">Vad tar mest plats just nu?</label>
				<textarea
					id="evening-thought"
					bind:value={thought}
					maxlength={MAX_EVENING_THOUGHT_LENGTH}
					rows="5"
					placeholder="Skriv om du vill…"
				></textarea>
				<div class="evening-actions">
					<button class="evening-secondary" type="button" onclick={() => goToStep(1)}>Tillbaka</button>
					<button class="evening-primary" type="button" onclick={continueFromThought}>Fortsätt</button>
				</div>
			</div>
		{:else if step === 3}
			<div class="evening-step-content">
				<h2 id="evening-flow-title" bind:this={stepHeading} tabindex="-1">{parkingPrompt}</h2>
				<div class="evening-options" aria-label="Välj en lugn riktning för ikväll">
					{#each parkingBuckets as bucket}
						<button
							type="button"
							class:selected={parkingBucket === bucket.id}
							aria-pressed={parkingBucket === bucket.id}
							onclick={() => (parkingBucket = bucket.id)}
						>
							{bucket.label}
						</button>
					{/each}
				</div>
				<div class="evening-actions">
					<button class="evening-secondary" type="button" onclick={() => goToStep(2)}>Tillbaka</button>
					<button class="evening-primary" type="button" disabled={!parkingBucket} onclick={continueFromParking}>
						Fortsätt
					</button>
				</div>
			</div>
		{:else}
			<div class="evening-step-content evening-finish">
				<h2 id="evening-flow-title" bind:this={stepHeading} tabindex="-1">Det räcker för ikväll.</h2>
				<p>Du behöver inte bära allt färdigt just nu.</p>
				{#if saved}
					<p class="evening-saved" role="status">Kvällens avtryck finns kvar.</p>
					<!-- Frivilliga nästa steg. Inget av dem är markerat som rekommenderat,
						 och "bara vara här" leder medvetet ingenstans. -->
					<div class="evening-next">
						{#if stayingHere}
							<p class="evening-next-resting" role="status">Då stannar vi här.</p>
						{:else}
							<p class="evening-next-prompt">{getEveningNextStepPrompt(themeId)}</p>
							<ul class="evening-next-list">
								{#each getEveningNextSteps(themeId) as nextStep (nextStep.id)}
									<li>
										{#if nextStep.href}
											<a class="evening-next-link" href={nextStep.href}>{nextStep.label}</a>
										{:else}
											<button
												class="evening-next-link evening-next-stay"
												type="button"
												onclick={() => (stayingHere = true)}
											>
												{nextStep.label}
											</button>
										{/if}
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{:else if finishedWithoutSaving}
					<p class="evening-hint" role="status">Inget från den här stunden har sparats.</p>
					<div class="evening-actions">
						<button class="evening-secondary" type="button" onclick={returnToAnswers}>
							Tillbaka till dina svar
						</button>
					</div>
				{:else}
					<p class="evening-hint">Inget sparas om du avslutar utan att spara.</p>
					<!-- Sant sedan "Kvällar över tid" finns på Framsteg: sparade kvällar
					     räknas där på tema och kvällsval. Formuleringen lovar ingen
					     insikt, bara att det som återkommer kan bli synligt. Tanken du
					     skriver läses inte av den sektionen. -->
					<p class="evening-hint">
						Sparade kvällar samlas i Återblick, där det som återkommer kan börja synas med tiden.
					</p>
					<div class="evening-actions evening-actions--stacked">
						<button class="evening-primary" type="button" disabled={saving} onclick={saveAndFinish}>
							{saving ? 'Sparar…' : 'Spara kvällsincheckningen'}
						</button>
						<button class="evening-secondary" type="button" disabled={saving} onclick={finishWithoutSaving}>
							Avsluta utan att spara
						</button>
					</div>
				{/if}
				{#if saveError}
					<p class="evening-error" role="alert">{saveError}</p>
				{/if}
				<!-- Den här knappen visas redan på Kvällstugan, som är Mitt Hem - en
				     länk dit hade bara navigerat till samma sida. Stäng är därför ett
				     rent lokalt val som tystar avslutet utan att lämna stugan, samma
				     mönster som "Bara vara här en stund" ovan. -->
				{#if closed}
					<p class="evening-closed" role="status">Du är kvar i Kvällstugan.</p>
				{:else}
					<button class="evening-home-link" type="button" onclick={() => (closed = true)}>
						Stäng
					</button>
				{/if}
			</div>
		{/if}
	</section>
{/if}

<style>
	.evening-loading,
	.evening-flow {
		font-family: var(--font-body);
	}

	.evening-flow {
		padding: clamp(1.1rem, 4vw, 1.8rem);
		border: 1px solid rgb(237 222 194 / 0.28);
		border-radius: 1.2rem;
		background: linear-gradient(145deg, rgb(55 38 29 / 0.96), rgb(28 23 22 / 0.97));
		box-shadow: 0 18px 42px rgb(22 15 12 / 0.28);
		backdrop-filter: blur(8px);
		color: #f7f3eb;
	}

	.evening-step {
		margin: 0 0 1.1rem;
		color: rgb(235 223 200 / 0.72);
		font-size: 0.78rem;
		font-weight: 700;
		letter-spacing: 0.07em;
		text-transform: uppercase;
	}

	.evening-step-content {
		display: grid;
		gap: 0.85rem;
	}

	.evening-step-content h2 {
		margin: 0;
		font-family: var(--font-heading);
		font-size: clamp(1.35rem, 3vw, 1.7rem);
		line-height: 1.18;
	}

	.evening-step-content h2:focus-visible {
		outline: 2px solid #f5c878;
		outline-offset: 4px;
	}

	.evening-hint,
	.evening-finish p {
		margin: 0;
		color: rgb(240 235 225 / 0.8);
		font-size: 0.94rem;
		line-height: 1.55;
	}

	.evening-options {
		display: grid;
		gap: 0.6rem;
	}

	.evening-options button,
	.evening-primary,
	.evening-secondary,
	.evening-home-link {
		min-height: 44px;
		border-radius: 0.8rem;
		font: inherit;
		font-weight: 650;
		line-height: 1.3;
	}

	.evening-options button {
		width: 100%;
		padding: 0.8rem 0.9rem;
		border: 1px solid rgb(238 225 202 / 0.24);
		background: rgb(255 255 255 / 0.06);
		color: inherit;
		text-align: left;
		cursor: pointer;
		transition: background-color 160ms ease, border-color 160ms ease;
	}

	.evening-options button:hover,
	.evening-options button:focus-visible,
	.evening-options button.selected {
		border-color: rgb(245 200 120 / 0.78);
		background: rgb(245 200 120 / 0.15);
		outline: none;
	}

	textarea {
		width: 100%;
		min-height: 8rem;
		padding: 0.85rem 0.9rem;
		border: 1px solid rgb(238 225 202 / 0.28);
		border-radius: 0.8rem;
		background: rgb(255 255 255 / 0.07);
		color: inherit;
		font: inherit;
		line-height: 1.5;
		resize: vertical;
	}

	textarea::placeholder { color: rgb(240 235 225 / 0.52); }
	textarea:focus-visible { outline: 2px solid #f5c878; outline-offset: 2px; }

	.evening-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
		margin-top: 0.25rem;
	}

	.evening-primary,
	.evening-secondary {
		padding: 0.72rem 1rem;
		cursor: pointer;
	}

	.evening-primary {
		border: 1px solid #efc171;
		background: #efc171;
		color: #2b2116;
	}

	.evening-secondary {
		border: 1px solid transparent;
		background: transparent;
		color: rgb(240 235 225 / 0.82);
		text-decoration: underline;
		text-underline-offset: 0.18em;
	}

	.evening-primary:hover:not(:disabled) { background: #f7d28f; }
	.evening-primary:focus-visible,
	.evening-secondary:focus-visible,
	.evening-home-link:focus-visible {
		outline: 2px solid #f5c878;
		outline-offset: 2px;
	}
	.evening-primary:disabled,
	.evening-secondary:disabled { opacity: 0.55; cursor: default; }

	.evening-actions--stacked { display: grid; }
	.evening-saved { color: #d9edc8 !important; font-weight: 650; }
	.evening-error { margin: 0; color: #ffd1cb; font-size: 0.9rem; line-height: 1.45; }

	.evening-home-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: fit-content;
		margin-top: 0.45rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: #f7f3eb;
		text-decoration: underline;
		text-underline-offset: 0.18em;
		cursor: pointer;
	}

	.evening-closed {
		margin-top: 0.45rem;
		color: rgb(240 235 225 / 0.82);
		font-size: 0.94rem;
		line-height: 1.5;
	}

	/* Nästa steg. Lågmält och likvärdigt: inget alternativ är visuellt
	   framhävt, så inget läses som det rekommenderade valet. */
	.evening-next {
		margin-top: 0.9rem;
		padding-top: 0.9rem;
		border-top: 1px solid rgb(238 225 202 / 0.18);
	}

	.evening-next-prompt {
		margin: 0 0 0.55rem;
		font-size: 0.95rem;
		line-height: 1.5;
	}

	.evening-next-list {
		display: grid;
		gap: 0.45rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Alla tre alternativen är verkliga val och ser därför likadana ut. Att
	   stanna kvar är en knapp som byter lokalt läge, inte en död etikett. */
	.evening-next-link {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: 44px;
		margin: 0;
		padding: 0.6rem 0.9rem;
		border: 1px solid rgb(238 225 202 / 0.24);
		border-radius: 0.8rem;
		background: rgb(255 255 255 / 0.06);
		color: inherit;
		font: inherit;
		line-height: 1.35;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}

	.evening-next-link:hover,
	.evening-next-link:focus-visible {
		background: rgb(255 255 255 / 0.1);
	}

	.evening-next-resting {
		margin: 0;
		font-size: 0.95rem;
		line-height: 1.5;
		opacity: 0.9;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	@media (max-width: 640px) {
		.evening-actions { display: grid; }
		.evening-primary,
		.evening-secondary { width: 100%; }
	}

	@media (prefers-reduced-motion: reduce) {
		.evening-options button,
		.evening-primary { transition: none; }
	}
</style>
