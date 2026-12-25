<script lang="ts">
	// Utkastkontinuitet på översikten (/dashboard), utan att flytta eller
	// duplicera lagringslogiken - readDiaryDraft
	// är den enda källan till sanning för anonyma dagboksutkast (se
	// $lib/diary-draft). Komponenten läser bara, skriver eller raderar aldrig
	// utkastet, och kör ingen AI-analys.
	import { onMount } from 'svelte';
	import { readDiaryDraft } from '$lib/diary-draft';

	let hasDraft = $state(false);

	onMount(() => {
		hasDraft = Boolean(readDiaryDraft());
	});
</script>

{#if hasDraft}
	<section class="draft-continuity" aria-labelledby="draft-continuity-title">
		<h2 id="draft-continuity-title">Ditt utkast finns kvar</h2>
		<p>Fortsätt där du slutade. Du väljer själv när du vill spara texten som ett inlägg.</p>
		<!-- Laddas som en ny sida: webbläsaren visar då sin egen laddning medan
		     dagboken hämtas, och knappen fungerar även i en flik som var öppen
		     före en uppdatering. Utan det kunde ett tryck se ut att inte göra något. -->
		<a class="draft-continuity-action" href="/dagbok/checkin#skriv-sjalv" data-sveltekit-reload>Fortsätt skriva</a>
	</section>
{/if}

<style>
	.draft-continuity {
		display: grid;
		gap: 0.4rem;
		padding: clamp(0.9rem, 2.4vw, 1.15rem);
		border: 1px solid hsl(var(--border));
		border-radius: 1rem;
		background: hsl(var(--surface));
		color: inherit;
	}

	.draft-continuity h2 {
		margin: 0;
		font-family: var(--font-heading);
		font-size: 1rem;
	}

	.draft-continuity p {
		margin: 0;
		color: hsl(var(--muted-foreground));
		font-size: 0.9rem;
		line-height: 1.5;
	}

	.draft-continuity-action {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: fit-content;
		min-height: 44px;
		margin-top: 0.15rem;
		padding: 0.6rem 1rem;
		border: 1px solid hsl(var(--primary));
		border-radius: 0.8rem;
		background: hsl(var(--primary));
		color: #ffffff;
		font-weight: 650;
		text-decoration: none;
	}

	.draft-continuity-action:hover {
		filter: brightness(1.08);
	}

	.draft-continuity-action:focus-visible {
		outline: 2px solid hsl(var(--primary));
		outline-offset: 2px;
	}
</style>
