<script lang="ts">
	// "Så ser MittPsyke ut": dagboken och chatten som fiktiva exempel (startsidan 2.0).
	// Statisk markup: inga nätverksanrop, ingen AI och ingen analys.
	//
	// Under 900 px visas ett exempel i taget med växeln "Dagbok | Chatt", där
	// Dagbok är förvalt (beslut 2026-12-27). Panelen som inte visas får
	// display: none under 900 px, så att skärmläsare bara läser det valda
	// exemplet. Attributet `hidden` går inte att använda: Tailwinds grundstil
	// döljer [hidden] med !important i ett lager, och det kan inte skrivas över
	// från 900 px där båda exemplen ska synas. Från 900 px står båda
	// exemplen bredvid varandra och växeln döljs. Informationen om AI och OpenAI
	// står också i heron, så den syns på mobil oavsett vald flik.
	import { dataflowCopy } from '$lib/dataflow-copy';
	import {
		HOME_CHAT_DEMO,
		HOME_CHAT_SPEAKER_LABEL,
		HOME_DIARY_DEMO,
		HOME_DIARY_STARTERS
	} from '$lib/home-demo';

	let {
		signedIn = false,
		writeHref,
		chatHref,
		privacyHref
	}: {
		signedIn?: boolean;
		writeHref: string;
		chatHref: string;
		privacyHref: string;
	} = $props();

	type Example = 'diary' | 'chat';
	let selected = $state<Example>('diary');
</script>

