<script module lang="ts">
	export const ADHD_ARTICLE_IMAGE = '/uploads/ADHD-lakemedel-och-minskad-dodlighet.png';
	const widths = [360, 480, 640, 800, 1024, 1280, 1600];
	const adhdImage = {
		width: 1672,
		height: 941,
		srcset: widths.map((width) =>
			`/uploads/article-variants/adhd-lakemedel-och-minskad-dodlighet-${width}.webp ${width}w`
		).join(', ')
	};
</script>

<script lang="ts">
	let {
		src,
		alt,
		class: imageClass,
		sizes,
		loading = 'eager'
	}: {
		src: string;
		alt: string;
		class: string;
		sizes: string;
		loading?: 'eager' | 'lazy';
	} = $props();

	const variant = $derived(src === ADHD_ARTICLE_IMAGE
		? adhdImage
		: undefined);
</script>

{#snippet image()}
	<img
		{src}
		{alt}
		class={imageClass}
		{loading}
		decoding="async"
		width={variant?.width}
		height={variant?.height}
	/>
{/snippet}

{#if variant}
	<picture>
		<source type="image/webp" srcset={variant.srcset} sizes={loading === 'lazy' ? 'auto, ' + sizes : sizes} />
		{@render image()}
	</picture>
{:else}
	{@render image()}
{/if}

<style>
	picture { display: block; }
</style>
