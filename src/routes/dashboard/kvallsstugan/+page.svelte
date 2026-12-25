<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import SEO from '$lib/components/SEO.svelte';
	import CompanionPose from '$lib/components/CompanionPose.svelte';
	import DraftContinuityCard from '$lib/components/DraftContinuityCard.svelte';
	import LocalEntriesImportPrompt from '$lib/components/LocalEntriesImportPrompt.svelte';
	import EveningCheckinFlow from '$lib/components/evening/EveningCheckinFlow.svelte';
	import SleepModePanel from '$lib/components/evening/SleepModePanel.svelte';
	import AdventCalendarDialog from '$lib/components/evening/AdventCalendarDialog.svelte';
	import ChristmasCabinDetails from '$lib/components/evening/ChristmasCabinDetails.svelte';
	import { getAdventDay } from '$lib/christmas-advent';
	import { createMotionAwareness } from '$lib/motionAwareness.svelte';
	import WorldColoringExercise from '$lib/components/WorldColoringExercise.svelte';
	import AmbientWorld from '$lib/components/world/AmbientWorld.svelte';
	import CompanionDailyCard from '$lib/components/world/CompanionDailyCard.svelte';
	import CompanionWorldResponse from '$lib/components/world/CompanionWorldResponse.svelte';
	import WaterLayer from '$lib/components/world/WaterLayer.svelte';
	import { createCompanionDailyQuestionState } from '$lib/companionDailyQuestionState.svelte';
	import type { SleepStage } from '$lib/evening-sleep-mode';
	import type { CompanionPosePreference } from '$lib/companionPoseState';
	import {
		isEveningInteriorMemoryEligible,
		shouldIntroduceEveningInteriorBlanket,
		shouldIntroduceEveningInteriorRug,
		type EveningInteriorMemory
	} from '$lib/evening-interior-memory';
	import type { LivingWorldEffect } from '$lib/worldScene';
	import {
		COMPANION,
		getProgressCompanionDayState
	} from '$lib/progressCompanion';
	import { getLivingWorldScene, type LivingWorldScene } from '$lib/worldScene';
	import { getEveningLampCssVariables } from '$lib/evening-lamp';
	import type { CompanionDailyState } from '$lib/companionDailyQuestion';
	import { getCompanionBond, getCompanionBondLevel } from '$lib/companionBond';
	import { recordCreativeMoment } from '$lib/creative-moments';
	import { supabase } from '$lib/supabase';

	// Kvällstugan har en egen scenbild: personen är inbakad i soffan i samma
	// perspektiv som möbeln. Därmed behöver vi inte lägga en frilagd kropp ovanpå
	// soffans ryggstöd eller ändra följeslagarens lokala placering.
	const CABIN_IMAGE = '/images/scenes/cabin-interior-evening-resting-veranda-v1.webp';
	const CABIN_SRCSET = [
		'/images/scenes/cabin-interior-evening-resting-veranda-v1-800.webp 800w',
		'/images/scenes/cabin-interior-evening-resting-veranda-v1-1200.webp 1200w',
		'/images/scenes/cabin-interior-evening-resting-veranda-v1.webp 1672w'
	].join(', ');
	const CHRISTMAS_IMAGE = '/images/evening/interior/christmas/christmas-cabin-interior.webp';
	const CHRISTMAS_SRCSET = [
		'/images/evening/interior/christmas/christmas-cabin-interior-800.webp 800w',
		'/images/evening/interior/christmas/christmas-cabin-interior-1200.webp 1200w',
		`${CHRISTMAS_IMAGE} 1672w`
	].join(', ');

	// Sovsäcken är ett permanent scenobjekt och delar placeringsram med sin
	// hotspot. Den är inte kopplad till progression eller EveningInteriorMemory.
	const SLEEPING_BAG_ASSET = '/images/evening/interior/sleeping-bag-v1.webp';

	// Verandan är samma plats, sedd utifrån dörren. Den ligger i samma
	// scencontainer som interiören och delar dygnsrytm och world-state - det är
	// ett vybyte, inte en ny route.
	const VERANDA_IMAGE = '/images/scenes/cabin-veranda-evening-v1.webp';
	const VERANDA_SRCSET = [
		'/images/scenes/cabin-veranda-evening-v1-800.webp 800w',
		'/images/scenes/cabin-veranda-evening-v1-1200.webp 1200w',
		'/images/scenes/cabin-veranda-evening-v1.webp 1672w'
	].join(', ');
	const CHRISTMAS_VERANDA_IMAGE = '/images/evening/interior/christmas/christmas-cabin-veranda.webp';
	const CHRISTMAS_VERANDA_SRCSET = [
		'/images/evening/interior/christmas/christmas-cabin-veranda-800.webp 800w',
		'/images/evening/interior/christmas/christmas-cabin-veranda-1200.webp 1200w',
		`${CHRISTMAS_VERANDA_IMAGE} 1672w`
	].join(', ');

	// Samma vattenringar som på /framsteg: klassen `.water-ripple-loop` och
	// keyframen `waterRing` bor kvar i WaterLayer.svelte - här definieras bara
	// var de ligger inne i fönstrets sjövy. Route-lokala i stället för i
	// worldScene.ts, eftersom koordinaterna hör till interiörbilden och inte till
	// den globala sjöscenen.
	//
	// Två emitters i stället för /framstegs tre, och längre durations (~2x), så
	// ringarna kommer sällan och expanderar mjukare - sjön ska leva lite utanför,
	// inte dra blicken från kvällsincheckningen. Koordinaterna är procent av
	// `.cabin-lake-view`, och `.water-ripple-loop` centrerar sig själv på dem.
	const LAKE_RIPPLES: LivingWorldEffect[] = [
		{
			id: 'cabin-lake-ripple-one',
			kind: 'water',
			enabled: true,
			className: 'water-ripple-loop',
			x: 33,
			y: 44,
			width: 20,
			height: 36,
			durationMs: 7_600,
			delayMs: 0,
			opacity: 0.38,
			scale: 1
		},
		{
			id: 'cabin-lake-ripple-two',
			kind: 'water',
			enabled: true,
			className: 'water-ripple-loop',
			x: 70,
			y: 60,
			width: 16,
			height: 30,
			durationMs: 9_400,
			delayMs: -3_400,
			opacity: 0.3,
			scale: 0.82
		}
	];

	let { data } = $props<{
		data: {
			companionDaily: CompanionDailyState | null;
			interiorMemory: EveningInteriorMemory;
			hasEveningCheckinToday?: boolean;
			sceneStartedAt: number;
		};
	}>();
	let sceneDate = $state(new Date(untrack(() => data.sceneStartedAt)));
	const dayState = $derived(getProgressCompanionDayState(sceneDate));
	const adventDay = $derived(getAdventDay(sceneDate));
	const isChristmas = $derived(adventDay > 0);
	const motion = createMotionAwareness();
	let adventDialog: { open: () => void; close: () => void } | undefined = $state();
	let adventOpen = $state(false);
	let eveningExit: HTMLAnchorElement | undefined = $state();
	let completionSignal = $state(0);
	let savedInteriorMemory = $state<EveningInteriorMemory | null>(null);
	let interiorMemoryIntroduction = $state(0);
	let interiorRugIntroduction = $state(0);
	let interiorBlanketIntroduction = $state(0);
	let checkinStarted = $state(false);
	let checkinDeclined = $state(false);
	let eveningFlowRegion = $state<HTMLElement | null>(null);
	const interiorMemory = $derived(savedInteriorMemory ?? data.interiorMemory);
	const hasInteriorBook = $derived(interiorMemory.hasBook);
	const hasInteriorRug = $derived(interiorMemory.hasRug);
	const hasInteriorBlanket = $derived(interiorMemory.hasBlanket);
	const hasVeranda = $derived(interiorMemory.hasVeranda);
	const hasEveningCheckinToday = $derived(data.hasEveningCheckinToday ?? false);

	// Lokal scenvy. Ingen route, ingen DB, ingen ny progression - så att
	// Kvällsincheckningens flöde och check-in-state överlever att man går ut och in.
	type SceneView = 'interior' | 'veranda';
	let sceneView = $state<SceneView>('interior');
	const isVerandaView = $derived(sceneView === 'veranda');

	// Sovläge. Rent lokalt tillstånd: ingen persistens, ingen DB, ingen
	// endpoint, ingen analytics. Lämnar man sidan är stunden slut.
	//
	// Deklareras före sceneLabel, som beskriver Sovläget för skärmläsare.
	let sleepStage = $state<SleepStage>('closed');
	let isColoringActivity = $state(false);
	let coloringHeading = $state<HTMLElement | null>(null);
	let creativeMomentSessionId: string | null = null;
	const isSleepMode = $derived(sleepStage === 'active');

	const sceneLabel = $derived(
		isVerandaView
			? 'Ute på Kvällstugans veranda, vid vattnet'
			: isSleepMode
				? 'Sovläge i Kvällstugan: rummet är nedsläckt och ljuset ligger kvar över sovplatsen'
				: 'Inne i Kvällstugan, vid vattnet'
	);

	// Följeslagaren lägger sig först när Sovläge faktiskt är aktivt - inte
	// medan användaren fortfarande väljer.
	//
	// Typen står som annotering och inte som typargument till $derived. Ett
	// typargument hade skrivits med vinkelparentes direkt före typnamnet, och
	// den formen krockar med resting-scene.test.ts: testet klipper ut
	// companion-taggen genom att söka efter taggens inledning som text, och
	// hade då hittat typargumentet i skriptet i stället för taggen i markupen.
	const sleepPosePreference: CompanionPosePreference = $derived(
		isSleepMode ? 'resting' : 'calm'
	);

	function openSleepMode() {
		isColoringActivity = false;
		if (sleepStage === 'closed') sleepStage = 'source';
	}

	function openColoringActivity() {
		sleepStage = 'closed';
		isColoringActivity = true;
		void tick().then(() => coloringHeading?.focus());
	}

	function closeColoringActivity() {
		isColoringActivity = false;
		sleepStage = 'source';
	}

	async function registerWorldColoringMoment() {
		creativeMomentSessionId ??= crypto.randomUUID();
		const result = await recordCreativeMoment(supabase, creativeMomentSessionId);
		if (!result.ok && result.reason === 'save_failed') {
			console.error('[creative-moments] kunde inte spara stund', result.error?.message);
		}
	}

	function startEveningCheckin() {
		checkinStarted = true;
		void tick().then(() => eveningFlowRegion?.focus());
	}

	function declineEveningCheckin() {
		// Rent lokalt för den öppna sidan: inget sparas, mäts eller påverkar världen.
		checkinDeclined = true;
		void tick().then(() => eveningFlowRegion?.focus());
	}

	function setSceneView(next: SceneView) {
		// Verandan får aldrig nås utan behörighet, inte heller via tangentbord.
		if (next === 'veranda' && !hasVeranda) return;
		sceneView = next;
	}

	function openAdvent() {
		if (!adventDialog) return;
		adventDialog.open();
		adventOpen = true;
	}

	$effect(() => {
		if (!isChristmas && adventOpen) {
			adventDialog?.close();
			eveningExit?.focus();
		}
	});

	// Tappar användaren behörigheten hamnar hen alltid inne igen.
	$effect(() => {
		if (!hasVeranda && sceneView !== 'interior') sceneView = 'interior';
	});

	const companionId = COMPANION.id;
	const companionBondLevel = $derived(
		getCompanionBondLevel(getCompanionBond(data.companionDaily?.answeredDayCount ?? 0))
	);

	// Samma dagliga fråga som tidigare bara fanns på Mitt Hem (gamla /dashboard),
	// flyttad hit via den delade hooken - se companionDailyQuestionState.svelte.ts.
	const dailyQuestion = createCompanionDailyQuestionState(() => data.companionDaily);

	async function respondToDailyQuestion(answerId: string | null) {
		if (answerId) {
			// Följeslagaren reagerar direkt, precis som ett svar på checkin-flödet -
			// samma greetingReaction-signal, inget nytt separat spår.
			completionSignal += 1;
		}
		await dailyQuestion.respond(answerId);
	}
	const worldScene = $derived<LivingWorldScene>(
		getLivingWorldScene({
			date: sceneDate,
			features: {
				water: false,
				foliage: false,
				bird: false,
				butterfly: false,
				cloud: true,
				drift: false
			}
		})
	);

	function handleComplete(saved: boolean, savedMemory?: EveningInteriorMemory) {
		completionSignal += 1;
		if (!saved) return;

		const wasBookEligible = interiorMemory.hasBook;
		const wasRugEligible = interiorMemory.hasRug;
		const wasBlanketEligible = interiorMemory.hasBlanket;
		savedInteriorMemory = savedMemory ?? {
			...interiorMemory,
			hasBook: isEveningInteriorMemoryEligible(interiorMemory.hasBook, true)
		};

		if (!wasBookEligible && interiorMemory.hasBook) interiorMemoryIntroduction += 1;
		if (shouldIntroduceEveningInteriorRug(wasRugEligible, interiorMemory.hasRug)) {
			interiorRugIntroduction += 1;
		}
		if (shouldIntroduceEveningInteriorBlanket(wasBlanketEligible, interiorMemory.hasBlanket)) {
			interiorBlanketIntroduction += 1;
		}
	}

	onMount(() => {
		if (window.location.hash === '#evening-activities') sleepStage = 'source';
		const updateSceneDate = () => {
			sceneDate = new Date();
		};
		const timer = window.setInterval(updateSceneDate, 60_000);
		window.addEventListener('focus', updateSceneDate);
		return () => {
			window.clearInterval(timer);
			window.removeEventListener('focus', updateSceneDate);
		};
	});
