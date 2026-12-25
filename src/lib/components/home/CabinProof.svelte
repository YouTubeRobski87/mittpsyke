<script lang="ts">
	// Hero-scenen på startsidan: landskapet utifrån i solnedgången, med
	// personen och Balder vid lägerelden. Den bär stämning, inte bevis, och
	// inget i den är klickbart. (Stegkortet som visade kvällsincheckningens
	// första fråga avvecklades med Kvällstugan i renodling 2027 fas 2.)
	import {
		PROGRESS_CABIN_LAKESIDE_SUNSET_SCENE_FALLBACK,
		PROGRESS_CABIN_LAKESIDE_SUNSET_SCENE_SRCSET,
		PROGRESS_COMPANION_BEAR_BACK_SITTING_IMAGE
	} from '$lib/progressCompanion';

	let { priority = false }: { priority?: boolean } = $props();
</script>

<figure class="cabin-proof cabin-proof--scene">
	<div class="cabin-proof-scene">
		<img
			class="cabin-proof-scene-image"
			srcset={PROGRESS_CABIN_LAKESIDE_SUNSET_SCENE_SRCSET}
			sizes="(max-width: 759px) calc(100vw - 2.5rem), (min-width: 900px) 60vw, 520px"
			src={PROGRESS_CABIN_LAKESIDE_SUNSET_SCENE_FALLBACK}
			alt="Platsen utifrån i solnedgången: en person och följeslagaren Balder sitter tillsammans vid en lägereld på stranden och blickar ut över sjön, stugan lyser i skogsbrynet och solen står lågt över bergen."
			width="1672"
			height="941"
			loading={priority ? 'eager' : 'lazy'}
			fetchpriority={priority ? 'high' : undefined}
			decoding="async"
		/>

		<!-- Björnen ligger som eget lager, samma princip som följeslagaren i
			 Framsteg: scenbilden är fri från djur, och den som ska synas ritas
			 ovanpå. Frilägget är MittPsykes egen björn (Balder), här i en
			 bakåtvänd sittpose som följer personens blick ut över sjön. -->
		<img
			class="cabin-proof-bear"
			src={PROGRESS_COMPANION_BEAR_BACK_SITTING_IMAGE}
			alt=""
			aria-hidden="true"
			width="768"
			height="512"
			loading="lazy"
			fetchpriority="low"
			decoding="async"
		/>
	</div>
</figure>

<style>
	.cabin-proof {
		display: grid;
		gap: 0.9rem;
		margin: 0;
		font-family: var(--font-body);
	}

	.cabin-proof-scene {
		position: relative;
		overflow: hidden;
		border: 1px solid rgb(92 72 47 / 0.34);
		border-radius: 1.2rem;
		/* Grundtonen syns innan bilden laddat. Följer landskapsscenens mörkblå,
		   inte interiörens bruna, sedan hero bytte motiv. */
		background: #0d1727;
	}

	/* aspect-ratio + width/height på bilden håller höjden reserverad innan
	   bilden laddat, så proofen aldrig orsakar layout shift. */
	.cabin-proof-scene-image {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		object-fit: cover;
	}

	/* Björnen sitter på samma markplan, direkt till vänster om personen och på
	   motsatt sida från elden. Måtten är i procent av scenrutan, så den lilla
	   gruppen håller ihop i alla bredder. Dämpningen tar ner friläggets ljus till
	   scenens kvällsljus. */
	.cabin-proof-bear {
		position: absolute;
		left: 43%;
		bottom: 10%;
		width: 28.5%;
		height: auto;
		aspect-ratio: auto;
		object-fit: contain;
		filter: brightness(0.74) saturate(0.86) contrast(1.02)
			drop-shadow(0 0.3rem 0.45rem rgb(28 18 10 / 0.5));
		pointer-events: none;
	}
</style>
