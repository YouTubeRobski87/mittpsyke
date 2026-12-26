<script lang="ts">
	// Rubrik för inloggade sidor (dagbok, reflektioner, inställningar m.fl.).
	// Portalraden som tidigare låg här är borttagen (beslut 2026-12-26): den
	// inloggade headern och menyn är det enda navigationssystemet.
	let {
		title,
		description = ''
	}: {
		title: string;
		description?: string;
	} = $props();
</script>

<div class="auth-shell auth-page-header">
	<header class="auth-hero">
		<div>
			<h1>{title}</h1>
			{#if description}
				<p>{description}</p>
			{/if}
		</div>
	</header>
</div>