<section id="upptack-mittpsyke" class="demo" aria-labelledby="demo-title">
	<div class="demo-inner">
		<header class="demo-head">
			<p class="demo-kicker">Så ser MittPsyke ut</p>
			<h2 id="demo-title">Ett eget utrymme för dina tankar</h2>
			<p class="demo-lead">Skriv några ord, eller samtala med AI när du vill sortera tankarna.</p>
		</header>

		<div class="demo-toggle" role="group" aria-labelledby="demo-toggle-label">
			<span id="demo-toggle-label" class="demo-toggle-label">Visa exempel:</span>
			<div class="demo-toggle-buttons">
				<button
					type="button"
					aria-pressed={selected === 'diary'}
					aria-controls="demo-panel-diary"
					onclick={() => (selected = 'diary')}
				>
					Dagbok
				</button>
				<button
					type="button"
					aria-pressed={selected === 'chat'}
					aria-controls="demo-panel-chat"
					onclick={() => (selected = 'chat')}
				>
					Chatt
				</button>
			</div>
		</div>

		<div class="demo-panels">
			<article
				id="demo-panel-diary"
				class="demo-panel"
				aria-labelledby="demo-diary-title"
				class:is-inactive={selected !== 'diary'}
			>
				<header class="demo-panel-head">
					<h3 id="demo-diary-title">Min dagbok</h3>
					<p class="demo-badge">Fiktivt exempel</p>
				</header>
				<div class="demo-writing">
					<div class="demo-writing-head">
						<p class="demo-writing-title">{HOME_DIARY_DEMO.heading}</p>
						{#if !signedIn}
							<p class="demo-status">{HOME_DIARY_DEMO.status}</p>
						{/if}
					</div>
					<p class="demo-writing-text">{HOME_DIARY_DEMO.text}</p>
				</div>
				<p class="demo-starters-label">Vill du ha hjälp att börja?</p>
				<ul class="demo-starters" role="list">
					{#each HOME_DIARY_STARTERS as starter (starter)}
						<li>{starter}</li>
					{/each}
				</ul>
				<p class="demo-note">
					{#if signedIn}
						{dataflowCopy.savedDiary.storage}
					{:else}
						{dataflowCopy.anonymousDiary.short}
					{/if}
				</p>
				<p class="demo-foot">
					{#if signedIn}
						Du väljer själv vilka inlägg du sparar.
					{:else}
						Med konto kan du välja att spara ett inlägg och läsa det igen.
					{/if}
					<a class="demo-link" href={writeHref}>Börja skriva <span aria-hidden="true">→</span></a>
				</p>
			</article>

			<article
				id="demo-panel-chat"
				class="demo-panel"
				aria-labelledby="demo-chat-title"
				class:is-inactive={selected !== 'chat'}
			>
				<header class="demo-panel-head">
					<h3 id="demo-chat-title">Samtalsstöd med AI</h3>
					<p class="demo-badge">Fiktivt samtal</p>
				</header>
				<p class="demo-chat-notice">Du chattar med en AI, inte en människa.</p>
				<ol class="demo-chat" role="list" aria-label="Fiktivt samtal">
					{#each HOME_CHAT_DEMO as line, index (index)}
						<li class="demo-bubble demo-bubble-{line.speaker}">
							<span class="demo-speaker">{HOME_CHAT_SPEAKER_LABEL[line.speaker]}</span>
							{line.text}
						</li>
					{/each}
				</ol>
				<p class="demo-foot">
					Svaren skapas av AI och kan bli fel. Det är ett stöd för reflektion och ersätter inte
					vård. {dataflowCopy.guestChat.aiTransfer}
					{#if signedIn}
						{dataflowCopy.accountChat.storage}
					{:else}
						Innan du chattar ber vi om ditt samtycke. MittPsyke sparar ingen gästchatthistorik.
					{/if}
					<a class="demo-link" href={privacyHref}>Läs om databehandling</a> ·
					<a class="demo-link" href={chatHref}>Chatta med AI <span aria-hidden="true">→</span></a>
				</p>
			</article>
		</div>
	</div>
</section>

<style>
	.demo {
		padding: clamp(2.5rem, 7vw, 4.5rem) 1.25rem;
		background: var(--home-section-bg);
		color: var(--home-text-soft);
	}

	.demo-inner {
		width: min(var(--home-content-max, 1280px), 100%);
		margin: 0 auto;
	}

	.demo-head {
		max-width: 40rem;
		margin: 0 auto;
		text-align: center;
	}

	h2 {
		margin: 0;
		font-family: var(--font-heading);
		font-weight: 750;
		font-size: clamp(1.6rem, 3.2vw, 2.4rem);
		line-height: 1.12;
		letter-spacing: -0.02em;
		color: var(--home-text-strong);
	}

	.demo-kicker {
		margin: 0 0 0.4rem;
		font-family: var(--font-heading);
		font-size: 0.85rem;
		font-weight: 700;
		letter-spacing: 0.02em;
		color: var(--home-text-muted-strong);
	}

	.demo-lead {
		margin: 0.7rem 0 0;
		line-height: 1.6;
		color: var(--home-text-muted-strong);
	}

	/* Växeln: två lika stora knappar, den valda med tydligare yta och kant. */
	.demo-toggle {
		margin: 1.6rem auto 0;
		max-width: 30rem;
	}

	.demo-toggle-label {
		display: block;
		margin-bottom: 0.45rem;
		font-size: 0.86rem;
		color: var(--home-text-muted-strong);
	}

	.demo-toggle-buttons {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}

	.demo-toggle button {
		min-height: 48px;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 0.8rem;
		background: var(--home-card-bg);
		color: var(--home-text-strong);
		font-family: var(--font-heading);
		font-size: 0.95rem;
		font-weight: 600;
		cursor: pointer;
	}

	.demo-toggle button[aria-pressed='true'] {
		border-color: var(--home-primary-text);
		background: var(--home-card-bg-selected);
		font-weight: 800;
	}

	.demo-toggle button:focus-visible {
		outline: 2px solid var(--home-focus);
		outline-offset: 2px;
	}

	.demo-panels {
		display: grid;
		gap: 1rem;
		margin-top: 1rem;
	}

	.demo-panel {
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
		padding: 1.25rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 1.1rem;
		background: var(--home-card-bg);
	}

	@media (max-width: 899px) {
		.demo-panel.is-inactive {
			display: none;
		}
	}

	.demo-panel-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.demo-panel h3 {
		margin: 0;
		font-family: var(--font-heading);
		font-size: 1.2rem;
		color: var(--home-text-strong);
	}

	.demo-badge {
		flex-shrink: 0;
		margin: 0;
		padding: 0.2rem 0.6rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 999px;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--home-text-cool);
	}

	.demo-writing {
		padding: 1rem 1.1rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 0.9rem;
		background: var(--home-dark-bg);
	}

	.demo-writing-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding-bottom: 0.7rem;
		border-bottom: 1px solid var(--home-card-border-strong);
	}

	.demo-writing-title,
	.demo-status {
		margin: 0;
	}

	.demo-writing-title {
		font-weight: 700;
		color: var(--home-text-strong);
	}

	.demo-status {
		font-size: 0.78rem;
		color: var(--home-text-muted-strong);
	}

	.demo-writing-text {
		margin: 0.8rem 0 0;
		font-style: italic;
		line-height: 1.6;
		color: var(--home-text-inverted);
	}

	.demo-starters-label {
		margin: 0;
		font-size: 0.86rem;
		color: var(--home-text-muted-strong);
	}

	.demo-starters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: -0.4rem 0 0;
		padding: 0;
		list-style: none;
	}

	.demo-starters li {
		padding: 0.3rem 0.7rem;
		border: 1px solid var(--home-card-border-strong);
		border-radius: 999px;
		font-size: 0.82rem;
		color: var(--home-text-soft);
	}

	.demo-note,
	.demo-foot,
	.demo-chat-notice {
		margin: 0;
		font-size: 0.86rem;
		line-height: 1.55;
		color: var(--home-text-muted-strong);
	}

	.demo-foot {
		margin-top: auto;
		padding-top: 0.9rem;
		border-top: 1px solid var(--home-card-border-strong);
	}

	.demo-link {
		color: var(--home-link);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.demo-chat {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.demo-bubble {
		max-width: 88%;
		padding: 0.7rem 0.9rem;
		border-radius: 0.9rem;
		line-height: 1.5;
		color: var(--home-text-inverted);
	}

	.demo-bubble-person {
		align-self: flex-end;
		background: var(--home-bubble-person);
	}

	.demo-bubble-ai {
		align-self: flex-start;
		border: 1px solid var(--home-card-border-strong);
		background: var(--home-dark-bg);
	}

	.demo-speaker {
		display: block;
		font-size: 0.78rem;
		font-weight: 700;
		color: var(--home-text-soft);
	}

	@media (min-width: 900px) {
		.demo-toggle {
			display: none;
		}

		.demo-panels {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			margin-top: 2rem;
		}

	}
</style>
