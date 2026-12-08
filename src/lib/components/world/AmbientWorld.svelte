<script lang="ts">
	// Orkestrerar den levande världen: äger himmel-/ljus-/dim-/lövverkslagren
	// själv och delegerar vatten och fallande löv till egna lager.
	//
	// Lägg till en ny effekttyp genom att (1) lägga till den i
	// LivingWorldEffectKind + baseEffects i $lib/worldScene, och (2) antingen ge
	// den CSS här eller bryta ut den i ett eget lager när den växer.
	import { onMount } from 'svelte';
	import { createMotionAwareness } from '$lib/motionAwareness.svelte';
	import {
		getLivingWorldScene,
		type LivingWorldEffect,
		type LivingWorldEffectKind,
		type LivingWorldEvent,
		type LivingWorldScene
	} from '$lib/worldScene';
	import { effectStyle } from '$lib/world/effectStyle';
	import {
		imageAnchorMode,
		imageAnchorStyle,
		type ImageAnchor
	} from '$lib/world/coverGeometry';
	import {
		getCloudSessionVariation,
		getFoliageLayerVariation
	} from '$lib/world/sessionVariation';
	import {
		getAmbientEventPlan,
		startAmbientDirector,
		type AmbientDirectorEvent,
		type AmbientDirectorKind,
		type AmbientEventContext,
		type AmbientEventKind,
		type ProgressFaunaPhase
	} from '$lib/world/ambientEvents';
	import type { CompanionRelationshipStage } from '$lib/companionRelationship';
	import WaterLayer from './WaterLayer.svelte';
	import LeafLayer from './LeafLayer.svelte';

	type ActiveWorldEvent = LivingWorldEffect & { eventId: string; planId: string; flockSize?: 1 | 2 | 3 };

	let {
		scene = getLivingWorldScene(),
		relationshipStage = 0,
		visibleEffects,
		visibleEventKinds,
		eventContext = 'progress',
		recurringFauna = false,
		faunaPhase,
		eventsBlocked = false,
		snow = false,
		imageAnchors,
		class: className = ''
	}: {
		scene?: LivingWorldScene;
		relationshipStage?: CompanionRelationshipStage;
		visibleEffects?: readonly LivingWorldEffectKind[];
		visibleEventKinds?: readonly AmbientEventKind[];
		eventContext?: AmbientEventContext;
		/**
		 * Slår på ambient director: en gemensam, gles tidslinje för fauna,
		 * vindpustar, molnljus och kvällsliv (se $lib/world/ambientEvents).
		 */
		recurringFauna?: boolean;
		faunaPhase?: ProgressFaunaPhase;
		eventsBlocked?: boolean;
		snow?: boolean;
		/**
		 * Bildankrade lager, per effekt-id. Ett ankare uttrycks som andelar av
		 * scenens bakgrundsbild (0-1) i stället för procent av scenrutan, så
		 * lagret följer motivet när `object-fit: cover` beskär bilden.
		 *
		 * Opt-in per vy: en scen som inte skickar in något behåller exakt sitt
		 * nuvarande beteende, och effekter utan ankare fortsätter ligga i
		 * scenrymd. Vyn måste själv sätta `--scene-image-aspect` och
		 * `--scene-image-pos-x/y` på scenrutan - se $lib/world/coverGeometry.
		 */
		imageAnchors?: Readonly<Record<string, ImageAnchor>>;
		class?: string;
	} = $props();

	const motion = createMotionAwareness();
	const snowFlakes = [
		{ x: 7, duration: 21, delay: -6, size: 2 },
		{ x: 22, duration: 25, delay: -17, size: 1.5 },
		{ x: 35, duration: 19, delay: -9, size: 2 },
		{ x: 49, duration: 27, delay: -22, size: 1 },
		{ x: 61, duration: 22, delay: -4, size: 2 },
		{ x: 74, duration: 26, delay: -15, size: 1.5 },
		{ x: 87, duration: 23, delay: -11, size: 2 }
	];
	let activeEvent = $state<ActiveWorldEvent | null>(null);
	let activeFauna = $state<ActiveWorldEvent | null>(null);
	let activeWindEvent = $state(false);
	// Directorns vindpust, molnljus eller kvällsliv. Fauna ligger i activeFauna.
	let activeMoment = $state<AmbientDirectorEvent | null>(null);
	let sessionSeed = $state<string | null>(null);
	let handledPlanId = $state<string | null>(null);
	let clearEventTimer: number | null = null;

	const classes = $derived(`living-world ${className}`.trim());
	// Datum + vy ger samma fas på server och klient. Till skillnad från
	// sessionSeed introducerar det därför inget animationshopp vid hydration.
	const sceneVariationSeed = $derived(`${eventContext}:${scene.localDateKey}:${scene.season}`);
	const isVisibleEffect = (kind: LivingWorldEffectKind) =>
		visibleEffects === undefined || visibleEffects.includes(kind);
	const enabledEffects = $derived(
		scene.effects.filter(
			(effect) => effect.enabled && scene.features[effect.kind] && isVisibleEffect(effect.kind)
		)
	);
	// Vattnet renderas av WaterLayer, resten av det här lagret.
	const waterEffects = $derived(enabledEffects.filter((effect) => effect.kind === 'water'));
	const ambientEffects = $derived(enabledEffects.filter((effect) => effect.kind !== 'water'));
	const skyEffects = $derived(
		ambientEffects.filter((effect) =>
			['light', 'moon', 'sun', 'cloud', 'mist'].includes(effect.kind)
		)
	);
	const foregroundEffects = $derived(
		ambientEffects.filter(
			(effect) => !['light', 'moon', 'sun', 'cloud', 'mist'].includes(effect.kind)
		)
	);
	const availableEventKinds = $derived.by(() => {
		const worldKinds = scene.events
			.filter((event) => event.enabled)
			.map((event) => event.kind as AmbientEventKind);
		if (isVisibleEffect('foliage')) worldKinds.push('wind');
		const visibleKinds = visibleEventKinds === undefined
			? worldKinds
			: worldKinds.filter((kind) => visibleEventKinds.includes(kind));
		// Med directorn ägs fauna och vind av dess tidslinje, inte av fönsterplanen.
		return recurringFauna
			? visibleKinds.filter((kind) => kind !== 'bird' && kind !== 'butterfly' && kind !== 'wind')
			: visibleKinds;
	});
	const availableDirectorKinds = $derived.by(() => {
		// scene.features bär växtnivåns spärr (fjärilar från nivå 3, fåglar från
		// 4), så en ny plats är stillare och faunan hittar dit med tiden.
		const kinds: AmbientDirectorKind[] = scene.events
			.filter(
				(event) =>
					(event.kind === 'bird' || event.kind === 'butterfly') &&
					scene.features[event.kind] &&
					(visibleEventKinds === undefined || visibleEventKinds.includes(event.kind))
			)
			.map((event) => event.kind as 'bird' | 'butterfly');
		if (isVisibleEffect('foliage')) kinds.push('wind');
		kinds.push('cloud-light', 'evening-life');
		return kinds;
	});
	// Både fönsterplanens och directorns vindpust går genom samma lager.
	const gustActive = $derived(activeWindEvent || activeMoment?.kind === 'wind');
	const gustStrength = $derived(activeMoment?.kind === 'wind' ? activeMoment.intensity : 0.7);
	const leafGust = $derived(
		activeMoment?.kind === 'wind' ? { id: activeMoment.id, count: activeMoment.count } : null
	);
	const ambientPlan = $derived(
		sessionSeed
			? getAmbientEventPlan({
				sessionSeed,
				dateKey: scene.localDateKey,
				localTimeMinutes: scene.localTimeMinutes,
				timeOfDay: scene.timeOfDay,
				season: scene.season,
				growthLevel: scene.growthLevel,
				context: eventContext,
				reducedMotion: motion.reducedMotion,
				availableKinds: availableEventKinds
			})
			: null
	);

	// Ett bildankrat lager behåller sina scenrymdsvärden som fallback: de
	// används oförändrat om webbläsaren saknar container query-enheter, och de
	// är också vad servern renderar innan CSS:en räknat om positionen.
	const anchorFor = (effect: LivingWorldEffect): ImageAnchor | undefined =>
		imageAnchors?.[effect.id];

	function styleForEffect(effect: LivingWorldEffect) {
		const anchor = anchorFor(effect);
		const baseStyle = anchor
			? `${effectStyle(effect)}; ${imageAnchorStyle(anchor)}`
			: effectStyle(effect);
		const styles = [baseStyle];

		if (effect.kind === 'cloud' && sessionSeed) {
			const variation = getCloudSessionVariation(sessionSeed, effect.id, effect);
			styles.push(
				`--cloud-offset-x: ${variation.offsetX.toFixed(2)}%`,
				`--cloud-offset-y: ${variation.offsetY.toFixed(2)}%`,
				`--cloud-duration: ${variation.durationMs}ms`,
				`--cloud-delay: ${variation.delayMs}ms`
			);
		}

		if (effect.kind === 'foliage') {
			const variation = getFoliageLayerVariation(
				sceneVariationSeed,
				effect.id,
				effect,
				scene.wind
			);
			styles.push(
				`--foliage-duration: ${variation.durationMs}ms`,
				`--foliage-delay: ${variation.delayMs}ms`,
				`--wind-amplitude: ${variation.amplitude.toFixed(3)}`
			);
		}

		return styles.join('; ');
	}

	function createActiveEvent(
		event: LivingWorldEvent,
		plan: { id: string; positionIndex: number; durationMs: number },
		flockSize: 1 | 2 | 3 = 1,
		recurring = false
	): ActiveWorldEvent {
		const position = event.positions[plan.positionIndex % event.positions.length];
		const durationMs = plan.durationMs;
		const size = event.kind === 'water' ? 9 : event.kind === 'bird' ? (flockSize > 1 ? 4.8 : 2.2) : 1;

		return {
			id: plan.id,
			planId: plan.id,
			eventId: event.id,
			kind: event.kind,
			enabled: true,
			className: `world-event-${event.kind}`,
			x: position.x,
			y: position.y,
			width: size,
			height: event.kind === 'water' ? size * 0.34 : size,
			durationMs,
			opacity: position.opacity,
			scale: event.kind === 'bird' && recurring ? 1 : position.scale,
			flockSize
		};
	}

	function clearActiveEvent() {
		if (clearEventTimer !== null) window.clearTimeout(clearEventTimer);
		clearEventTimer = null;
		activeEvent = null;
		activeWindEvent = false;
	}

	function clearDirectorEvents() {
		activeFauna = null;
		activeMoment = null;
	}

	function getSessionSeed() {
		const key = 'mittpsyke:ambient-event-seed:v1';
		const existing = window.sessionStorage.getItem(key);
		if (existing) return existing;
		const value = window.crypto.randomUUID();
		window.sessionStorage.setItem(key, value);
		return value;
	}

	onMount(() => {
		sessionSeed = getSessionSeed();
		return () => {
			clearActiveEvent();
			clearDirectorEvents();
		};
	});

	// Samma session, samma 30-minutersfönster och samma världstid ger samma
	// beslut. Ingen händelseplan skapas om vid en vanlig Svelte-render.
	$effect(() => {
		const active = motion.isActive;
		const reduced = motion.reducedMotion;
		const plan = ambientPlan;

		if (!active || reduced || eventsBlocked) {
			clearActiveEvent();
			return;
		}
		if (!plan || handledPlanId === plan.id || activeEvent || activeWindEvent) return;

		handledPlanId = plan.id;
		const playedKey = `mittpsyke:ambient-event-played:v1:${plan.id}`;
		if (window.sessionStorage.getItem(playedKey)) return;
		window.sessionStorage.setItem(playedKey, '1');
		if (plan.kind === 'wind') {
			activeWindEvent = true;
		} else {
			const event = scene.events.find((candidate) => candidate.enabled && candidate.kind === plan.kind);
			if (!event) return;
			activeEvent = createActiveEvent(event, plan);
		}

		clearEventTimer = window.setTimeout(clearActiveEvent, plan.durationMs);
	});

	// Directorn startas om när fliken döljs/visas, fasen byter eller reduced
	// motion ändras. Stoppfunktionen rensar dess enda väntande timer.
	$effect(() => {
		const seed = sessionSeed;
		const active = motion.isActive;
		const reduced = motion.reducedMotion;
		const phase = faunaPhase ?? scene.timeOfDay;
		const season = scene.season;
		const growthLevel = scene.growthLevel;
		const kinds = availableDirectorKinds;

		clearDirectorEvents();
		if (!recurringFauna || !seed || !active || reduced || eventsBlocked) return;

		const stop = startAmbientDirector({
			input: { sessionSeed: seed, phase, season, growthLevel, reducedMotion: reduced, availableKinds: kinds },
			isVisible: () => document.visibilityState === 'visible',
			onEvent: (event) => {
				if (event.kind === 'bird' || event.kind === 'butterfly') {
					const worldEvent = scene.events.find((candidate) => candidate.kind === event.kind);
					if (worldEvent) activeFauna = createActiveEvent(worldEvent, event, event.count, true);
					return;
				}
				activeMoment = event;
			},
			onEventEnd: () => clearDirectorEvents()
		});

		return () => {
			stop();
			clearDirectorEvents();
		};
	});
