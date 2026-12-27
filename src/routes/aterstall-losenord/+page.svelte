<script lang="ts">
	import SEO from '$lib/components/SEO.svelte';
	import { onMount } from 'svelte';
	import { supabase } from '$lib/supabase';
	import { enhance } from '$app/forms';
	import { afterNavigate, replaceState } from '$app/navigation';
	import {
		NEW_PASSWORD_MESSAGES,
		checkNewPassword,
		classifyRecoveryLink,
		hasRecoveryCode,
		initErrorCode,
		isRecoverySession,
		readLinkErrorCode,
		readRecoveryTokenHash
	} from '$lib/password-recovery';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	type Phase = 'loading' | 'form' | 'success' | 'expired' | 'unusable';
	// token_hash-länkar verifieras på servern när formuläret skickas (se +page.server.ts).
	// Äldre ?code=-länkar (PKCE) hanteras som förut i webbläsaren.
	let tokenHash = $state<string | null>(null);
	let fragmentFlow = $state(false);
	let clientPhase = $state<Phase>('loading');
	let clientSignedOut = $state(true);
	// Sant när sidan öppnades med en token_hash-länk eller ett formulärsvar finns.
	const tokenFlow = $derived(!!form || fragmentFlow);
	const signedOutEverywhere = $derived(form && 'signedOutEverywhere' in form ? form.signedOutEverywhere !== false : clientSignedOut);
	const phase = $derived<Phase>(form?.phase ?? (tokenHash ? 'form' : clientPhase));
	let password = $state('');
	let password2 = $state('');
	let saving = $state(false);
	let mounted = $state(false);
	let errorMsg = $state('');

	// Läs fragmentet endast i webbläsaren. Ett GET öppnar aldrig en session.
	afterNavigate(() => {
		const url = new URL(window.location.href);
		const fragment = new URLSearchParams(url.hash.slice(1));
		if (!fragment.has('token_hash') && !data.legacyQuery) return;
		fragmentFlow = true;
		tokenHash = data.legacyQuery ? null : readRecoveryTokenHash(url.href);
		// Vid första navigeringen kan routern fortfarande initieras.
		setTimeout(() => {
			if (window.location.href === url.href) replaceState(url.pathname, {});
		}, 0);
		if (!tokenHash) clientPhase = 'unusable';
	});

	onMount(() => {
		mounted = true;
		if (fragmentFlow || data.legacyQuery || new URLSearchParams(location.hash.slice(1)).has('token_hash')) return;
		let active = true;
		void (async () => {
			// Felkoden läses innan något annat; klienten rör inte felparametrarna.
			const linkErrorCode = readLinkErrorCode(window.location.href);
			// Klienten växlar ?code= själv vid start (PKCE). Sidan väntar in det i
			// stället för att växla koden en gång till, vilket var MP-01.
			const { error: initError } = await supabase.auth.initialize();
			const { data: { session } } = await supabase.auth.getSession();
			if (!active) return;
			clientPhase = classifyRecoveryLink({
				linkErrorCode,
				initErrorCode: initErrorCode(initError),
				codeStillInUrl: hasRecoveryCode(window.location.href),
				hasRecoverySession: isRecoverySession(session?.access_token)
			});
		})();
		return () => { active = false; };
	});

	async function updatePassword() {
		errorMsg = '';
		const problem = checkNewPassword(password, password2);
		if (problem) { errorMsg = NEW_PASSWORD_MESSAGES[problem]; return; }
		saving = true;
		const { error } = await supabase.auth.updateUser({ password });
		saving = false;
		if (error) { errorMsg = 'Kunde inte uppdatera lösenordet. Länken kan ha gått ut — begär ett nytt mail.'; return; }
		// Alla sessioner för kontot avslutas, även den här och andra enheter.
		// Användaren loggar in igen med det nya lösenordet.
		try {
			const { error: signOutError } = await supabase.auth.signOut({ scope: 'global' });
			clientSignedOut = !signOutError;
			if (signOutError) await supabase.auth.signOut({ scope: 'local' });
		} catch {
			clientSignedOut = false;
		}
		clientPhase = 'success';
	}

	const shownError = $derived(form?.message ?? errorMsg);
</script>

<SEO canonical="https://mittpsyke.se/aterstall-losenord" />

