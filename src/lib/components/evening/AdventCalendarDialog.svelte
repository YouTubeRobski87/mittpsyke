<script lang="ts">
	import { tick } from 'svelte';
	import { adventDoors } from '$lib/christmas-advent';

	let { day, onClose }: { day: number; onClose: () => void } = $props();
	let dialog: HTMLDialogElement;
	let selected = $state<(typeof adventDoors)[number] | null>(null);
	let heading = $state<HTMLHeadingElement>();
	let selectedButton: HTMLButtonElement | null = null;

	export function open() {
		selected = null;
		dialog.showModal();
	}

	export function close() {
		dialog.close();
	}

	async function openDoor(door: (typeof adventDoors)[number], button: HTMLButtonElement) {
		if (door.day > day) return;
		selectedButton = button;
		selected = door;
		await tick();
		heading?.focus();
	}

	async function showDoors() {
		selected = null;
		await tick();
		selectedButton?.focus();
	}
</script>

<dialog bind:this={dialog} onclose={onClose} aria-labelledby="advent-title">
	<header>
		<h2 id="advent-title">En stund för dig</h2>
		<button class="close" type="button" onclick={close}>Stäng</button>
	</header>
	<p>Du kan också bara läsa och stänga luckan.</p>
	<ol hidden={selected !== null} aria-label="Adventsluckorna">
		{#each adventDoors as door (door.day)}
			<li>
				<button
					type="button"
					disabled={door.day > day}
					aria-label={door.day > day ? `Lucka ${door.day}, öppnar ${door.day} december` : `Öppna lucka ${door.day}`}
					onclick={(event) => openDoor(door, event.currentTarget)}
				>{door.day}</button>
			</li>
		{/each}
	</ol>
	{#if selected}
		<section class="reflection" aria-labelledby="advent-reflection-title">
			<h3 id="advent-reflection-title" bind:this={heading} tabindex="-1">{selected.title}</h3>
			<p>{selected.text}</p>
			<button class="close" type="button" onclick={showDoors}>Till luckorna</button>
		</section>
	{/if}
</dialog>

<style>
	dialog {
		box-sizing: border-box;
		width: min(32rem, calc(100% - 1.5rem));
		max-height: min(85dvh, 42rem);
		overflow: auto;
		margin: auto;
		padding: clamp(1rem, 4vw, 1.75rem);
		border: 1px solid hsl(var(--border));
		border-radius: var(--radius-card, 1rem);
		background: hsl(var(--background));
		color: hsl(var(--foreground));
	}
	dialog::backdrop { background: rgb(18 13 10 / 0.62); }
	header { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
	h2 { font-family: var(--font-heading); font-size: clamp(1.35rem, 5vw, 1.85rem); }
	dialog > p { margin: 0.65rem 0 1.25rem; }
	ol { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; padding: 0; list-style: none; }
	ol[hidden] { display: none; }
	button { min-height: 44px; border-radius: 0.55rem; }
	li button { width: 100%; border: 1px solid hsl(var(--border)); background: hsl(var(--muted)); }
	li button:disabled { background: transparent; opacity: 0.6; cursor: default; }
	button:focus-visible { outline: 2px solid hsl(var(--ring)); outline-offset: 2px; }
	.close { padding: 0.25rem 0.65rem; text-decoration: underline; text-underline-offset: 0.2em; }
	.reflection { padding: 1.1rem; border-radius: var(--radius-card, 1rem); background: hsl(var(--muted)); }
	.reflection h3 { font-family: var(--font-heading); font-size: 1.35rem; margin-bottom: 0.5rem; }
	.reflection p { margin-bottom: 0.65rem; }
	@media (min-width: 500px) { ol { grid-template-columns: repeat(6, minmax(0, 1fr)); } }
</style>