</script>

<SEO canonical="https://mittpsyke.se/dashboard/kvallsstugan" />

<svelte:head>
	<title>Kvällstugan – MittPsyke</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<section class="evening-page" aria-labelledby="evening-title">
	<header class="evening-header">
		<h1 id="evening-title">Kvällstugan</h1>
		<span>En stund där dagen får landa.</span>
	</header>

	<!-- Samma engångserbjudande som tidigare bara fanns på Mitt Hem (gamla
	     /dashboard): importera lokal historik till kontot. Ingen egen villkorslogik
	     här - komponenten döljer sig själv helt tills den faktiskt hittar lokala
	     inlägg, och Kvällstugan är redan alltid inloggad (server-guarden ovan). -->
	<LocalEntriesImportPrompt />

	<div class="evening-experience">
		<div class="evening-scene-column">
		<div class="evening-intro-layout">
		<section class="evening-scene" data-time={dayState} data-view={sceneView} data-sleep={isSleepMode ? 'on' : 'off'} data-christmas={isChristmas} data-christmas-paused={adventOpen || !motion.isActive || motion.reducedMotion} style={getEveningLampCssVariables(dayState)} aria-label={sceneLabel}>
		<a class="evening-exit" href="/framsteg" bind:this={eveningExit}>
			<span class="evening-exit-icon" aria-hidden="true">←</span>
			<span>Lämna Kvällstugan</span>
		</a>
		<div class="scene-layer" class:is-active={!isVerandaView} aria-hidden={isVerandaView} inert={isVerandaView}>
			<img
				class="evening-scene-image"
				srcset={isChristmas ? CHRISTMAS_SRCSET : CABIN_SRCSET}
				sizes="(max-width: 899px) calc(100vw - 20px), 860px"
				src={isChristmas ? CHRISTMAS_IMAGE : CABIN_IMAGE}
				alt=""
				aria-hidden="true"
				width="1672"
				height="941"
				decoding="async"
			/>
			{#if isChristmas && !isVerandaView}
				<ChristmasCabinDetails
					scene={worldScene}
					moving={!isSleepMode && !adventOpen}
					hasBook={hasInteriorBook}
					{hasVeranda}
					canSleep={sleepStage === 'closed' && !isColoringActivity}
					{openAdvent}
					openVeranda={() => setSceneView('veranda')}
					openSleep={openSleepMode}
				/>
			{/if}
			{#if !isChristmas}
			<div class="cabin-window-view" aria-hidden="true">
				<AmbientWorld
					scene={worldScene}
					class="evening-ambient"
					visibleEffects={['moon', 'cloud']}
					visibleEventKinds={['water']}
					eventContext="cabin"
					eventsBlocked={isSleepMode}
				/>
			</div>
			<!-- Sjöytan utanför fönstret: egen viewport så ringarna klipps till
			     vattnet och aldrig hamnar på karm, vägg, golv eller möbler.
			     Under Sovläge tas lagret bort helt i stället för att döljas, så
			     att inga animationer fortsätter bakom en osynlig yta. -->
			{#if !isSleepMode}
				<div class="cabin-lake-view" aria-hidden="true">
					<WaterLayer
						effects={LAKE_RIPPLES}
						variationSeed={`cabin:${worldScene.localDateKey}`}
						wind={worldScene.wind}
					/>
				</div>
			{/if}
			{#if hasInteriorRug}
				<img
					class:introducing={interiorRugIntroduction > 0}
					class="interior-memory-rug"
					src="/images/evening/interior/rug.png"
					alt=""
					aria-hidden="true"
					draggable="false"
				/>
			{/if}
			<!-- Sovsäcken är permanent och kräver ingen progression. Bild och
			     hotspot delar samma ram, så träffytan följer objektet när scenen
			     skalar. -->
			<img
				class="interior-sleeping-bag sleeping-bag-placement"
				src={SLEEPING_BAG_ASSET}
				alt=""
				aria-hidden="true"
				draggable="false"
			/>
			{#if sleepStage === 'closed' && !isColoringActivity}
				<button
					class="scene-object scene-object-bed sleeping-bag-placement"
					type="button"
					aria-label="Öppna Sovläge"
					onclick={openSleepMode}
				></button>
			{/if}
			{#if hasInteriorBlanket}
				<img
					class:introducing={interiorBlanketIntroduction > 0}
					class="interior-memory-blanket"
					src="/images/evening/interior/blanket.png"
					alt=""
					aria-hidden="true"
					draggable="false"
				/>
			{/if}
			{#if hasInteriorBook}
				<img
					class:introducing={interiorMemoryIntroduction > 0}
					class="interior-memory-book"
					src="/images/evening/interior/boken.png"
					alt=""
					aria-hidden="true"
					draggable="false"
				/>
				<!-- Boken på fönsterbänken är vägen in i dagboken. Egen yta ovanpå
				     asseten, så bildens uttoning och introduktionsanimation lämnas
				     orörda. Finns bara när boken faktiskt syns. -->
				<a class="scene-object scene-object-book" href="/dagbok" aria-label="Öppna min dagbok"></a>
			{/if}
			{/if}
			<CompanionPose
				class="evening-companion interior-companion"
				companionId={companionId}
				scene="dashboard"
				greetingReaction={completionSignal}
				bondLevel={companionBondLevel}
				behaviourProfile="quiet"
				posePreference={sleepPosePreference}
			/>
			<!-- Samma kosmetiska "pust" som tidigare bara syntes på Mitt Hem efter ett
			     svar på dagens fråga. Ren dekoration, ingen egen state. -->
			<CompanionWorldResponse class="evening-world-response" signal={dailyQuestion.worldResponseSignal} />
			{#if !isChristmas && hasVeranda && !isVerandaView}
				<!-- Tyst hotspot över verandadörren. Ingen synlig knapp, ingen
				     markering - dörren är sin egen affordans. -->
				<button
					class="scene-door scene-door-out"
					type="button"
					aria-label="Gå ut på verandan"
					onclick={() => setSceneView('veranda')}
				></button>
			{/if}
		</div>
		<div class="scene-layer" class:is-active={isVerandaView} aria-hidden={!isVerandaView} inert={!isVerandaView}>
			<img
				class="evening-scene-image"
				srcset={isChristmas ? CHRISTMAS_VERANDA_SRCSET : VERANDA_SRCSET}
				sizes="(max-width: 899px) calc(100vw - 20px), 860px"
				src={isChristmas ? CHRISTMAS_VERANDA_IMAGE : VERANDA_IMAGE}
				alt=""
				aria-hidden="true"
				width="1672"
				height="941"
				loading="lazy"
				decoding="async"
			/>
			{#if isVerandaView}
				{#if isChristmas && !isSleepMode}
					<AmbientWorld scene={worldScene} visibleEffects={[]} visibleEventKinds={[]} snow />
					<div class="christmas-veranda-lake" class:paused={!motion.isActive} aria-hidden="true">
						<WaterLayer effects={LAKE_RIPPLES} variationSeed={`veranda:${worldScene.localDateKey}`} wind={worldScene.wind} />
					</div>
				{/if}
				<button
					class="scene-door scene-door-in"
					class:scene-door-in-christmas={isChristmas}
					type="button"
					aria-label="Gå in i stugan"
					onclick={() => setSceneView('interior')}
				></button>
			{/if}
		</div>
		<!-- Sovlägets ljusfokus. Ett enda lager ovanpå hela scenen som släcker
		     rummet men lämnar en mjuk ljusficka kvar över sovplatsen i höger
		     hörn, där personen redan ligger i scenbilden. Det är därför
		     Sovläge läses som "jag har lagt mig" och inte som samma rum med
		     annan text - utan att någon ny möbel eller ny scenbild behövs.
		     pointer-events: none, så dörr- och bokytorna under är oförändrade. -->
		<div class="sleep-focus" aria-hidden="true"></div>
		</section>
		{#if isChristmas || adventOpen}
			<AdventCalendarDialog day={adventDay} bind:this={adventDialog} onClose={() => (adventOpen = false)} />
		{/if}

			<section class="evening-reassurance" aria-labelledby="evening-reassurance-title">
				<h2 id="evening-reassurance-title">Balder, din följeslagare</h2>
				<p>Balder är din följeslagare i MittPsyke. Han finns med i Mitt Hem och Kvällstugan och påverkas inte av hur du mår. Det finns ingen streak och inget att prestera – han är bara en lugn närvaro som följer tiden, årstiden och platsen tillsammans med dig.</p>
				<p>Här får dagen landa i din egen takt.</p>
			</section>

			<!-- Samma dagliga fråga som tidigare bara gick att svara på från Mitt Hem
			     (gamla /dashboard). Kortet ligger under hela introduktionens första rad,
			     aldrig som en modal ovanpå scenen, och finns bara i DOM:en den dag
			     frågan är obesvarad, precis som förut. -->
			{#if dailyQuestion.show && dailyQuestion.question}
				<div class="evening-intro-daily">
					<CompanionDailyCard
						question={dailyQuestion.question}
						busy={dailyQuestion.busy}
						onanswer={(answerId) => respondToDailyQuestion(answerId)}
						onskip={() => respondToDailyQuestion(null)}
					/>
				</div>
			{:else if dailyQuestion.reaction}
				<p class="daily-question-reaction evening-intro-daily" role="status" aria-live="polite">{dailyQuestion.reaction}</p>
			{/if}
		</div>

			<div id="evening-activities">
				{#if isColoringActivity}
					<section class="coloring-activity" aria-labelledby="coloring-activity-title">
						<header class="coloring-activity-header">
							<button class="coloring-back" type="button" onclick={closeColoringActivity}>
								Tillbaka till aktiviteter
							</button>
							<h2 id="coloring-activity-title" bind:this={coloringHeading} tabindex="-1">
								Måla i världen
							</h2>
							<p>Måla i din egen takt. Du behöver inte göra färdigt.</p>
						</header>
						<WorldColoringExercise
							showIntro={false}
							onCreativeMoment={registerWorldColoringMoment}
							onDone={closeColoringActivity}
						/>
					</section>
				{:else}
					<SleepModePanel bind:stage={sleepStage} onColoring={openColoringActivity} />
				{/if}
			</div>
		</div>

		<div class="evening-flow-column" class:is-dimmed={isSleepMode}>
			<DraftContinuityCard />
			<div bind:this={eveningFlowRegion} class="evening-flow-wrap" role="region" aria-labelledby="evening-flow-label" aria-describedby="evening-flow-intro" tabindex="-1">
				<p class="evening-flow-label" id="evening-flow-label">Kvällsincheckning</p>
				<p class="evening-flow-intro" id="evening-flow-intro">
					En kort stund för att landa i hur kvällen känns, sätta ord på det som tar mest plats och
					välja vad du vill bära vidare — eller lägga undan för ikväll.
				</p>
				{#if hasEveningCheckinToday}
					<div class="evening-checkin-entry" role="status">
						<h2>Du har redan checkat in ikväll.</h2>
						<p>Du kan stanna kvar i stugan utan att göra något mer.</p>
					</div>
				{:else if checkinDeclined}
					<div class="evening-checkin-entry" role="status">
						<h2>Det är helt okej.</h2>
						<p>Du behöver inte svara. Du kan bara vara här en stund.</p>
					</div>
				{:else if checkinStarted}
					<EveningCheckinFlow oncomplete={handleComplete} />
				{:else}
					<div class="evening-checkin-entry">
						<p>Frågorna öppnas bara om du själv vill börja.</p>
						<div class="evening-checkin-actions">
							<button class="evening-checkin-start" type="button" onclick={startEveningCheckin}>
								Starta kvällsincheckningen
							</button>
							<button class="evening-checkin-decline" type="button" onclick={declineEveningCheckin}>
								Vill inte svara
							</button>
						</div>
					</div>
				{/if}
			</div>
			<p class="evening-privacy">
				Dina svar sparas bara om du väljer att spara dem.
				<a href="/integritet">Läs mer om integritet</a>
			</p>
		</div>
	</div>

	<details class="evening-help">
		<summary>Behöver du akut stöd?</summary>
		<p>Vid akut fara, ring <a href="tel:112">112</a>. För vårdråd, ring <a href="https://www.1177.se" rel="noopener noreferrer" target="_blank">1177</a>. Du hittar fler stödvägar på <a href="https://stodlinjer.se" rel="noopener noreferrer" target="_blank">stodlinjer.se</a>.</p>
	</details>
</section>

<style>
	.evening-page {
		width: min(100% - 2rem, 80rem);
		margin: 0 auto;
		padding: clamp(0.9rem, 3vw, 1.6rem) 0 2.8rem;
		font-family: var(--font-body);
	}

	.evening-exit {
		position: absolute;
		z-index: 6;
		top: clamp(0.55rem, 1.8vw, 0.85rem);
		right: clamp(0.55rem, 1.8vw, 0.85rem);
		display: inline-flex;
		gap: 0.4rem;
		min-height: 44px;
		min-width: 44px;
		max-width: calc(100% - 1.1rem);
		align-items: center;
		justify-content: center;
		padding: 0.5rem 0.78rem;
		border: 1px solid rgb(247 226 194 / 0.34);
		border-radius: 999px;
		background: rgb(20 18 20 / 0.78);
		box-shadow: 0 4px 16px rgb(8 6 6 / 0.18);
		color: #f7f3eb;
		font-size: clamp(0.78rem, 2.4vw, 0.9rem);
		font-weight: 650;
		line-height: 1.2;
		text-decoration: none;
		backdrop-filter: blur(8px);
	}
	.evening-exit:hover { border-color: rgb(247 226 194 / 0.58); background: rgb(35 29 29 / 0.9); }
	.evening-exit-icon { flex: 0 0 auto; font-size: 1rem; line-height: 1; }
	.evening-exit:focus-visible,
	.evening-flow-wrap:focus-visible { outline: 2px solid #f5c878; outline-offset: 3px; }

	.evening-header { margin: 1rem 0 1.15rem; }
	.evening-flow-label {
		margin: 0 0 0.35rem;
		color: hsl(var(--muted-foreground));
		font-size: 0.82rem;
		font-weight: 700;
		letter-spacing: 0.07em;
		text-transform: uppercase;
	}
	/* Kärnbeskrivningen av Kvällsincheckningen, direkt ovanför flödet. */
	.evening-flow-intro {
		max-width: 62ch;
		margin: 0 0 1rem;
		color: hsl(var(--muted-foreground));
		font-size: 0.95rem;
		line-height: 1.5;
		overflow-wrap: break-word;
	}
	.evening-checkin-entry {
		display: grid;
		gap: 0.7rem;
		padding: clamp(1rem, 3vw, 1.25rem);
		border: 1px solid rgb(237 222 194 / 0.22);
		border-radius: 1rem;
		background: rgb(255 255 255 / 0.04);
		color: #f7f3eb;
	}
	.evening-checkin-entry h2,
	.evening-checkin-entry p { margin: 0; }
	.evening-checkin-entry h2 {
		font-family: var(--font-heading);
		font-size: 1.1rem;
		line-height: 1.35;
	}
	.evening-checkin-entry p { line-height: 1.55; }
	.evening-checkin-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
		align-items: center;
	}
	.evening-checkin-start {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: fit-content;
		min-height: 44px;
		padding: 0.65rem 1rem;
		border: 1px solid #efc171;
		border-radius: 0.8rem;
		background: #efc171;
		color: #2b2116;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.evening-checkin-start:hover { background: #f7d28f; }
	.evening-checkin-decline {
		min-height: 44px;
		padding: 0.65rem 1rem;
		border: 1px solid rgb(237 222 194 / 0.34);
		border-radius: 0.8rem;
		background: transparent;
		color: #f7f3eb;
		font: inherit;
		font-weight: 650;
		cursor: pointer;
	}
	.evening-checkin-decline:hover { background: rgb(255 255 255 / 0.07); }
	.evening-checkin-start:focus-visible,
	.evening-checkin-decline:focus-visible {
		outline: 2px solid #f5c878;
		outline-offset: 3px;
	}
	.evening-header h1 {
		margin: 0;
		font-family: var(--font-heading);
		font-size: clamp(2rem, 7vw, 2.7rem);
		line-height: 1.04;
		letter-spacing: -0.04em;
	}
	.evening-header span { display: block; margin-top: 0.55rem; color: hsl(var(--muted-foreground)); line-height: 1.5; }

	.evening-scene {
		position: relative;
		aspect-ratio: 16 / 9;
		min-height: 220px;
		/* Som grid-objekt sträcks scenen inte ut när den har aspect-ratio: bredden
		   räknades ur min-höjden (180 px × 16/9 = 320 px på mobil), och scenen
		   stack ut ur sin 299 px breda spalt på 320 px skärmar. Med en bestämd
		   bredd blir det i stället höjden som får ge efter för min-height. */
		width: 100%;
		overflow: hidden;
		border: 1px solid rgb(92 72 47 / 0.26);
		border-radius: 1.25rem;
		background: #17110e;
	}
	.evening-scene[data-christmas='true'] { min-height: 0; }
	.evening-scene::before {
		content: '';
		position: absolute;
		z-index: 2;
		inset: 0;
		background: radial-gradient(circle at 79% 48%, rgb(255 193 112 / var(--cabin-lamp-glow-opacity, 0.2)), transparent 23%);
		mix-blend-mode: screen;
		pointer-events: none;
		animation: cabin-lamp-flicker 8s ease-in-out infinite;
	}
	/* Lampskenet hör till interiören - ute på verandan finns ingen bordslampa. */
	.evening-scene[data-view='veranda']::before { opacity: 0; }
	.evening-scene[data-christmas='true']::before {
		background:
			radial-gradient(ellipse 9% 25% at 63% 45%, rgb(255 185 92 / var(--cabin-lamp-glow-opacity, 0.2)), transparent 94%),
			radial-gradient(ellipse 6% 12% at 44% 26%, rgb(255 204 130 / 0.12), transparent 95%);
		animation-duration: 16s;
	}
	.evening-scene[data-christmas='true'][data-view='veranda']::before {
		background:
			radial-gradient(ellipse 5% 10% at 37% 25%, rgb(255 181 94 / var(--cabin-lamp-glow-opacity, 0.2)), transparent 95%),
			radial-gradient(ellipse 7% 6% at 54% 54%, rgb(255 185 103 / 0.18), transparent 95%),
			radial-gradient(ellipse 4% 8% at 66% 60%, rgb(255 197 119 / 0.14), transparent 95%);
		opacity: var(--cabin-lamp-idle-opacity, 0.72);
	}
	.evening-scene[data-christmas='true'][data-christmas-paused='true']::before {
		animation-play-state: paused;
	}
	.evening-scene[data-christmas='true'][data-sleep='on']::before {
		animation: none;
		opacity: 0;
	}
	.evening-scene::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 1;
		background: linear-gradient(90deg, rgb(9 14 22 / 0.08), rgb(13 9 7 / 0.26));
		pointer-events: none;
	}
	.evening-scene-image { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
	/* Interiör och veranda ligger i samma container och korsfadar. Aktivt lager
	   har opacity 1 och skapar därför ingen stacking context - den befintliga
	   z-ordningen inne i scenen (lampsken, följeslagare, minnesobjekt) är
	   oförändrad i vila. */
	.scene-layer {
		position: absolute;
		inset: 0;
		opacity: 0;
		visibility: hidden;
		transition: opacity 300ms ease, visibility 0s linear 300ms;
	}
	.scene-layer.is-active {
		opacity: 1;
		visibility: visible;
		transition: opacity 300ms ease;
	}
	/* Dörrarna är tysta ytor ovanpå scenen: ingen ram, ingen ikon, ingen copy.
	   Minsta träffyta 44 x 44 px även på små skärmar. */
	.scene-door {
		position: absolute;
		z-index: 4;
		appearance: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		min-width: 44px;
		min-height: 44px;
		cursor: pointer;
		border-radius: 0.35rem;
	}
	.scene-door:focus-visible {
		outline: 2px solid rgb(255 214 150 / 0.9);
		outline-offset: 2px;
	}
	/* Klickbara föremål i scenen. Samma tysta princip som dörrarna: ingen ram,
	   ingen etikett, föremålet är sin egen affordans. Till skillnad från dörrarna
	   är det här navigation, så det är en länk och inte en knapp. */
	.scene-object {
		position: absolute;
		z-index: 4;
		display: block;
		min-width: 44px;
		min-height: 44px;
		border-radius: 0.4rem;
		cursor: pointer;
		/* Mycket lågmäld glöd, i samma varma ton som lampan. */
		transition: background 200ms ease, box-shadow 200ms ease;
	}
	.scene-object:hover {
		background: rgb(255 205 140 / 0.09);
		box-shadow: 0 0 12px 2px rgb(255 205 140 / 0.14);
	}
	.scene-object:focus-visible {
		outline: 2px solid rgb(255 214 150 / 0.9);
		outline-offset: 2px;
	}
	/* Ligger över boken på fönsterbänken, med lite marginal så den går att träffa
	   på mobil. Krockar inte med dörrytorna till vänster. */
	.scene-object-book { left: 59%; top: 58.5%; width: 8%; height: 9.5%; }
	/* Bilden och knappen använder exakt samma ram. Sovsäcken börjar där
	   följeslagarens yta slutar och ligger under bokens höjd, så objekten får
	   inga överlappande klickytor. */
	.sleeping-bag-placement {
		left: 36%;
		bottom: 2%;
		width: 28%;
		aspect-ratio: 1408 / 623;
	}
	.scene-object-bed {
		padding: 0;
		border: 0;
		background: transparent;
	}

	/* Dörröppningen enligt docs/veranda-asset-spec.md: x 4,5-20,5 %, y 3-66,5 %. */
	.scene-door-out { left: 4.5%; top: 3%; width: 16%; height: 63.5%; }
	/* Returdörren mätt i den färdiga verandabilden: den glasade dörren går från
	   y 4 % ned till trallen på y 86 %, inte bara till 60 % som specen antog. */
	.scene-door-in { left: 6%; top: 6%; width: 13%; height: 78%; }
	/* Julverandans dörr och öppna vattenyta, mätta i 800 × 450-bilden. */
	.scene-door-in-christmas { left: 2%; top: 7%; width: 12.5%; height: 84%; }
	.christmas-veranda-lake {
		position: absolute;
		z-index: 1;
		inset: 44.5% 7% 30% 73%;
		overflow: hidden;
		pointer-events: none;
	}
	.christmas-veranda-lake.paused :global(.world-effect) { animation-play-state: paused; }
	.cabin-window-view {
		position: absolute;
		z-index: 1;
		left: 25.5%;
		top: 7.2%;
		width: 41.7%;
		height: 55%;
		overflow: hidden;
	}
	/* Dämpa bara molnen som tidigare. Månen behåller sin enda gemensamma stil från
	   AmbientWorld och blandas inte ned mot den kallare fönsterbilden. */
	.cabin-window-view :global(.evening-ambient) { inset: 0; --cloud-layer-opacity: 0.72; }
	/* Route-specifik "sjövy": exakt den del av interiörbilden där den öppna
	   vattenytan syns, under horisonten på y 38,5 % och fri från trädsiluetter.
	   Rent procentuell, så masken följer bilden när scenen skalar. overflow: hidden
	   gör att ringarna aldrig kan läcka ut på strandbuskar eller fönsterkarm.
	   z-index 1 håller den under lampskenet (::before, z 2) och companion (z 3). */
	.cabin-lake-view {
		position: absolute;
		z-index: 1;
		left: 33%;
		top: 40.5%;
		width: 25%;
		height: 9.5%;
		overflow: hidden;
		pointer-events: none;
	}
	.evening-scene :global(.interior-companion) {
		position: absolute;
		z-index: 3;
		left: 10%;
		bottom: 2%;
		width: min(26%, 250px);
		margin: 0;
	}
	.evening-scene :global(.interior-companion[data-companion='bear']) { left: 8%; bottom: 1%; width: min(30%, 280px); }
	/* Julbildens vänstra förgrund har redan en vilande hund och ett bord. */
	.evening-scene[data-christmas='true'] :global(.interior-companion),
	.evening-scene[data-christmas='true'] :global(.interior-companion[data-companion='bear']) {
		left: 69%;
		bottom: 0;
		width: min(17%, 170px);
	}
	/* Samma djupband som lampskenet: bakom följeslagaren (z 3), framför
	   scenbilden. Rent kosmetiskt, precis som på Mitt Hem tidigare. */
	.evening-scene :global(.evening-world-response) {
		z-index: 1;
	}
	/* Det enda bestående avtrycket i rummet. Boken vilar på den smala
	   träfönsterbänken direkt till vänster om sidobordet: en fri horisontell
	   yta nära lampan. Den ligger under lampskenet och bakom följeslagaren. */
	.interior-memory-book {
		position: absolute;
		z-index: 1;
		left: 60%;
		top: 60%;
		width: 6%;
		max-width: 5rem;
		min-width: 2.5rem;
		opacity: 0.82;
		pointer-events: none;
		user-select: none;
	}
	.interior-memory-book.introducing { animation: interior-memory-arrive 1.3s ease-out both; }
	/* Mattans egna perspektiv följer golvet utan warp. Den ligger under
	   följeslagaren (z 3), UI:t (z 4) och det varma lampskenet (z 2). */
	.interior-memory-rug {
		position: absolute;
		z-index: 1;
		left: 14%;
		bottom: -1%;
		width: 51%;
		pointer-events: none;
		user-select: none;
	}
	.interior-memory-rug.introducing { animation: interior-rug-arrive 1.8s ease-out both; }
	/* Sovsäcken ligger på samma z-index som mattan men senare i DOM, så den
	   målas ovanpå den. Den ligger kvar under lampskenet (z 2), följeslagaren
	   (z 3) och sin egen hotspot (z 4). */
	.interior-sleeping-bag {
		position: absolute;
		z-index: 1;
		height: auto;
		pointer-events: none;
		user-select: none;
	}
	/* Filten vilar över soffans vänstra arm och får behålla assetens perspektiv. */
	.interior-memory-blanket {
		position: absolute;
		z-index: 1;
		left: 83%;
		top: 58%;
		width: 12%;
		pointer-events: none;
		user-select: none;
	}
	.interior-memory-blanket.introducing { animation: interior-blanket-arrive 1.8s ease-out both; }
	/* Sovläge: scenen sänks ett steg. Ingen svart overlay - i stället dämpas
	   bilden med brightness/saturate, så rummet är kvar men vilar. Lampskenet
	   får behålla sin flimmerkurva men dämpad, annars slocknar den enda
	   ljuskällan i rummet helt. */
	.evening-scene[data-sleep='on'] .evening-scene-image {
		/* Ljusare än den tidigare enhetliga dämpningen (0,62). Mörkret ligger nu
		   i ljusfokus-lagret i stället, som släcker rummet men sparar hörnet där
		   personen ligger - så sovplatsen blir ljusare än förut medan resten
		   blir mörkare. */
		filter: brightness(0.78) saturate(0.88);
	}
	/* Ljusfickan sitter över soffhörnet: personen ligger på x 84-100 %, soffan
	   från x 78 %. Ellipsen är centrerad på 88 % 58 % och tonar ut mot rummet.
	   z-index 5 lägger den över allt i scenen, inklusive följeslagaren (z 3) och
	   dörrytorna (z 4) - men den fångar aldrig klick. */
	.sleep-focus {
		position: absolute;
		z-index: 5;
		inset: 0;
		opacity: 0;
		background: radial-gradient(
			ellipse 46% 58% at 88% 58%,
			rgb(6 5 9 / 0) 0%,
			rgb(6 5 9 / 0.3) 44%,
			rgb(5 4 8 / 0.55) 74%,
			rgb(4 3 6 / 0.64) 100%
		);
		pointer-events: none;
		transition: opacity 900ms ease;
	}
	/* Bara inne i stugan. Ute på verandan finns ingen sovplats att lysa upp. */
	.evening-scene[data-sleep='on'][data-view='interior'] .sleep-focus { opacity: 1; }
	.evening-scene[data-christmas='true'] .sleep-focus {
		background: radial-gradient(ellipse 45% 59% at 15% 71%, transparent, rgb(5 4 8 / 0.6));
	}
	.evening-scene[data-sleep='on']::before { opacity: 0.55; }
	.evening-scene[data-sleep='on'] :global(.interior-companion),
	.evening-scene[data-sleep='on'] .interior-memory-rug,
	.evening-scene[data-sleep='on'] .interior-memory-blanket,
	.evening-scene[data-sleep='on'] .interior-memory-book,
	.evening-scene[data-sleep='on'] .interior-sleeping-bag {
		filter: brightness(0.7);
	}
	.evening-scene-image,
	.evening-scene :global(.interior-companion),
	.interior-memory-rug,
	.interior-memory-blanket,
	.interior-memory-book,
	.interior-sleeping-bag {
		transition: filter 900ms ease;
	}

	/* Incheckningen tonas ned men förblir nåbar: den som vill checka in mitt i
	   Sovläge ska kunna göra det, och pointer-events: none hade dessutom låst
	   ut tangentbordsnavigering. */
	.evening-flow-column {
		transition: opacity 900ms ease;
	}
	.evening-flow-column.is-dimmed { opacity: 0.42; }
	.evening-flow-column.is-dimmed:focus-within { opacity: 1; }
	.coloring-activity {
		overflow: hidden;
		border: 1px solid rgb(237 222 194 / 0.28);
		border-radius: 1.2rem;
		background: #fbfcf8;
		box-shadow: 0 18px 42px rgb(22 15 12 / 0.28);
	}
	.coloring-activity-header {
		display: grid;
		gap: 0.65rem;
		padding: clamp(1rem, 4vw, 1.4rem);
		background: linear-gradient(145deg, rgb(55 38 29 / 0.98), rgb(28 23 22 / 0.98));
		color: #f7f3eb;
	}
	.coloring-activity-header h2,
	.coloring-activity-header p { margin: 0; }
	.coloring-activity-header h2 {
		font-family: var(--font-heading);
		font-size: clamp(1.35rem, 4vw, 1.7rem);
		line-height: 1.2;
	}
	.coloring-activity-header p { color: rgb(240 235 225 / 0.82); line-height: 1.55; }
	.coloring-activity-header h2:focus-visible,
	.coloring-back:focus-visible { outline: 2px solid #f5c878; outline-offset: 3px; }
	.coloring-back {
		width: fit-content;
		min-height: 44px;
		padding: 0;
		border: 0;
		background: transparent;
		color: rgb(240 235 225 / 0.86);
		font: inherit;
		font-weight: 650;
		text-decoration: underline;
		text-underline-offset: 0.18em;
		cursor: pointer;
	}

	.evening-experience {
		display: grid;
		gap: clamp(1rem, 2vw, 1.5rem);
	}
	.evening-intro-layout {
		display: grid;
		gap: 1rem;
	}
	.evening-intro-daily {
		grid-column: 1 / -1;
		min-width: 0;
	}
	.evening-scene-column,
	.evening-flow-column {
		display: grid;
		gap: 1rem;
		min-width: 0;
	}
	.evening-flow-column {
		width: min(100%, 58rem);
		margin: 0 auto;
	}
	.evening-flow-wrap {
		position: relative;
		z-index: 4;
		width: 100%;
		margin: 0 auto;
	}
	/* Följeslagarens svar på dagens fråga. Ersätter kortet så fort ett svar är
	   skickat, precis som på Mitt Hem tidigare - aldrig samtidigt som kortet. */
	.daily-question-reaction {
		margin: 0;
		padding: clamp(0.75rem, 1.2vw, 1rem) clamp(0.85rem, 1.4vw, 1.15rem);
		border: 1px solid rgba(160, 188, 220, 0.18);
		border-radius: 16px;
		background: rgba(17, 27, 43, 0.88);
		color: #f4f1e9;
		font-size: 0.94rem;
		line-height: 1.4;
	}

	.evening-reassurance {
		padding: clamp(1rem, 2.4vw, 1.45rem);
		border: 1px solid rgb(237 222 194 / 0.12);
		border-radius: 1rem;
		background: linear-gradient(135deg, rgb(46 42 37 / 0.54), rgb(28 30 31 / 0.5));
		color: rgb(247 243 235 / 0.88);
	}
	.evening-reassurance h2 {
		margin: 0 0 0.55rem;
		font-family: var(--font-heading);
		font-size: 1.1rem;
	}
	.evening-reassurance p {
		margin: 0;
		font-size: 0.92rem;
		line-height: 1.55;
	}
	.evening-reassurance p + p { margin-top: 0.2rem; }
	.evening-privacy {
		margin: 0;
		color: hsl(var(--muted-foreground));
		font-size: 0.82rem;
		line-height: 1.5;
	}
	.evening-privacy a {
		display: block;
		width: fit-content;
		margin-top: 0.1rem;
		color: #d6b46c;
		text-underline-offset: 0.18em;
	}
	.evening-privacy a:focus-visible {
		outline: 2px solid #f5c878;
		outline-offset: 3px;
	}
	.evening-help { margin: 1.1rem 0 0; color: hsl(var(--muted-foreground)); font-size: 0.82rem; line-height: 1.55; }
	.evening-help summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; font-weight: 650; }
	.evening-help p { margin: 0.2rem 0 0; }
	.evening-help a { color: inherit; text-underline-offset: 0.18em; }

	@keyframes cabin-lamp-flicker {
		0%, 100% { opacity: var(--cabin-lamp-idle-opacity, 0.72); transform: scale(1); }
		38% { opacity: var(--cabin-lamp-peak-opacity, 0.82); transform: scale(1.008); }
		57% { opacity: var(--cabin-lamp-low-opacity, 0.68); transform: scale(0.994); }
	}
	@keyframes interior-memory-arrive {
		from { opacity: 0; }
		to { opacity: 0.8; }
	}
	@keyframes interior-rug-arrive {
		from { opacity: 0; }
		to { opacity: 1; }
	}
	@keyframes interior-blanket-arrive {
		from { opacity: 0; }
		to { opacity: 1; }
	}

	@media (max-width: 640px) {
		.evening-page { width: min(100% - 1.25rem, 44rem); padding-top: 0.45rem; }
		.evening-scene { min-height: 180px; border-radius: 1rem; }
		.evening-exit {
			isolation: isolate;
			top: 0.25rem;
			right: 0.5rem;
			gap: 0.25rem;
			padding: 0 0.55rem;
			border: 0;
			background: none;
			box-shadow: none;
			backdrop-filter: none;
			font-size: 0.7rem;
		}
		.evening-exit::before {
			content: '';
			position: absolute;
			inset: 8px 0;
			z-index: -1;
			border: 1px solid rgb(247 226 194 / 0.24);
			border-radius: inherit;
			background: rgb(20 18 20 / 0.76);
			pointer-events: none;
		}
		.evening-exit:hover { background: none; }
		.evening-exit:hover::before { background: rgb(35 29 29 / 0.9); }
		.evening-exit-icon { font-size: 0.82rem; }
		.evening-scene[data-christmas='true'][data-view='interior'] .evening-exit {
			left: 0.5rem;
			right: auto;
		}
		.evening-scene :global(.interior-companion) { left: 8%; bottom: 1%; width: min(32%, 175px); }
		.evening-scene :global(.interior-companion[data-companion='bear']) { left: 6%; bottom: 0; width: min(37%, 190px); }
		/* Något större på liten skärm, men med samma faktiska fönsterbänk som på desktop. */
		.interior-memory-book { left: 60%; top: 60%; width: 6.5%; }
		.interior-memory-rug { left: 13%; bottom: -1.5%; width: 53%; }
		.interior-memory-blanket { left: 83%; top: 58%; width: 12%; }
		.evening-flow-wrap { width: 100%; margin-top: 0; }
	}

	@media (min-width: 900px) {
		.evening-intro-layout {
			grid-template-columns: minmax(0, 1.15fr) minmax(20rem, 0.85fr);
			align-items: start;
			gap: clamp(1rem, 2vw, 1.5rem);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.evening-scene::before,
		.evening-scene[data-christmas='true']::before { animation: none; }
		.interior-memory-book.introducing { animation: none; }
		.interior-memory-rug.introducing { animation: none; }
		.interior-memory-blanket.introducing { animation: none; }
		/* Vybytet ska ske direkt, inte tonas. */
		.scene-layer,
		.scene-layer.is-active { transition: none; }
		.scene-object { transition: none; }
		/* Sovläget ska fortfarande dämpa scenen - bara utan uttoning. */
		.evening-scene-image,
		.evening-scene :global(.interior-companion),
		.interior-memory-rug,
		.interior-memory-blanket,
		.interior-memory-book,
		.interior-sleeping-bag,
		.sleep-focus,
		.evening-flow-column { transition: none; }
	}
</style>