<svelte:head>
	<title>Återställ lösenord - MittPsyke</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<section class="container max-w-sm py-16">
	{#if !mounted}
		<noscript>Aktivera JavaScript för att använda återställningslänken.</noscript>
	{:else if phase === 'loading'}
		<p class="text-center opacity-60 text-sm">Verifierar länk…</p>

	{:else if phase === 'expired'}
		<h1 class="text-2xl font-bold text-center mb-4">Länken har gått ut</h1>
		<p class="text-center text-sm opacity-70 mb-6">Återställningslänkar gäller bara en kort stund och kan bara användas en gång. Begär ett nytt mail och öppna länken direkt.</p>
		<a
			href="/login"
			class="block w-full text-center px-5 py-3 rounded-[var(--radius-input)] bg-[var(--primary)] text-white font-medium"
		>Begär ett nytt mail</a>

	{:else if phase === 'unusable'}
		<h1 class="text-2xl font-bold text-center mb-4">Länken kan inte användas</h1>
		{#if errorMsg}<p role="alert">{errorMsg}</p>{/if}
		{#if tokenFlow}
			<!-- token_hash fungerar i alla webbläsare; då är länken ogiltig, ersatt eller använd. -->
			<p class="text-center text-sm opacity-70 mb-6">Länken är ogiltig, har redan använts eller har ersatts av en nyare länk. Använd den senaste länken du fått, eller begär ett nytt mail.</p>
		{:else}
			<p class="text-center text-sm opacity-70 mb-6">Länken har redan använts, eller så öppnades den i en annan webbläsare än den där du begärde den. Öppna den senaste länken i samma webbläsare, eller begär ett nytt mail.</p>
		{/if}
		<p class="text-center text-sm opacity-70 mb-6">Är du redan inloggad kan du byta lösenord under <a href="/dashboard/installningar" class="underline">Inställningar</a>.</p>
		<a
			href="/login"
			class="block w-full text-center px-5 py-3 rounded-[var(--radius-input)] bg-[var(--primary)] text-white font-medium"
		>Begär ett nytt mail</a>

	{:else if phase === 'success'}
		<h1 class="text-2xl font-bold text-center mb-4">Lösenordet är uppdaterat</h1>
		<p class="text-center text-sm opacity-70 mb-6">Du kan nu logga in med ditt nya lösenord.</p>
		{#if signedOutEverywhere}
			<p class="text-center text-sm opacity-70 mb-6">Av säkerhetsskäl har du loggats ut på alla enheter.</p>
		{/if}
		<a
			href="/login"
			class="block w-full text-center px-5 py-3 rounded-[var(--radius-input)] bg-[var(--primary)] text-white font-medium"
		>Logga in</a>

	{:else}
		<h1 class="text-2xl font-bold text-center mb-6">Välj nytt lösenord</h1>
		<form
			class="space-y-4"
			method="POST"
			action="?/reset"
			use:enhance={({ cancel, formData }) => {
				errorMsg = '';
				if (!fragmentFlow) {
					cancel();
					void updatePassword();
					return;
				}
				const problem = checkNewPassword(password, password2);
				if (problem) { errorMsg = NEW_PASSWORD_MESSAGES[problem]; cancel(); return; }
				if (tokenHash) formData.set('token_hash', tokenHash);
				saving = true;
				return async ({ update, result }) => {
					if (result.type === 'error') {
						tokenHash = null;
						clientPhase = 'unusable';
						errorMsg = 'Kontrollera anslutningen och begär en ny länk.';
						saving = false;
						return;
					}
					if (result.type !== 'failure' || result.data?.verified === true || result.data?.phase !== 'form') tokenHash = null;
					await update({ reset: false });
					saving = false;
				};
			}}
		>
			{#if shownError}
				<p class="text-red-500 text-sm" role="alert">{shownError}</p>
			{/if}
			<div>
				<label class="block text-sm mb-1" for="new-password">Nytt lösenord</label>
				<input
					id="new-password"
					name="password"
					type="password"
					required
					minlength="8"
					maxlength="72"
					bind:value={password}
					placeholder="Minst 8 tecken"
					autocomplete="new-password"
					class="w-full px-4 py-3 rounded-[var(--radius-input)] border border-black/12 dark:border-white/12
						bg-white dark:bg-white/5 outline-none focus:border-[var(--primary)] transition-colors"
				/>
			</div>
			<div>
				<label class="block text-sm mb-1" for="new-password2">Bekräfta lösenord</label>
				<input
					id="new-password2"
					name="password2"
					type="password"
					required
					bind:value={password2}
					placeholder="Upprepa lösenordet"
					autocomplete="new-password"
					class="w-full px-4 py-3 rounded-[var(--radius-input)] border border-black/12 dark:border-white/12
						bg-white dark:bg-white/5 outline-none focus:border-[var(--primary)] transition-colors"
				/>
			</div>
			<button
				type="submit"
				disabled={saving}
				class="w-full px-5 py-3 rounded-[var(--radius-input)] bg-[var(--primary)] text-white font-medium
					disabled:opacity-60 transition-opacity"
			>{saving ? 'Sparar...' : 'Spara nytt lösenord'}</button>
		</form>
	{/if}
</section>
