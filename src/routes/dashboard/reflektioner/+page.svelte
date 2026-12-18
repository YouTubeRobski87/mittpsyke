<script lang="ts">
	import PortalSubnav from '$lib/components/PortalSubnav.svelte';
	import SummaryReflections from '$lib/components/progress/SummaryReflections.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>Mina reflektioner | MittPsyke</title>
</svelte:head>

<div class="auth-page">
	<PortalSubnav active="reflektioner" title="Mina reflektioner"
		description="Här hittar du dina egna tankar från Återblick, med de senaste först." />
	<div class="auth-shell">
		<div class="auth-panel">
			{#if data.canRead}
				{#key data.accountId}
					<SummaryReflections accountId={data.accountId} library />
				{/key}
			{:else}
				<p>Du behöver samtycka till behandling av hälsodata för att visa dina reflektioner här.</p>
				<a class="auth-button" href="/dashboard/installningar">Gå till inställningar</a>
			{/if}
		</div>
	</div>
</div>