</script>

<div
	class={classes}
	class:is-paused={!motion.isActive || motion.reducedMotion}
	class:is-wind-event={gustActive}
	data-season={scene.season}
	data-time={scene.timeOfDay}
	style={`--world-wind: ${scene.wind}; --gust-strength: ${gustStrength}`}
	aria-hidden="true"
>
	{#if snow && !motion.reducedMotion}
		<div class="ambient-snow">
			{#each snowFlakes as flake (flake.x)}
				<span
					class="ambient-snow-flake"
					style:left={`${flake.x}%`}
					style:width={`${flake.size}px`}
					style:animation-duration={`${flake.duration}s`}
					style:animation-delay={`${flake.delay}s`}
				></span>
			{/each}
		</div>
	{/if}
	{#each skyEffects as effect (effect.id)}
		{@const anchor = anchorFor(effect)}
		<span
			class={`world-effect world-${effect.kind} ${effect.className ?? ''}`.trim()}
			data-anchor={anchor ? imageAnchorMode(anchor) : undefined}
			style={styleForEffect(effect)}
		></span>
	{/each}

	{#if activeMoment?.kind === 'cloud-light'}
		<!-- En molnskugga som glider förbi: ett lager, bara opacity och transform. -->
		<span
			class="world-cloud-light"
			style={`--duration: ${activeMoment.durationMs}ms; --intensity: ${activeMoment.intensity}`}
		></span>
	{/if}

	{#if activeEvent && (activeEvent.kind === 'bird' || activeEvent.kind === 'butterfly')}
		<span
			class={`world-effect world-${activeEvent.kind} ${activeEvent.className ?? ''}`.trim()}
			style={effectStyle(activeEvent)}
		></span>
	{/if}

	{#if activeFauna}
		<span
			class={`world-effect world-${activeFauna.kind} world-fauna-recurring ${activeFauna.className ?? ''}`.trim()}
			style={effectStyle(activeFauna)}
		>
			{#if activeFauna.kind === 'bird'}
				{#each Array(activeFauna.flockSize ?? 1) as _}
					<i class="bird-silhouette"></i>
				{/each}
			{/if}
		</span>
	{/if}

	<WaterLayer effects={waterEffects} variationSeed={sceneVariationSeed} wind={scene.wind} />
	{#if activeEvent?.kind === 'water'}
		<span
			class={`world-effect world-${activeEvent.kind} ${activeEvent.className ?? ''}`.trim()}
			style={effectStyle(activeEvent)}
		></span>
	{/if}

	{#each foregroundEffects as effect (effect.id)}
		{@const anchor = anchorFor(effect)}
		<span
			class={`world-effect world-${effect.kind} ${effect.className ?? ''}`.trim()}
			data-anchor={anchor ? imageAnchorMode(anchor) : undefined}
			style={styleForEffect(effect)}
		></span>
	{/each}

	{#if activeMoment?.kind === 'evening-life'}
		<span
			class="world-evening-life"
			data-position={activeMoment.positionIndex}
			style={`--duration: ${activeMoment.durationMs}ms`}
		>
			{#each Array(activeMoment.count) as _}
				<i></i>
			{/each}
		</span>
	{/if}

	{#if isVisibleEffect('foliage') && sessionSeed}
		<LeafLayer season={scene.season} {sessionSeed} gust={leafGust} />
	{/if}

	{#if relationshipStage >= 1 && isVisibleEffect('water')}
		<!-- Ett diskret naturtecken, inte en belöning eller indikator. -->
		<span class="world-presence-sign" aria-hidden="true"></span>
	{/if}

</div>

<style>
	.living-world,
	.world-effect { position: absolute; pointer-events: none; }
	.living-world { inset: 0; z-index: 1; overflow: hidden; contain: layout paint style; isolation: isolate; }
	.world-effect { left: var(--x, 0); top: var(--y, 0); width: var(--w, auto); height: var(--h, auto); opacity: 0; will-change: transform, opacity; }
	.is-paused :global(.world-effect) { animation-play-state: paused !important; }
	.ambient-snow { position: absolute; inset: 0; overflow: hidden; container-type: size; }
	.ambient-snow-flake {
		position: absolute;
		top: -2px;
		aspect-ratio: 1;
		border-radius: 50%;
		background: rgb(236 244 255 / 0.6);
		animation: snow-fall linear infinite;
	}
	.is-paused .ambient-snow-flake { animation-play-state: paused; }
	@keyframes snow-fall {
		from { transform: translate3d(0, 0, 0); }
		to { transform: translate3d(calc(3px + var(--world-wind) * 9px), calc(100cqh + 4px), 0); }
	}
	@media (prefers-reduced-motion: reduce) { .ambient-snow { display: none; } }

	/* ── Bildankrade lager ────────────────────────────────────────────────
	   Samma matematik som `object-fit: cover`, uttryckt i scenrutans egna
	   enheter. Se $lib/world/coverGeometry för specifikationen och testerna:

	     renderedWidth  = max(100cqw, 100cqh * aspect)      // cover = största skalan
	     renderedHeight = max(100cqh, 100cqw / aspect)
	     left = (100cqw - renderedWidth) * posX + imgX * renderedWidth
	     top  = (100cqh - renderedHeight) * posY + imgY * renderedHeight

	   Bildens proportioner och object-position ärvs från scenrutan, så samma
	   mediefråga som byter `object-position` byter också ankringen. Ett lager
	   vars punkt hamnar utanför beskärningen hamnar utanför rutan och klipps av
	   `overflow: hidden` - det flyttas aldrig in till en falsk position.

	   Utan container query-enheter faller lagret tillbaka på sina
	   scenrymdsvärden (--x/--y ovan), vilket är dagens beteende. */
	@supports (container-type: size) and (width: 1cqw) {
		.living-world { container-type: size; }

		.world-effect[data-anchor='image'],
		.world-effect[data-anchor='image-box'] {
			--rendered-w: max(100cqw, 100cqh * var(--scene-image-aspect, 1));
			--rendered-h: max(100cqh, 100cqw / var(--scene-image-aspect, 1));
			left: calc(
				(100cqw - var(--rendered-w)) * var(--scene-image-pos-x, 0.5) +
					var(--img-x, 0) * var(--rendered-w)
			);
			top: calc(
				(100cqh - var(--rendered-h)) * var(--scene-image-pos-y, 0.5) +
					var(--img-y, 0) * var(--rendered-h)
			);
		}

		.world-effect[data-anchor='image-box'] {
			width: calc(var(--img-w, 0) * var(--rendered-w));
			height: calc(var(--img-h, 0) * var(--rendered-h));
		}
	}

	.world-light { inset: -18% auto auto -10%; width: 58%; height: 70%; border-radius: 50%; background: radial-gradient(circle, rgba(255, 243, 206, 0.24) 0%, rgba(255, 243, 206, 0.08) 44%, transparent 72%); opacity: var(--opacity, 0.42); animation: worldLightShift var(--duration, 52000ms) ease-in-out infinite alternate; transition: opacity 1200ms ease, background 1200ms ease; }
	.living-world[data-time='morning'] .world-light { background: radial-gradient(circle at 28% 42%, rgba(255, 215, 154, 0.3) 0%, rgba(255, 227, 182, 0.11) 46%, transparent 74%); }
	.living-world[data-time='day'] .world-light { inset: -22% auto auto 12%; background: radial-gradient(circle, rgba(232, 245, 255, 0.2) 0%, rgba(206, 230, 255, 0.07) 46%, transparent 75%); }
	.living-world[data-time='evening'] .world-light { inset: -12% -8% auto auto; background: radial-gradient(circle at 62% 38%, rgba(255, 187, 120, 0.28) 0%, rgba(255, 208, 158, 0.1) 47%, transparent 74%); }
	.living-world[data-time='night'] .world-light { background: radial-gradient(circle, rgba(171, 204, 255, 0.1) 0%, rgba(171, 204, 255, 0.035) 46%, transparent 74%); }
	.world-cloud { border-radius: 50% 54% 48% 52% / 56% 48% 52% 44%; background: radial-gradient(ellipse at 20% 65%, rgba(250, 246, 231, 0.54), transparent 42%), radial-gradient(ellipse at 48% 45%, rgba(255, 252, 241, 0.64), transparent 48%), radial-gradient(ellipse at 78% 61%, rgba(236, 241, 230, 0.46), transparent 44%); filter: blur(12px); mix-blend-mode: soft-light; opacity: 0; transform: translate3d(calc(-8% + var(--cloud-offset-x, 0%)), var(--cloud-offset-y, 0%), 0) scale(var(--scale, 1)); animation: cloudDrift var(--cloud-duration, var(--duration, 140000ms)) linear var(--cloud-delay, var(--delay, 0ms)) infinite; transition: filter 1200ms ease; }
	.cloud-front { filter: blur(16px); }
	.living-world[data-time='morning'] .world-cloud { --cloud-layer-opacity: 0.86; }
	.living-world[data-time='day'] .world-cloud { --cloud-layer-opacity: 1; mix-blend-mode: screen; }
	.living-world[data-time='evening'] .world-cloud { --cloud-layer-opacity: 0.72; }
	.living-world[data-time='night'] .world-cloud {
		--cloud-layer-opacity: 0.14;
		background:
			radial-gradient(ellipse at 20% 65%, rgba(178, 194, 214, 0.14), transparent 58%),
			radial-gradient(ellipse at 48% 45%, rgba(191, 204, 220, 0.18), transparent 62%),
			radial-gradient(ellipse at 78% 61%, rgba(162, 181, 201, 0.12), transparent 58%);
		filter: blur(32px) saturate(0.5) brightness(0.62);
	}
	/* Månen har ingen egen animation eller timer. worldScene.ts deklarerar den före
	   .world-cloud, så molnen behåller sitt vanliga lager ovanpå halo och månskiva. */
	.world-moon { width: clamp(3.25rem, 7vw, 5.5rem); aspect-ratio: 1; height: auto; border-radius: 50%; background: radial-gradient(circle, rgba(239, 217, 154, 0.15) 0%, rgba(226, 199, 138, 0.07) 42%, transparent 72%); opacity: var(--opacity, 0.82); transform: translate3d(-50%, -50%, 0); }
	.world-moon::after { content: ''; position: absolute; inset: 31%; border-radius: 50%; background: radial-gradient(circle at 35% 30%, rgba(239, 217, 154, 0.82) 0%, rgba(226, 199, 138, 0.7) 58%, rgba(184, 157, 105, 0.58) 100%); box-shadow: 0 0 14px rgba(226, 199, 138, 0.13); }
	/* Medvetet ett mjukt sken utan skarp skiva - scenbilden har redan en inbakad
	   sol, och en andra tydlig solskiva skulle läsa som två solar. Det här lagret
	   visar var dagsljuset kommer ifrån, inte solen själv. */
	.world-sun {
		width: clamp(5rem, 13vw, 10rem);
		aspect-ratio: 1;
		height: auto;
		border-radius: 50%;
		background: radial-gradient(
			circle,
			rgba(255, 243, 214, 0.72) 0%,
			rgba(255, 226, 163, 0.34) 34%,
			rgba(255, 206, 138, 0.14) 58%,
			transparent 76%
		);
		filter: blur(6px);
		opacity: var(--opacity, 0.6);
		mix-blend-mode: screen;
		transform: translate3d(-50%, -50%, 0);
	}
	.living-world[data-time='day'] .world-sun {
		background: radial-gradient(
			circle,
			rgba(255, 252, 240, 0.78) 0%,
			rgba(255, 244, 209, 0.36) 34%,
			rgba(233, 240, 255, 0.14) 60%,
			transparent 78%
		);
	}
	/* Låg sjödimma i flera brutna band. Radiella fält ger mjuka luckor mellan
	   sjoken, så vattenytan aldrig täcks av en jämn rektangulär hinna. */
	.world-mist {
		--mist-scene-level: 1;
		--mist-drift: 5%;
		--mist-rise: -1.2%;
		border-radius: 48% 58% 46% 54% / 62% 48% 57% 43%;
		background:
			radial-gradient(ellipse at 17% 58%, rgba(238, 245, 239, 0.5) 0 16%, transparent 43%),
			radial-gradient(ellipse at 48% 42%, rgba(229, 240, 237, 0.42) 0 19%, transparent 48%),
			radial-gradient(ellipse at 79% 62%, rgba(215, 231, 232, 0.34) 0 14%, transparent 42%);
		filter: blur(8px);
		mix-blend-mode: soft-light;
		animation: mistDrift var(--duration, 126000ms) cubic-bezier(0.42, 0, 0.3, 1) var(--delay, 0ms) infinite;
	}
	.mist-two {
		--mist-drift: 3.6%;
		--mist-rise: -0.7%;
		filter: blur(10px);
	}
	.mist-three {
		--mist-drift: 6.4%;
		--mist-rise: -1.6%;
		background:
			radial-gradient(ellipse at 23% 52%, rgba(224, 235, 232, 0.34) 0 15%, transparent 44%),
			radial-gradient(ellipse at 67% 58%, rgba(211, 227, 229, 0.28) 0 18%, transparent 49%);
		filter: blur(7px);
	}
	.living-world[data-time='day'] .world-mist { filter: blur(10px); }
	.living-world[data-time='night'] .world-mist {
		background:
			radial-gradient(ellipse at 17% 58%, rgba(178, 196, 207, 0.4) 0 16%, transparent 43%),
			radial-gradient(ellipse at 48% 42%, rgba(163, 184, 200, 0.34) 0 19%, transparent 48%),
			radial-gradient(ellipse at 79% 62%, rgba(145, 169, 188, 0.28) 0 14%, transparent 42%);
		mix-blend-mode: screen;
	}
	.world-foliage { transform-origin: 50% 100%; background: radial-gradient(ellipse at 24% 88%, rgba(111, 148, 94, 0.34), transparent 46%), radial-gradient(ellipse at 60% 82%, rgba(151, 177, 102, 0.2), transparent 52%), linear-gradient(180deg, transparent 14%, rgba(89, 131, 83, 0.13), transparent 76%); filter: blur(0.35px); opacity: var(--opacity, 0.14); animation: foliageBreathe var(--foliage-duration, var(--duration, 52000ms)) cubic-bezier(0.42, 0, 0.24, 1) var(--foliage-delay, var(--delay, 0ms)) infinite; }
	/* Vindpust: de fristående egenskaperna rotate/translate läggs ovanpå den
	   löpande transform-animationen. Animationen startas aldrig om eller byter
	   takt (att ändra animation-duration mitt i en loop får lagret att hoppa).
	   Pusten lutar in snabbare än den släpper. */
	.world-foliage { transition: rotate 3200ms cubic-bezier(0.33, 0, 0.2, 1), translate 3200ms cubic-bezier(0.33, 0, 0.2, 1); }
	.is-wind-event .world-foliage {
		rotate: calc(-1.1deg * var(--gust-strength, 0.7) * (0.55 + var(--depth, 0.5)));
		translate: calc(-1.4px * var(--gust-strength, 0.7) * (0.55 + var(--depth, 0.5))) 0;
		transition-duration: 1800ms;
	}
	.is-wind-event .canopy-right { rotate: calc(-0.45deg * var(--gust-strength, 0.7)); }
	/* Baslagren behöver läsa som växtlighet, inte som en grön färgdis. Smala,
	   halvtransparenta bladstråk sitter i samma befintliga rektanglar och följer
	   därför samma rotpunkt och djupmodell som tidigare. */
	.grass-left,
	.grass-bank {
		background:
			linear-gradient(76deg, transparent 47%, rgba(103, 143, 83, 0.5) 49% 51%, transparent 53%) 0 100% / 29px 36% repeat-x,
			linear-gradient(103deg, transparent 47%, rgba(126, 157, 91, 0.42) 49% 51%, transparent 53%) 11px 100% / 43px 29% repeat-x,
			radial-gradient(ellipse at 20% 94%, rgba(76, 116, 68, 0.3) 0 11%, transparent 19%),
			linear-gradient(180deg, transparent 69%, rgba(65, 103, 65, 0.25) 100%);
	}
	.grass-left { transform-origin: 26% 100%; }
	.grass-bank { transform-origin: 64% 100%; }
	.progress-living-world .grass-left,
	.progress-living-world .grass-bank { opacity: calc(var(--opacity, 0.2) * 1.12); }
	/* Beständig markvegetation för Growth Garden. Samma foliage-lager och
	   vindanimation som övrig värld, med små, låga former i strandperspektiv. */
	.shore-sprigs { transform-origin: 42% 100%; background: radial-gradient(ellipse at 18% 90%, rgba(83, 124, 73, 0.65) 0 16%, transparent 19%), radial-gradient(ellipse at 42% 77%, rgba(119, 151, 88, 0.58) 0 13%, transparent 17%), radial-gradient(ellipse at 68% 88%, rgba(77, 112, 70, 0.58) 0 18%, transparent 22%), linear-gradient(180deg, transparent 35%, rgba(73, 109, 66, 0.34) 100%); }
	.bank-groundcover { transform-origin: 56% 100%; background: radial-gradient(ellipse at 14% 85%, rgba(74, 113, 68, 0.72) 0 15%, transparent 19%), radial-gradient(ellipse at 36% 68%, rgba(122, 149, 84, 0.52) 0 12%, transparent 16%), radial-gradient(ellipse at 62% 83%, rgba(92, 132, 74, 0.62) 0 19%, transparent 24%), radial-gradient(ellipse at 84% 72%, rgba(133, 157, 91, 0.44) 0 10%, transparent 15%), linear-gradient(180deg, transparent 26%, rgba(62, 101, 62, 0.4) 100%); }
	.shore-understory { transform-origin: 68% 100%; background: radial-gradient(ellipse at 17% 84%, rgba(70, 110, 65, 0.7) 0 17%, transparent 21%), radial-gradient(ellipse at 43% 62%, rgba(125, 151, 87, 0.56) 0 13%, transparent 17%), radial-gradient(ellipse at 74% 82%, rgba(86, 125, 69, 0.68) 0 21%, transparent 26%), linear-gradient(180deg, transparent 22%, rgba(60, 96, 60, 0.42) 100%); }
	.settled-foreground { transform-origin: 58% 100%; background: radial-gradient(ellipse at 12% 90%, rgba(68, 105, 64, 0.78) 0 19%, transparent 23%), radial-gradient(ellipse at 35% 72%, rgba(115, 142, 79, 0.54) 0 13%, transparent 17%), radial-gradient(ellipse at 60% 85%, rgba(77, 118, 66, 0.72) 0 20%, transparent 25%), radial-gradient(ellipse at 86% 77%, rgba(130, 149, 84, 0.46) 0 11%, transparent 16%), linear-gradient(180deg, transparent 25%, rgba(58, 92, 59, 0.46) 100%); }
	/* Ligger ovanpå den fotografiska grenen uppe till höger (companion-hero-scene) -
	   transform-origin nära bildens överkant, dvs där grenen kommer in i bild, inte
	   mitt i klungan, så rörelsen ser ut som en gren som svajar, inte hela trädet. */
	.canopy-right { transform-origin: 78% 0%; background: radial-gradient(ellipse at 40% 15%, rgba(133, 154, 80, 0.24), transparent 60%), radial-gradient(ellipse at 72% 35%, rgba(87, 126, 74, 0.2), transparent 62%); filter: blur(0.7px); animation: canopySway var(--foliage-duration, var(--duration, 33000ms)) cubic-bezier(0.42, 0, 0.24, 1) var(--foliage-delay, var(--delay, 0ms)) infinite; }
	.progress-living-world .canopy-right { opacity: calc(var(--opacity, 0.16) * 1.08); }

	.world-drift { border-radius: 50%; background: radial-gradient(circle, rgba(255, 255, 255, 0.98) 0%, rgba(255, 255, 255, 0.4) 45%, transparent 72%); filter: blur(0.5px); mix-blend-mode: screen; opacity: 0; animation: driftFloat var(--duration, 13000ms) ease-in-out var(--delay, 0ms) infinite; }
	/* Driftpartiklarna är avsedda som små ljus i dags-/skymningsvärlden, men
	   blir tydliga vita ovaler mot Framstegs natthimmel. Nattens enda
	   koncentrerade ljusform ska vara månen. */
	.progress-living-world[data-time='night'] .world-drift { display: none; }
	.world-event-water { border-radius: 50%; border: 1px solid rgba(235, 248, 246, 0.42); transform: translate3d(-50%, -50%, 0) scale(calc(var(--scale, 1) * 0.64)); animation: waterRing var(--duration, 4800ms) ease-out both; }
	.world-bird { transform: translate3d(0, 0, 0) scale(var(--scale, 0.75)); }
	.world-bird:not(.world-fauna-recurring)::before, .world-bird:not(.world-fauna-recurring)::after { content: ''; position: absolute; top: 34%; width: 50%; height: 42%; border-top: 1.5px solid rgba(36, 49, 45, 0.42); border-radius: 999px 999px 0 0; }
	.world-bird:not(.world-fauna-recurring)::before { left: 0; transform: rotate(-13deg); }
	.world-bird:not(.world-fauna-recurring)::after { right: 0; transform: rotate(13deg); }
	.world-fauna-recurring .bird-silhouette { position: absolute; left: 4%; top: 44%; width: clamp(5px, 22%, 9px); aspect-ratio: 2 / 1; }
	.world-fauna-recurring .bird-silhouette::before, .world-fauna-recurring .bird-silhouette::after { content: ''; position: absolute; top: 18%; width: 54%; height: 58%; border-top: 1.2px solid rgba(30, 43, 43, 0.58); border-radius: 999px 999px 0 0; }
	.world-fauna-recurring .bird-silhouette::before { left: 0; transform: rotate(-15deg); }
	.world-fauna-recurring .bird-silhouette::after { right: 0; transform: rotate(15deg); }
	.world-fauna-recurring .bird-silhouette:nth-child(2) { left: 39%; top: 64%; transform: scale(0.82); }
	.world-fauna-recurring .bird-silhouette:nth-child(3) { left: 72%; top: 24%; transform: scale(0.68); }
	.world-event-bird { animation: birdGlide var(--duration, 10000ms) ease-in-out both; }
	.world-fauna-recurring.world-event-bird { animation-name: progressBirdGlide; }
	.world-butterfly { border-radius: 50%; transform: translate3d(0, 0, 0) scale(var(--scale, 1)); }
	.world-butterfly::before, .world-butterfly::after { content: ''; position: absolute; top: 18%; width: 45%; height: 58%; border-radius: 70% 30% 70% 30%; background: rgba(245, 196, 135, 0.42); filter: blur(0.2px); }
	.world-butterfly::before { left: 0; transform-origin: 100% 60%; animation: butterflyWing 980ms ease-in-out infinite alternate; }
	.world-butterfly::after { right: 0; transform: scaleX(-1); transform-origin: 0 60%; animation: butterflyWing 980ms ease-in-out 160ms infinite alternate; }
	.world-event-butterfly { animation: butterflyPass var(--duration, 7000ms) ease-in-out both; }
	.world-fauna-recurring.world-event-butterfly { animation-name: progressButterflyPass; }
	/* Molnljus: en mjuk skugga som sveper över scenen i några sekunder och
	   sänker ljuset lite. Ingen blend-mode eller filter över hela scenen. */
	.world-cloud-light { position: absolute; inset: -10% -40%; pointer-events: none; opacity: 0; background: radial-gradient(ellipse 42% 72% at 50% 44%, rgba(34, 48, 58, 0.55), rgba(34, 48, 58, 0.18) 48%, transparent 74%); animation: cloudLightPass var(--duration, 11000ms) ease-in-out both; }
	/* Kvällsliv: två-tre små varma punkter som tonar in, driver en bit och tonar
	   ut en gång. Ingen blinkande loop - det ska aldrig läsas som glitter. */
	.world-evening-life { position: absolute; left: 60%; top: 63%; width: clamp(56px, 15%, 140px); height: clamp(28px, 8%, 64px); pointer-events: none; }
	.world-evening-life[data-position='1'] { left: 26%; top: 69%; }
	.world-evening-life i { position: absolute; left: 12%; top: 62%; width: 3px; height: 3px; border-radius: 50%; background: rgba(255, 228, 166, 0.9); box-shadow: 0 0 4px rgba(255, 214, 140, 0.4); opacity: 0; animation: eveningMote var(--duration, 16000ms) ease-in-out both; }
	.world-evening-life i:nth-child(2) { left: 54%; top: 20%; animation-duration: calc(var(--duration, 16000ms) * 0.78); animation-delay: calc(var(--duration, 16000ms) * 0.16); }
	.world-evening-life i:nth-child(3) { left: 86%; top: 74%; width: 2px; height: 2px; animation-duration: calc(var(--duration, 16000ms) * 0.66); animation-delay: calc(var(--duration, 16000ms) * 0.28); }
	.world-presence-sign { position: absolute; left: 61%; top: 66%; width: clamp(22px, 4.4%, 46px); height: clamp(5px, 0.8%, 8px); border-radius: 50%; border: 1px solid rgba(228, 239, 218, 0.18); opacity: 0; transform: translate3d(-50%, -50%, 0) scale(0.6); animation: presenceRipple 29s ease-out 9s infinite; }

	/* Parallax: --depth (0 = längst bort, 1 = närmast) skalar rörelselängden, så
	   avlägsna lager driver kortare och långsammare än nära. Se EFFECT_DEPTHS i
	   $lib/worldScene för djupordningen. */
	@keyframes worldLightShift { from { transform: translate3d(0, 0, 0) scale(1); } to { transform: translate3d(calc(2.2% * (0.4 + var(--depth, 0.5))), calc(1.6% * (0.4 + var(--depth, 0.5))), 0) scale(1.035); } }
	@keyframes cloudDrift { 0%, 8%, 100% { opacity: 0; transform: translate3d(calc(-10% + var(--cloud-offset-x, 0%)), var(--cloud-offset-y, 0%), 0) scale(var(--scale, 1)); } 18%, 72% { opacity: calc(var(--opacity, 0.1) * var(--cloud-layer-opacity, 1)); } 86% { opacity: 0; transform: translate3d(calc((12% + (28% * var(--world-wind, 0.18))) * (0.5 + var(--depth, 0.5)) + var(--cloud-offset-x, 0%)), calc(-3% + var(--cloud-offset-y, 0%)), 0) scale(var(--scale, 1)); } }
	@keyframes mistDrift {
		0%, 14%, 100% {
			opacity: calc(var(--opacity, 0.14) * var(--mist-scene-level) * 0.3);
			transform: translate3d(-2.8%, 0, 0) scaleX(0.98);
		}
		36% {
			opacity: calc(var(--opacity, 0.14) * var(--mist-scene-level) * 0.72);
			transform: translate3d(calc(var(--mist-drift) * 0.28), -0.25%, 0) scaleX(1.015);
		}
		52%, 67% {
			opacity: calc(var(--opacity, 0.14) * var(--mist-scene-level) * 0.94);
			transform: translate3d(calc(var(--mist-drift) * (0.5 + var(--depth, 0.5))), var(--mist-rise), 0) scaleX(1.035);
		}
		86% {
			opacity: calc(var(--opacity, 0.14) * var(--mist-scene-level) * 0.46);
			transform: translate3d(calc(var(--mist-drift) * 0.44), -0.35%, 0) scaleX(1.01);
		}
	}
	/* Vinden kommer i perioder i stället för en likadan svallrörelse per varv: en
	   svag period, stiltje, sedan en tydligare men fortfarande lågmäld pust. Lagren
	   har olika duration (29-43s) och negativa delays i worldScene, så perioderna
	   infaller osynkat mellan dem. */
	@keyframes foliageBreathe {
		0%, 18%, 46%, 58%, 100% { transform: rotate(0deg) translate3d(0, 0, 0); }
		31% { transform: rotate(calc(-0.62deg * (0.55 + var(--depth, 0.5)) * var(--wind-amplitude, 1))) translate3d(calc(-0.82px * (0.55 + var(--depth, 0.5)) * var(--wind-amplitude, 1)), -0.2px, 0); }
		74%, 82% { transform: rotate(calc((-1.9deg - (0.8deg * var(--world-wind, 0.18))) * (0.55 + var(--depth, 0.5)) * var(--wind-amplitude, 1))) translate3d(calc((-1.8px - (1.8px * var(--world-wind, 0.18))) * (0.55 + var(--depth, 0.5)) * var(--wind-amplitude, 1)), -0.55px, 0); }
	}
	/* Svag, ojämn vindpust i grenen - ojämna procentsteg och skilda +/- värden
	   (inte ett symmetriskt fram-och-tillbaka) så det inte känns mekaniskt
	   loopat. Börjar och slutar i samma läge så loopen inte hackar till. */
	@keyframes canopySway {
		0%, 20%, 48%, 60%, 100% { transform: rotate(0deg) translate3d(0, 0, 0); }
		34% { transform: rotate(calc(-0.22deg * var(--wind-amplitude, 1))) translate3d(calc(-0.7px * var(--wind-amplitude, 1)), 0.15px, 0); }
		74%, 80% { transform: rotate(calc(-0.68deg * var(--wind-amplitude, 1))) translate3d(calc(-2.1px * var(--wind-amplitude, 1)), 0.55px, 0); }
		88% { transform: rotate(calc(0.14deg * var(--wind-amplitude, 1))) translate3d(calc(0.45px * var(--wind-amplitude, 1)), -0.1px, 0); }
	}
	/* Långsamt svävande ljuspartiklar i övre delen av scenen - synliga inom några sekunder, hela tiden. */
	@keyframes driftFloat { 0% { opacity: 0; transform: translate3d(0, 8%, 0) scale(0.8); } 12% { opacity: var(--opacity, 0.5); } 50% { transform: translate3d(calc(3% * (0.5 + var(--depth, 0.5))), calc(-10% * (0.5 + var(--depth, 0.5))), 0) scale(1.08); opacity: calc(var(--opacity, 0.5) * 0.8); } 88% { opacity: var(--opacity, 0.5); } 100% { opacity: 0; transform: translate3d(calc(-2.5% * (0.5 + var(--depth, 0.5))), calc(-22% * (0.5 + var(--depth, 0.5))), 0) scale(0.85); } }
	@keyframes waterRing { 0% { opacity: 0; transform: translate3d(-50%, -50%, 0) scale(calc(var(--scale, 1) * 0.64)); } 14% { opacity: var(--opacity, 0.16); } 46% { opacity: var(--opacity, 0.16); transform: translate3d(-50%, -50%, 0) scale(calc(var(--scale, 1) * 1.05)); } 78% { opacity: calc(var(--opacity, 0.16) * 0.4); transform: translate3d(-50%, -50%, 0) scale(calc(var(--scale, 1) * 1.22)); } 100% { opacity: 0; transform: translate3d(-50%, -50%, 0) scale(calc(var(--scale, 1) * 1.34)); } }
	@keyframes birdGlide { 0% { opacity: 0; transform: translate3d(0, 0, 0) scale(var(--scale, 0.75)); } 12% { opacity: var(--opacity, 0.18); } 82% { opacity: calc(var(--opacity, 0.18) * 0.65); transform: translate3d(92vw, -2.2rem, 0) scale(var(--scale, 0.75)); } 100% { opacity: 0; transform: translate3d(108vw, -2.8rem, 0) scale(var(--scale, 0.75)); } }
	@keyframes progressBirdGlide { 0% { opacity: 0; transform: translate3d(0, 0, 0) scale(var(--scale, 0.75)); } 12% { opacity: var(--opacity, 0.18); transform: translate3d(9vw, -0.2rem, 0) scale(var(--scale, 0.75)); } 38% { opacity: calc(var(--opacity, 0.18) * 0.9); transform: translate3d(34vw, -0.8rem, 0) scale(var(--scale, 0.75)); } 67% { opacity: calc(var(--opacity, 0.18) * 0.76); transform: translate3d(64vw, -0.45rem, 0) scale(var(--scale, 0.75)); } 88% { opacity: calc(var(--opacity, 0.18) * 0.5); transform: translate3d(88vw, -1.35rem, 0) scale(var(--scale, 0.75)); } 100% { opacity: 0; transform: translate3d(104vw, -1.1rem, 0) scale(var(--scale, 0.75)); } }
	@keyframes butterflyPass { 0% { opacity: 0; transform: translate3d(0, 0, 0) scale(var(--scale, 1)) rotate(-5deg); } 12% { opacity: var(--opacity, 0.24); } 80% { opacity: calc(var(--opacity, 0.24) * 0.72); transform: translate3d(18vw, -4.4rem, 0) scale(var(--scale, 1)) rotate(8deg); } 100% { opacity: 0; transform: translate3d(26vw, -3.2rem, 0) scale(var(--scale, 1)) rotate(-3deg); } }
	@keyframes progressButterflyPass { 0% { opacity: 0; transform: translate3d(0, 0, 0) scale(var(--scale, 1)) rotate(-5deg); } 14% { opacity: var(--opacity, 0.24); transform: translate3d(2.5vw, -0.7rem, 0) scale(var(--scale, 1)) rotate(4deg); } 37% { transform: translate3d(7vw, -2.1rem, 0) scale(var(--scale, 1)) rotate(-7deg); } 61% { opacity: calc(var(--opacity, 0.24) * 0.86); transform: translate3d(12vw, -1.35rem, 0) scale(var(--scale, 1)) rotate(8deg); } 82% { transform: translate3d(18vw, -3rem, 0) scale(var(--scale, 1)) rotate(-4deg); } 100% { opacity: 0; transform: translate3d(23vw, -2.35rem, 0) scale(var(--scale, 1)) rotate(3deg); } }
	@keyframes butterflyWing { from { transform: rotateY(0deg) rotate(8deg); } to { transform: rotateY(54deg) rotate(-6deg); } }
	@keyframes cloudLightPass { 0% { opacity: 0; transform: translate3d(-18%, 0, 0); } 32%, 62% { opacity: calc(0.2 * var(--intensity, 0.8)); } 100% { opacity: 0; transform: translate3d(18%, 0, 0); } }
	@keyframes eveningMote { 0% { opacity: 0; transform: translate3d(0, 0, 0); } 30%, 64% { opacity: 0.5; } 100% { opacity: 0; transform: translate3d(9px, -12px, 0); } }
	@keyframes presenceRipple { 0%, 48%, 100% { opacity: 0; transform: translate3d(-50%, -50%, 0) scale(0.6); } 56% { opacity: 0.18; } 78% { opacity: 0.03; transform: translate3d(-50%, -50%, 0) scale(1.28); } }

	@media (prefers-reduced-motion: reduce) {
		.world-effect { animation: none !important; transform: none !important; rotate: none !important; translate: none !important; transition: none !important; }
		.world-cloud-light, .world-evening-life { display: none; }
		.world-moon, .world-sun { transform: translate3d(-50%, -50%, 0) !important; }
		.world-bird, .world-butterfly, .world-drift, .world-event-water, .world-presence-sign { opacity: 0 !important; }
		.world-light, .world-foliage { opacity: calc(var(--opacity, 0.12) * 0.5); }
		.world-mist { opacity: calc(var(--opacity, 0.12) * var(--mist-scene-level, 1) * 0.62); }
		.world-cloud { opacity: calc(var(--opacity, 0.12) * var(--cloud-layer-opacity, 1) * 0.5); }
	}

	/* På smala vyer prioriteras stugan, följeslagaren och Kvällstugans ingång. De
	   rikaste stranddetaljerna får falla bort innan de kan göra beskärningen rörig. */
	@media (max-width: 620px) {
		.hero-living-world .shore-understory,
		.hero-living-world .settled-foreground { display: none; }
		.hero-living-world .bank-groundcover { opacity: calc(var(--opacity, 0.12) * 0.72); }
	}
</style>
