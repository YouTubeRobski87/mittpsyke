<script lang="ts">
	// Sidor med egna söktexter kan ha en kortare delningstext.
	let { title, description, twitterDescription }: {
		title: string;
		description: string;
		twitterDescription?: string;
	} = $props();
</script>

<svelte:head>
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={twitterDescription ?? description} />
</svelte:head>
