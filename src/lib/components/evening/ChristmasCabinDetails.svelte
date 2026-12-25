<script lang="ts">
	import AmbientWorld from '$lib/components/world/AmbientWorld.svelte';
	import { imageAnchorStyle } from '$lib/world/coverGeometry';
	import type { LivingWorldScene } from '$lib/worldScene';

	let { scene, moving, hasBook, hasVeranda, canSleep, openAdvent, openVeranda, openSleep }: {
		scene: LivingWorldScene;
		moving: boolean;
		hasBook: boolean;
		hasVeranda: boolean;
		canSleep: boolean;
		openAdvent: () => void;
		openVeranda: () => void;
		openSleep: () => void;
	} = $props();

	// Boxar mätta i 800 × 450-varianten, med samma utsnitt som mastern.
	function anchor(x: number, y: number, width: number, height: number) {
		return imageAnchorStyle({ x: x / 800, y: y / 450, width: width / 800, height: height / 450 });
	}
</script>

<div class="christmas-details">
	<div class="window" style={anchor(281, 76, 143, 148)}>
		<AmbientWorld {scene} visibleEffects={[]} visibleEventKinds={[]} snow={moving} />
	</div>
	<button class="spot" style={anchor(559, 91, 83, 137)} type="button" aria-label="Öppna adventskalendern" onclick={openAdvent}></button>
	{#if hasBook}
		<a class="spot" style={anchor(354, 337, 105, 47)} href="/dagbok" aria-label="Öppna min dagbok"></a>
	{/if}
	{#if hasVeranda}
		<button class="spot" style={anchor(695, 72, 103, 269)} type="button" aria-label="Gå ut på verandan" onclick={openVeranda}></button>
	{/if}
	{#if canSleep}
		<button class="spot" style={anchor(35, 283, 104, 100)} type="button" aria-label="Öppna Sovläge" onclick={openSleep}></button>
	{/if}
</div>

<style>
	.christmas-details {
		position: absolute;
		inset: 0;
		container-type: size;
		pointer-events: none;
	}
	.window, .spot {
		--image-width: max(100cqw, 100cqh * 1672 / 941);
		--image-height: max(100cqh, 100cqw * 941 / 1672);
		position: absolute;
		left: calc((100cqw - var(--image-width)) / 2 + var(--img-x) * var(--image-width));
		top: calc((100cqh - var(--image-height)) / 2 + var(--img-y) * var(--image-height));
		width: calc(var(--img-w) * var(--image-width));
		height: calc(var(--img-h) * var(--image-height));
	}
	.window {
		z-index: 1;
		overflow: hidden;
		mask-image:
			linear-gradient(to right, #000 19%, transparent 19% 23%, #000 23% 49%, transparent 49% 53%, #000 53% 74%, transparent 74% 77%, #000 77%),
			linear-gradient(to bottom, #000 44%, transparent 44% 49%, #000 49%);
		mask-composite: intersect;
	}
	.spot {
		z-index: 4;
		left: clamp(22px, calc((100cqw - var(--image-width)) / 2 + (var(--img-x) + var(--img-w) / 2) * var(--image-width)), calc(100cqw - 22px));
		top: clamp(22px, calc((100cqh - var(--image-height)) / 2 + (var(--img-y) + var(--img-h) / 2) * var(--image-height)), calc(100cqh - 22px));
		transform: translate(-50%, -50%);
		min-width: 44px;
		min-height: 44px;
		border: 0;
		padding: 0;
		border-radius: 0.4rem;
		background: transparent;
		pointer-events: auto;
		cursor: pointer;
	}
	.spot:hover { box-shadow: inset 0 0 1rem rgb(255 205 140 / 0.16); }
	.spot:focus-visible { outline: 2px solid rgb(255 214 150 / 0.95); outline-offset: -2px; }
</style>
