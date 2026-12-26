<script lang="ts">
	import { browser, dev } from '$app/environment';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Bot, Square, Volume2 } from 'lucide-svelte';
	import { resolveChatSupportLevel } from '$lib/ai/safety';
	import { SWEDISH_LOCALE, selectVoiceForLang, waitForVoiceForLang } from '$lib/ai/speech';
	import ConsentGate from '$lib/components/ConsentGate.svelte';
	import { requestChatAiConsent } from '$lib/chat/consent-client';
	import { CONVERSATION_UNAVAILABLE_CODE } from '$lib/chat/chat-error-codes';
	import RecentConversations from '$lib/components/RecentConversations.svelte';
	import VoiceInput from '$lib/components/VoiceInput.svelte';
	import { PUBLIC_CONTACT_MAILTO } from '$lib/contact';
	import { dataflowCopy } from '$lib/dataflow-copy';
	import { observeKeyboardViewport } from '$lib/keyboardViewport';
	import {
		SENSITIVE_CONSENT_HEADER,
		SENSITIVE_CONSENT_VERSION,
		createHealthConsentRecord,
		grantSensitiveConsent,
		type HealthConsentRecord
	} from '$lib/consent';
	import {
		trackChatMessageSent,
		trackChatStarted,
		trackEvent
	} from '$lib/analytics';
	import {
		CHAT_CONTEXT_LIMIT,
		getChatHistoryStorageKey,
		getChatTopic,
		getChatContextMessages,
	getReusableChatMessages,
	sanitizeChatMessages
	} from '$lib/state/chat-memory';
	import { supabase } from '$lib/supabase';
	import {
		CHAT_HISTORY_CONFLICT, CHAT_PROTOCOL_HEADER, CHAT_PROTOCOL_VERSION, CHAT_RELOAD_MESSAGE,
		CHAT_RELOAD_REQUIRED, INITIAL_CHAT_HISTORY_GENERATION, INITIAL_CHAT_HISTORY_WRITE_REVISION,
		isChatHistoryVersion
	} from '$lib/chat/chat-protocol';
	import { flushSync, onMount, tick, untrack } from 'svelte';
	import type { ChatMessage } from '$lib/types';
	import type { Session } from '@supabase/supabase-js';

	let {
		category,
		initialMessages = [],
		initialConversationId = null,
		initialOwnerUserId = null,
		initialConsentMissing = false
	}: {
		category: string;
		initialMessages?: ChatMessage[];
		initialConversationId?: string | null;
		/** Användaren vars session läste initialMessages. Annan användare: ignoreras. */
		initialOwnerUserId?: string | null;
		/** Servern vet redan att samtycke saknas (gäst utan samtyckescookie). */
		initialConsentMissing?: boolean;
	} = $props();

	let messages = $state<ChatMessage[]>([]);
	let input = $state('');
	let sending = $state(false);
	let chatError = $state('');
	// Sant när AI-tjänsten eller servern inte kunde svara. Då visas vägar till
	// mänskligt stöd bredvid felet.
	let chatServiceDown = $state(false);
	let savePromptHidden = $state<Record<number, boolean>>({});
	let hasTrackedOpen = $state(false);
	let hasTrackedFirstMessage = $state(false);
	let showAccountNudge = $state(false);
	let nudgeDismissed = $state(false);
	let isAnonymous = $state(true);
	let firstMessageSource = $state<'manual' | 'chip' | 'voice'>('manual');
	let hasSensitiveDataConsent = $state(false);
	// Blir sant när servern har svarat på samtyckesfrågan (eller efter en
	// reservtid). Förhindrar att samtyckesrutan blinkar upp för den som redan
	// har samtyckt. Låser aldrig upp chatten - det gör bara hasSensitiveDataConsent.
	// Startar som sant när servern redan vet att samtycke saknas, så att rutan
	// finns i den serverrenderade HTML:en och inte flyttar sidan efter laddning.
	let consentStatusKnown = $state(untrack(() => initialConsentMissing));
	// Samma villkor som visar ConsentGate i mallen. Används bara för layouten.
	const consentGateVisible = $derived(consentStatusKnown && !hasSensitiveDataConsent);
	let conversationId = $state<string | null>(null);
	let historyNoticeVisible = $state(false);
	let historySyncNotice = $state('');
	let persistenceReady = $state(false);
	let historySync = Promise.resolve();
	let historyGeneration: string | null = null;
	let historyWriteRevision: string | null = null;
	let historyViewEpoch = 0;
	let persistenceUserId = $state<string | null>(null);
	let clearingHistory = $state(false);
	let voiceBusy = $state(false);
	let voiceInput = $state<VoiceInput>();
	let autoSendVoice = $state(true);
	let sendInFlight = false;
	// Ökas varje gång privat chattinnehåll rensas (utloggning, kontobyte,
	// avslutad session). Ett AI-svar som kommer tillbaka efter det kastas, så
	// att det aldrig kan återställa en tidigare användares samtal.
	let privacyEpoch = 0;
	let inFlightRequest: AbortController | null = null;
	// Vems samtal som visas. Autosparning sker bara när det är samma användare
	// som den inloggade, så att ett gammalt samtal aldrig sparas på fel konto.
	let messagesOwnerUserId: string | null = null;
	// Sätts när kontots sparade historik inte gick att läsa. Då vet vi inte vad
	// som finns på servern, och autosparningen får varken radera eller skriva
	// över den (en tom eller gammal lista skulle annars ersätta den sparade
	// historiken). Gäller tills historiken lästs utan fel igen.
	let serverHistoryUnknown = false;
	// Döljer samtalet medan sessionen kontrolleras efter att sidan visats igen
	// från webbläsarens bakåt-cache.
	let concealed = $state(false);
	let speechSupported = $state(true);
	let autoReadReplies = $state(false);
	let sendWithEnter = $state(true);
	let desktopKeyboard = $state(false);
	let speakingMessageIndex = $state<number | null>(null);
	let swedishVoice: SpeechSynthesisVoice | null = null;
	let activeUtterance: SpeechSynthesisUtterance | null = null;
	// Räknare som ogiltigförklarar en väntande uppläsning om användaren avbryter
	// eller startar en annan medan vi väntar in en röst (röster laddas asynkront).
	let speechRequestId = 0;
	let chatLog: HTMLDivElement;
	let showHumanSupport = $state(false);
	let showSettings = $state(false);

	const MAX_MESSAGE_LENGTH = 2000;
	const LONG_MESSAGE_ERROR =
		'Din text blev lite för lång att skicka på en gång. Dela gärna upp den i två delar.';
	const GENERIC_CHAT_ERROR = 'Något gick fel. Försök igen om en stund.';
	const CONSENT_REQUIRED_ERROR =
		'Ditt samtycke behöver bekräftas igen innan chatten kan svara.';
	const CONVERSATION_UNAVAILABLE_ERROR =
		'Samtalet kunde inte öppnas. Skicka ditt meddelande igen så startar ett nytt samtal.';
	const HISTORY_NOTICE = 'Tidigare samtal är laddat.';
	const HISTORY_SYNC_UNCONFIRMED =
		'Vi kunde inte bekräfta att de senaste ändringarna sparades på ditt konto. Ha gärna kvar sidan öppen om du vill läsa dem.';
	const HISTORY_SYNC_CLEARED =
		'Historiken har rensats i en annan session. De senaste ändringarna synkades inte till chatthistoriken.';
	const HISTORY_SYNC_CONFLICT =
		'Chatthistoriken på ditt konto har ändrats. Det här samtalet finns kvar här, men de senaste ändringarna har inte synkats.';
	const legacyGuestHistoryTopics = ['angest', 'nedstamdhet', 'stress-oro', 'allmant'] as const;
	const autoReadStorageKey = 'mittpsyke:chat-auto-read-replies';
	const sendWithEnterStorageKey = 'mittpsyke:chat-send-with-enter';
	const autoSendVoiceStorageKey = 'mittpsyke:chat-auto-send-voice';
	const starterSuggestions = [
		'Jag vill bara skriva av mig',
		'Hjälp mig sortera det här',
		'Hjälp mig hitta ett litet nästa steg'
	];

	let chatTopic = $derived(getChatTopic(category));
	let inputLength = $derived(input.length);
	let showStarterSuggestions = $derived(
		hasSensitiveDataConsent && messages.length === 0 && input.trim().length === 0
	);
	let showFollowUpSuggestions = $derived(
		hasSensitiveDataConsent &&
		!sending &&
		input.trim().length === 0 &&
		messages[messages.length - 1]?.role === 'assistant'
	);

	function latestUserMessageContent() {
		for (let i = messages.length - 1; i >= 0; i -= 1) {
			const msg = messages[i];
			if (msg.role === 'user') return msg.content.toLowerCase();
		}
		return '';
	}

	function supportLevel() {
		return resolveChatSupportLevel(latestUserMessageContent());
	}

	let currentSupportLevel = $derived(supportLevel());
	let followUpSuggestions = $derived(
		currentSupportLevel === 'acute' ||
		currentSupportLevel === 'acute-third-party' ||
		currentSupportLevel === 'elevated'
			? ['Jag vill stanna kvar i det här en stund', 'Hjälp mig hitta ett tryggt nästa steg']
			: category === 'a'
				? ['Kan vi ta en sak i taget?', 'Hjälp mig lugna tankarna lite']
				: category === 'b'
					? ['Hjälp mig sätta ord på det här', 'Kan vi börja med något väldigt litet?']
					: category === 'e'
						? ['Kan vi ta det långsamt?', 'Hjälp mig hitta något som känns tryggt nu']
						: ['Jag vill stanna kvar i det här en stund', 'Vad kan vara ett litet nästa steg?']
	);
	const tempEntryStorageKey = 'mittpsyke_temp_entry';

	function scrollToBottom() {
		if (chatLog) {
			chatLog.scrollTop = chatLog.scrollHeight;
		}
	}

	function isFollowingLatestMessage() {
		if (!chatLog) return true;
		return chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight <= 96;
	}

	function readStorageValue(key: string) {
		if (!browser) return null;
		try {
			return window.localStorage.getItem(key);
		} catch {
			return null;
		}
	}

	function writeStorageValue(key: string, value: string) {
		if (!browser) return;
		try {
			window.localStorage.setItem(key, value);
		} catch {
			// Lokal lagring är bäst möjliga fallback och får inte blockera chatten.
		}
	}

	function removeStorageValue(key: string) {
		if (!browser) return;
		try {
			window.localStorage.removeItem(key);
		} catch {
			// Chatten fortsätter utan lokal lagring.
		}
	}

	function loadSpeechVoices() {
		if (!browser || !speechSupported) return;

		// Välj svensk röst utifrån voice.lang, inte OS:ets standardspråk.
		swedishVoice = selectVoiceForLang(window.speechSynthesis.getVoices(), SWEDISH_LOCALE);
	}

	function stopSpeaking() {
		if (!browser || typeof window.speechSynthesis === 'undefined') return;

		// Ogiltigförklara en eventuell väntande uppläsning så den inte startar när
		// rösten laddats klart.
		speechRequestId += 1;
		if (activeUtterance) {
			activeUtterance.onend = null;
			activeUtterance.onerror = null;
		}
		activeUtterance = null;
		speakingMessageIndex = null;
		window.speechSynthesis.cancel();
	}

	async function speakReply(content: string, messageIndex: number) {
		const normalized = content.trim();
		if (!browser || !speechSupported || !normalized) return;

		stopSpeaking();

		// Markera den här uppläsningen som den aktuella. stopSpeaking() ökade nyss
		// räknaren, så ett nytt id skiljer den från alla tidigare väntande anrop.
		const requestId = ++speechRequestId;
		// Visa aktivt tillstånd direkt så knappen kan avbryta redan under väntan.
		speakingMessageIndex = messageIndex;

		// Vänta in en svensk röst innan uppläsningen startar – annars kan en redan
		// startad utterance fastna på OS-standardrösten även om listan fylls på sen.
		const voice = await waitForVoiceForLang(SWEDISH_LOCALE, { synth: window.speechSynthesis });

		// Användaren kan ha avbrutit eller startat en annan uppläsning under väntan.
		if (requestId !== speechRequestId) return;
		swedishVoice = voice;

		const utterance = new SpeechSynthesisUtterance(normalized);
		// Sätt alltid svenskt språk för svensk text. Tilldela bara en röst när en
		// svensk faktiskt finns – annars skulle null tvinga fram OS-standardrösten.
		utterance.lang = SWEDISH_LOCALE;
		if (voice) {
			utterance.voice = voice;
		}
		utterance.rate = 0.92;
		utterance.pitch = 1;
		utterance.volume = 1;
		utterance.onend = () => {
			if (activeUtterance !== utterance) return;
			activeUtterance = null;
			speakingMessageIndex = null;
		};
		utterance.onerror = () => {
			if (activeUtterance !== utterance) return;
			activeUtterance = null;
			speakingMessageIndex = null;
		};

		activeUtterance = utterance;
		speakingMessageIndex = messageIndex;
		window.speechSynthesis.speak(utterance);
	}

	function toggleReplySpeech(content: string, messageIndex: number) {
		if (speakingMessageIndex === messageIndex) {
			stopSpeaking();
			return;
		}

		void speakReply(content, messageIndex);
	}

	function setAutoReadReplies(enabled: boolean) {
		if (!browser || !speechSupported) return;

		autoReadReplies = enabled;
		writeStorageValue(autoReadStorageKey, String(enabled));

		if (!enabled) stopSpeaking();
	}

	function setSendWithEnter(enabled: boolean) {
		sendWithEnter = enabled;
		writeStorageValue(sendWithEnterStorageKey, String(enabled));
	}

	function setAutoSendVoice(enabled: boolean) {
		voiceInput?.cancel();
		autoSendVoice = enabled;
		writeStorageValue(autoSendVoiceStorageKey, String(enabled));
	}

	function readLocalHistory(userId: string, generation: string | null = null) {
		if (!browser) return [];

		const primaryKey = getChatHistoryStorageKey(chatTopic, userId);
		const fallbackKey = userId ? getChatHistoryStorageKey(chatTopic) : null;

		for (const key of [primaryKey, fallbackKey]) {
			if (!key) continue;

			try {
				const raw = readStorageValue(key);
				if (!raw) continue;

				const parsed = JSON.parse(raw);
				const storedGeneration = Array.isArray(parsed) ? INITIAL_CHAT_HISTORY_GENERATION : parsed?.generation;
				const lastClear = readStorageValue(historyClearKey(userId));
				const expectedGeneration = generation ?? lastClear;
				if (expectedGeneration && storedGeneration !== expectedGeneration) continue;
				const nextMessages = getReusableChatMessages(Array.isArray(parsed) ? parsed : parsed?.messages);
				if (nextMessages.length > 0) return nextMessages;
			} catch (error) {
				console.error('Could not parse local chat history:', error);
			}
		}

		return [];
	}

	function writeLocalHistory(nextMessages: ChatMessage[], userId: string | null = null) {
		if (!browser) return;

		const storageKey = getChatHistoryStorageKey(chatTopic, userId);
		if (nextMessages.length === 0) {
			removeStorageValue(storageKey);
			return;
		}

		writeStorageValue(storageKey, JSON.stringify({ generation: historyGeneration, messages: nextMessages }));
	}

	function clearLegacyGuestHistory() {
		if (!browser) return;

		for (const topic of legacyGuestHistoryTopics) {
			removeStorageValue(getChatHistoryStorageKey(topic));
		}
	}

	function logChatCleanupError(context: string, error: unknown) {
		if (dev) {
			console.error(`[chat] cleanup failed (${context}):`, error);
		}
	}

	function historyClearKey(userId: string) {
		return `mittpsyke:chat-cleared:${chatTopic}:${userId}`;
	}

	async function historyRequest(method: 'GET' | 'DELETE', userId: string) {
		const { data: { session }, error } = await supabase.auth.getSession();
		if (error || !session?.access_token || session.user.id !== userId) throw new Error('Session changed');
		const response = await fetch(`/api/chat/history?topic=${chatTopic}`, {
			method,
			headers: { Authorization: `Bearer ${session.access_token}` },
			cache: 'no-store',
			signal: AbortSignal.timeout(10_000)
		});
		if (!response.ok) throw new Error('History unavailable');
		const data = await response.json();
		if (!isChatHistoryVersion(data?.generation) || !isChatHistoryVersion(data?.writeRevision)) {
			throw new Error('Invalid history response');
		}
		return { generation: data.generation, writeRevision: data.writeRevision, messages: getReusableChatMessages(data.messages) };
	}

	async function loadPersistedHistory(userId: string | null) {
		if (!userId) return { messages: [], loadedFromMemory: false, failed: false, generation: null, writeRevision: null };
		try {
			const clearKey = historyClearKey(userId);
			const lastClear = readStorageValue(clearKey);
			const stored = await historyRequest('GET', userId);
			if (lastClear && readStorageValue(clearKey) === lastClear && stored.generation !== lastClear) {
				writeStorageValue(clearKey, stored.generation);
			}
			const messages = stored.messages.length > 0 ? stored.messages : readLocalHistory(userId, stored.generation);
			return { messages, loadedFromMemory: messages.length > 0, failed: false,
				generation: stored.generation, writeRevision: stored.writeRevision };
		} catch {
			const messages = readLocalHistory(userId);
			return { messages, loadedFromMemory: messages.length > 0, failed: true, generation: null, writeRevision: null };
		}
	}

	function persistHistory(nextMessages: ChatMessage[], userId: string, accessToken: string) {
		if (!browser) return;
		if (persistenceUserId !== userId) return;

		const normalized = getReusableChatMessages(nextMessages);
		if (normalized.length === 0) return;
		if (!persistenceReady || messagesOwnerUserId !== userId) {
			historySyncNotice ||= HISTORY_SYNC_UNCONFIRMED;
			return;
		}
		const generation = historyGeneration;
		const lastClear = readStorageValue(historyClearKey(userId));
		if (lastClear && lastClear !== generation) {
			historySyncNotice ||= HISTORY_SYNC_UNCONFIRMED;
			return;
		}
		writeLocalHistory(normalized, userId);

		// A failed read must never overwrite the existing server history.
		if (serverHistoryUnknown || !generation || !historyWriteRevision) {
			historySyncNotice ||= HISTORY_SYNC_UNCONFIRMED;
			return;
		}
		const epoch = privacyEpoch;
		const viewEpoch = historyViewEpoch;
		const topic = chatTopic;
		const isCurrentSync = () =>
			persistenceReady && epoch === privacyEpoch && persistenceUserId === userId &&
			viewEpoch === historyViewEpoch && topic === chatTopic && generation === historyGeneration;
		historySync = historySync.then(async () => {
			const writeRevision = historyWriteRevision;
			if (!isCurrentSync() || serverHistoryUnknown || !writeRevision) return;
			try {
				const response = await fetch('/api/chat/history', {
					method: 'PUT',
					headers: {
						'Content-Type': 'application/json',
						[CHAT_PROTOCOL_HEADER]: CHAT_PROTOCOL_VERSION,
						Authorization: `Bearer ${accessToken}`
					},
					body: JSON.stringify({ topic, generation, writeRevision, messages: normalized }),
					signal: AbortSignal.timeout(10_000)
				});
				if (!isCurrentSync()) return;
				if (response.status === 200 || response.status === 409) {
					const result = await response.json().catch(() => null);
					if (!isCurrentSync()) return;
					if (response.status === 200 && isChatHistoryVersion(result?.writeRevision) &&
						result.writeRevision !== writeRevision) {
						historyWriteRevision = result.writeRevision;
						historySyncNotice = '';
						return;
					}
					if (response.status === 409 && result?.code === CHAT_HISTORY_CONFLICT) {
						historyWriteRevision = null;
						historySyncNotice = HISTORY_SYNC_CONFLICT;
						return;
					}
					if (response.status === 409 && result?.code === 'CHAT_HISTORY_STALE') {
						historyGeneration = null;
						historyWriteRevision = null;
						serverHistoryUnknown = true;
						historySyncNotice = HISTORY_SYNC_CLEARED;
						return;
					}
					if (response.status === 409 && result?.code === CHAT_RELOAD_REQUIRED) {
						historySyncNotice = `${HISTORY_SYNC_UNCONFIRMED} ${CHAT_RELOAD_MESSAGE}`;
						return;
					}
				}
				historySyncNotice = HISTORY_SYNC_UNCONFIRMED;
			} catch {
				if (isCurrentSync()) historySyncNotice = HISTORY_SYNC_UNCONFIRMED;
			}
		});
	}

	async function clearHistory() {
		clearPrivateChatState();
		clearingHistory = true;
		const epoch = privacyEpoch;
		const viewEpoch = historyViewEpoch;
		const isCurrentClear = () => epoch === privacyEpoch && viewEpoch === historyViewEpoch;

		writeLocalHistory([], null);
		const userId = persistenceUserId;
		if (userId) {
			const clearKey = historyClearKey(userId);
			writeLocalHistory([], userId);
			historyGeneration = null;
			serverHistoryUnknown = true;
			try {
				const cleared = await historyRequest('DELETE', userId);
				if (isCurrentClear() && persistenceUserId === userId) {
					writeStorageValue(clearKey, cleared.generation);
					messagesOwnerUserId = userId;
					historyGeneration = cleared.generation;
					historyWriteRevision = cleared.writeRevision;
					serverHistoryUnknown = false;
					persistenceReady = true;
				}
			} catch {
				if (isCurrentClear()) chatError = 'Historiken kunde inte rensas från kontot. Försök igen.';
			}
		}

		if (!isCurrentClear()) return;
		await goto(page.url.pathname, {
			replaceState: true,
			noScroll: true,
			keepFocus: true
		});

		await tick();
		scrollToBottom();
		clearingHistory = false;
	}

	$effect(() => {
		if (!browser) return;

		let cancelled = false;

		async function bootstrapHistory() {
			stopSpeaking();
			historyViewEpoch += 1;
			historySync = Promise.resolve();
			persistenceReady = false;
			clearingHistory = false;
			chatError = '';
			historySyncNotice = '';
			savePromptHidden = {};
			historyNoticeVisible = false;

			const epoch = privacyEpoch;
			const seededMessages = sanitizeChatMessages(initialMessages);
			const seededOwner = initialOwnerUserId;
			const seededConversationId = initialConversationId;
			const {
				data: { session }
			} = await supabase.auth.getSession();

			if (cancelled || epoch !== privacyEpoch) return;

			const sessionUserId = session?.user.id ?? null;
			persistenceUserId = sessionUserId;
			isAnonymous = !session;
			if (!session) clearLegacyGuestHistory();

			// Ett samtal från adressen visas bara för den användare vars session
			// läste det.
			const seedBelongsToSession = Boolean(sessionUserId && seededOwner === sessionUserId);

			if (seedBelongsToSession && (seededMessages.length > 0 || seededConversationId)) {
				messages = seededMessages;
				messagesOwnerUserId = sessionUserId;
				// Ett uttryckligen öppnat samtal använder ämnets aktuella raderingsgeneration.
				const persisted = await loadPersistedHistory(sessionUserId);
				if (cancelled || epoch !== privacyEpoch || persistenceUserId !== sessionUserId) return;
				historyGeneration = persisted.generation;
				historyWriteRevision = persisted.writeRevision;
				serverHistoryUnknown = persisted.failed;
				conversationId = seededConversationId;
				historyNoticeVisible = seededMessages.length > 0;
			} else {
				const persisted = await loadPersistedHistory(sessionUserId);
				if (cancelled || epoch !== privacyEpoch || persistenceUserId !== sessionUserId) return;
				// Sessionen kan ha bytts medan historiken lästes
				const {
					data: { session: latest }
				} = await supabase.auth.getSession();
				if (cancelled || epoch !== privacyEpoch || (latest?.user.id ?? null) !== sessionUserId) return;

				messages = persisted.messages;
				messagesOwnerUserId = sessionUserId;
				historyGeneration = persisted.generation;
				historyWriteRevision = persisted.writeRevision;
				serverHistoryUnknown = persisted.failed;
				conversationId = null;
				historyNoticeVisible = persisted.loadedFromMemory;

				// Carry first draft text from /skriv into chat input when no history exists yet.
				if (messages.length === 0) {
					const tempEntry = readStorageValue(tempEntryStorageKey)?.trim() ?? '';
					if (tempEntry.length > 0) {
						input = tempEntry;
						removeStorageValue(tempEntryStorageKey);
					}
				}
			}

			writeStorageValue('mittpsyke:last-chat-category', category);
			persistenceReady = true;
			await tick();
			scrollToBottom();
		}

		void bootstrapHistory();

		return () => {
			cancelled = true;
		};
	});

	onMount(() => {
		// Bara chatten bevakar tangentbordet. Städfunktionen körs när vyn lämnas,
		// så inga andra routes ärver ett data-keyboard-open.
		const stopKeyboardViewport = observeKeyboardViewport();
		sendWithEnter = readStorageValue(sendWithEnterStorageKey) !== 'false';
		autoSendVoice = readStorageValue(autoSendVoiceStorageKey) !== 'false';
		const desktopPointerQuery = window.matchMedia('(pointer: fine)');
		const updateDesktopKeyboard = () => {
			desktopKeyboard = desktopPointerQuery.matches;
		};
		updateDesktopKeyboard();
		desktopPointerQuery.addEventListener('change', updateDesktopKeyboard);
		speechSupported =
			typeof window.speechSynthesis !== 'undefined' &&
			typeof window.SpeechSynthesisUtterance !== 'undefined';

		if (speechSupported) {
			autoReadReplies = readStorageValue(autoReadStorageKey) === 'true';

			loadSpeechVoices();
			window.speechSynthesis.addEventListener('voiceschanged', loadSpeechVoices);
		} else {
			autoReadReplies = false;
		}

		const {
			data: { subscription }
		} = supabase.auth.onAuthStateChange((_event, session) => {
			isAnonymous = !session;
			void handleAuthUser(session?.user.id ?? null);
			void syncSensitiveConsent(session);
		});

		// Bakåtknappen kan visa sidan från webbläsarens cache utan att något
		// körs om. Kontrollera då sessionen igen innan innehållet får synas.
		const onPageShow = (event: PageTransitionEvent) => {
			if (!event.persisted) return;
			concealed = true;
			void supabase.auth
				.getSession()
				.then(async ({ data }) => {
					isAnonymous = !data.session;
					await handleAuthUser(data.session?.user.id ?? null);
					void syncSensitiveConsent(data.session);
				})
				.finally(() => {
					concealed = false;
				});
		};
		// Döljer samtalet innan sidan läggs i bakåt-cachen, så att det inte syns
		// när sidan visas igen förrän sessionen är kontrollerad.
		const onPageHide = (event: PageTransitionEvent) => {
			if (!event.persisted || messages.length === 0) return;
			flushSync(() => {
				concealed = true;
			});
		};
		function onHistoryClear(event: StorageEvent) {
			const userId = persistenceUserId;
			if (!userId || event.key !== historyClearKey(userId) || !event.newValue ||
				event.newValue === historyGeneration) return;
			const draft = input;
			clearPrivateChatState();
			input = draft;
			messagesOwnerUserId = userId;
			historyGeneration = event.newValue;
			historyWriteRevision = INITIAL_CHAT_HISTORY_WRITE_REVISION;
			serverHistoryUnknown = false;
			persistenceReady = true;
		}
		window.addEventListener('storage', onHistoryClear);
		window.addEventListener('pageshow', onPageShow);
		window.addEventListener('pagehide', onPageHide);

		void supabase.auth.getSession().then(({ data }) => {
			void syncSensitiveConsent(data.session);
		});

		// Svarar servern inte i tid visas samtyckesrutan som förut, så ingen
		// fastnar i ett tomt läge på ett segt nät.
		const consentStatusFallback = window.setTimeout(() => {
			consentStatusKnown = true;
		}, 4000);

		if (!hasTrackedOpen) {
			hasTrackedOpen = true;
			void trackEvent('chat_open');
		}

		return () => {
			window.clearTimeout(consentStatusFallback);
			stopSpeaking();
			stopKeyboardViewport();
			desktopPointerQuery.removeEventListener('change', updateDesktopKeyboard);
			if (speechSupported) {
				window.speechSynthesis.removeEventListener('voiceschanged', loadSpeechVoices);
			}
			subscription.unsubscribe();
			window.removeEventListener('storage', onHistoryClear);
			window.removeEventListener('pageshow', onPageShow);
			window.removeEventListener('pagehide', onPageHide);
			inFlightRequest?.abort();
			historyViewEpoch += 1;
			persistenceReady = false;
		};
	});

	$effect(() => {
		const assistantCount = messages.filter((message) => message.role === 'assistant').length;
		if (assistantCount >= 3 && isAnonymous && currentSupportLevel === 'standard' && !nudgeDismissed) {
			showAccountNudge = true;
			void trackEvent('view_chat_nudge');
		}
	});

	async function send() {
		voiceInput?.cancel();
		const text = input.trim();
		if (!hasSensitiveDataConsent || !text || sendInFlight) return;

		chatError = '';
		if (text.length > MAX_MESSAGE_LENGTH) {
			chatError = LONG_MESSAGE_ERROR;
			return;
		}

		sendInFlight = true;
		sending = true;
		chatServiceDown = false;
		stopSpeaking();
		let userMessageAdded = false;
		let responseStatus: number | null = null;
		const epoch = privacyEpoch;
		const controller = new AbortController();
		inFlightRequest = controller;

		try {
			const {
				data: { session }
			} = await supabase.auth.getSession();
			if (epoch !== privacyEpoch) return;
			const contextMessages = getChatContextMessages(messages, CHAT_CONTEXT_LIMIT);

			messages.push({ role: 'user', content: text });
			userMessageAdded = true;
			input = '';
			await tick();
			scrollToBottom();

			const res = await fetch('/api/chat', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					[CHAT_PROTOCOL_HEADER]: CHAT_PROTOCOL_VERSION,
					[SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION,
					...(session ? { Authorization: `Bearer ${session.access_token}` } : {})
				},
				body: JSON.stringify({
					message: text,
					category,
					conversationId: session ? conversationId : null,
					contextMessages
				}),
				signal: controller.signal
			});

			responseStatus = res.status;
			const data = (await res.json().catch(() => null)) as
				| {
						reply?: string;
						conversationId?: string;
						crisis?: boolean;
						error?: string;
						code?: string;
				  }
				| null;

			// Sessionen avslutades eller kontot byttes medan svaret väntades in.
			if (epoch !== privacyEpoch) return;

			if (!res.ok) {
				if (res.status === 413 || data?.code === 'MESSAGE_TOO_LONG') {
					throw new Error(LONG_MESSAGE_ERROR);
				}
				// 403 som gäller själva samtalet (t.ex. ett gammalt samtals-id).
				// Samtycket är inte problemet, så rutan visas inte. Nästa
				// meddelande startar ett nytt samtal.
				if (res.status === 403 && data?.code === CONVERSATION_UNAVAILABLE_CODE) {
					conversationId = null;
					throw new Error(CONVERSATION_UNAVAILABLE_ERROR);
				}
				// Samtycket saknas, har gått ut eller är återkallat. Visa rutan
				// igen i stället för ett tekniskt felmeddelande. Alla andra 403
				// hamnar här, så ett okänt fall låser chatten (fail-closed).
				if (res.status === 403) {
					requireConsentAgain();
					throw new Error(CONSENT_REQUIRED_ERROR);
				}
				if (typeof data?.error === 'string' && data.error.trim()) {
					throw new Error(data.error);
				}
				throw new Error(GENERIC_CHAT_ERROR);
			}

			if (data?.conversationId) {
				conversationId = data.conversationId;
			}

			writeStorageValue('mittpsyke:last-chat-category', category);

			trackChatMessageSent();
			if (!hasTrackedFirstMessage) {
				trackChatStarted();
				void trackEvent('first_message_sent', {
					source: firstMessageSource,
					textLength: text.length
				});
				hasTrackedFirstMessage = true;
			}

			const assistantReply =
				data?.reply && data.reply.trim() ? data.reply : GENERIC_CHAT_ERROR;
			if (data?.crisis === true) {
				messages[messages.length - 1].crisis = true;
			}
			const assistantMessageIndex = messages.length;
			const shouldFollowReply = isFollowingLatestMessage();

			messages.push({
				role: 'assistant',
				content: assistantReply,
				crisis: data?.crisis ?? false
			});

			if (!data?.crisis && data?.reply?.trim() && session?.user?.id && session.access_token) {
				persistHistory(messages, session.user.id, session.access_token);
			}

			await tick();
			if (shouldFollowReply) scrollToBottom();
			if (autoReadReplies) {
				// Autouppläsning sker bara här efter ett nytt, lyckat API-svar – aldrig vid historikladdning.
				void speakReply(assistantReply, assistantMessageIndex);
			}
		} catch (error) {
			// Avbrutet av utloggning eller kontobyte: inget får återställas.
			if (epoch !== privacyEpoch) return;
			const lastMessage = messages[messages.length - 1];
			if (userMessageAdded && lastMessage?.role === 'user' && lastMessage.content === text) {
				messages = messages.slice(0, -1);
			}

			chatServiceDown = responseStatus === null || responseStatus >= 500;
			// Utan svar från servern är felet webbläsarens egen, engelska text.
			chatError =
				responseStatus !== null && error instanceof Error && error.message.trim().length > 0
					? error.message
					: GENERIC_CHAT_ERROR;
			if (!input.trim()) input = text;

		} finally {
			if (inFlightRequest === controller) inFlightRequest = null;
			// Efter en rensning har clearPrivateChatState redan återställt läget,
			// och ett nytt meddelande kan ha skickats.
			if (epoch === privacyEpoch) {
				sendInFlight = false;
				sending = false;
			}
		}
	}

	/**
	 * Tar bort allt privat chattinnehåll ur vyn och minnet: renderade
	 * meddelanden, utkast, väntande AI-svar och uppläsning. Lokal lagring
	 * rensas separat (clearAccountChatHistory i layouten).
	 */
	function clearPrivateChatState() {
		privacyEpoch += 1;
		inFlightRequest?.abort();
		inFlightRequest = null;
		voiceInput?.cancel();
		stopSpeaking();
		// Stoppar autosparningen så att den tomma listan inte skrivs över någon
		// annans sparade historik.
		persistenceReady = false;
		historyGeneration = null;
		historyWriteRevision = null;
		historySync = Promise.resolve();
		messages = [];
		messagesOwnerUserId = null;
		conversationId = null;
		input = '';
		chatError = '';
		historySyncNotice = '';
		savePromptHidden = {};
		historyNoticeVisible = false;
		showAccountNudge = false;
		clearingHistory = false;
		sendInFlight = false;
		sending = false;
	}

	/**
	 * Körs när auth-läget ändras, även i andra flikar och när en sida visas
	 * igen från webbläsarens bakåt-cache. Byts eller försvinner användaren
	 * rensas samtalet. Ett nytt konto får sin egen historik laddad.
	 */
	async function handleAuthUser(nextUserId: string | null) {
		const previous = persistenceUserId;
		if (!previous || previous === nextUserId) {
			persistenceUserId = nextUserId;
			return;
		}
		clearPrivateChatState();
		persistenceUserId = nextUserId;
		if (!nextUserId) return;
		const epoch = privacyEpoch;
		const persisted = await loadPersistedHistory(nextUserId);
		if (epoch !== privacyEpoch || persistenceUserId !== nextUserId) return;
		messages = persisted.messages;
		messagesOwnerUserId = nextUserId;
		historyGeneration = persisted.generation;
		historyWriteRevision = persisted.writeRevision;
		serverHistoryUnknown = persisted.failed;
		historyNoticeVisible = persisted.loadedFromMemory;
		persistenceReady = true;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (desktopKeyboard && sendWithEnter && event.key === 'Enter' && !event.shiftKey) {
			event.preventDefault();
			void send();
		}
	}

	function useStarterSuggestion(text: string) {
		if (!hasSensitiveDataConsent) return;
		voiceInput?.cancel();

		chatError = '';
		firstMessageSource = 'chip';
		void trackEvent('starter_chip_clicked', {
			source: 'chip',
			textLength: text.length
		});
		input = text;
	}

	function useVoiceTranscript(transcript: string) {
		const normalized = transcript.trim();
		if (!normalized) return;

		chatError = '';
		firstMessageSource = 'voice';
		input = input.trim() ? `${input.trim()} ${normalized}` : normalized;
	}

	function clearDraft() {
		voiceInput?.cancel();
		input = '';
		chatError = '';
		firstMessageSource = 'manual';
	}

	function useFollowUpSuggestion(text: string) {
		voiceInput?.cancel();
		chatError = '';
		input = text;
		void trackEvent('starter_chip_clicked', { source: 'follow_up' });
	}

	async function persistUserConsent(consent: HealthConsentRecord) {
		const {
			data: { session }
		} = await supabase.auth.getSession();

		if (!session) throw new Error('Samtycket kunde inte sparas.');

		const { error } = await supabase.auth.updateUser({
			data: {
				health_data_processing_consent: consent
			}
		});

		if (error) throw new Error('Samtycket kunde inte sparas.');
	}

	/**
	 * Servern är facit i båda lägena, men på två skilda sätt:
	 *   inloggad → aktuellt hälsosamtycke i Auth och separat chatt-scope
	 *   gäst     → den signerade HttpOnly-cookien (V3.3)
	 *
	 * localStorage används fortfarande av äldre ytor, men styr inte längre om
	 * chatten får anropa AI. Utan den här synkningen skulle en användare som
	 * samtyckt tidigare se en chatt utan samtyckesruta men få 403 från servern.
	 */
	async function syncSensitiveConsent(session: Session | null) {
		const endpoint = session ? '/api/consent/chat-ai' : '/api/consent/chat-ai/anonymous';
		const headers = session ? { Authorization: `Bearer ${session.access_token}` } : undefined;

		try {
			const response = await fetch(endpoint, { headers });

			if (response.ok) {
				const payload = (await response.json()) as { status?: string };
				hasSensitiveDataConsent = payload.status === 'granted';
				consentStatusKnown = true;
				return;
			}
		} catch {
			// Nätverksfel ska inte låsa upp chatten. Faller igenom till false.
		}

		hasSensitiveDataConsent = false;
		consentStatusKnown = true;
	}

	async function acceptSensitiveConsent() {
		const {
			data: { session }
		} = await supabase.auth.getSession();

		// Kastar vid felsvar och nätverksfel. ConsentGate fångar felet och visar
		// sitt meddelande, och chatten förblir låst (fail-closed). Inget nedan
		// körs förrän servern beviljat samtycket.
		await requestChatAiConsent(fetch, session?.access_token ?? null);
		if (session) await persistUserConsent(createHealthConsentRecord());

		// Den lokala hälsoposten finns kvar för andra ytor. Den skrivs först
		// efter godkänt AI-scope och, för konton, sparat hälsosamtycke i Auth.
		// Gästens lokala post behövs så att en gäst som samtyckt i chatten inte
		// tillfrågas igen på de äldre ytorna.
		grantSensitiveConsent();
		hasSensitiveDataConsent = true;
	}

	/**
	 * Anropas när servern svarar 403 på grund av saknat, utgånget eller
	 * återkallat samtycke. Visar samtyckesrutan igen i stället för att lämna
	 * ett obegripligt fel.
	 */
	function requireConsentAgain() {
		hasSensitiveDataConsent = false;
	}

</script>

<div
	class="chat-container flex flex-col h-[calc(100vh-175px)] max-w-2xl mx-auto"
	class:consent-intro-view={consentGateVisible && messages.length === 0}
	class:empty-chat-view={!consentGateVisible && messages.length === 0}
>
	<!-- Alltid synlig, i alla chattvyer: ingen ska kunna tro att svaren kommer
	     från en människa. En rad, så den inte tar plats från samtalet. -->
	<p class="ai-notice px-4" data-testid="chat-ai-notice">
		<Bot size={14} aria-hidden="true" />
		<span>Du chattar med en AI, inte en människa.</span>
	</p>
	<div class="chat-toolbar px-4 pb-1">
		{#if historyNoticeVisible && messages.length > 0}
			<span class="history-notice">{HISTORY_NOTICE}</span>
		{/if}

		{#if messages.length > 0 || clearingHistory}
			<button
				type="button"
				class="clear-history-button"
				onclick={clearHistory}
				disabled={sending || clearingHistory || messages.length === 0}
				aria-label="Rensa den laddade chatthistoriken"
			>
				Rensa historik
			</button>
		{/if}
	</div>

	<div
		bind:this={chatLog}
		class="chat-messages flex-1 overflow-y-auto px-4 pt-2 pb-3 space-y-2"
		style:visibility={concealed ? 'hidden' : undefined}
		aria-live="polite"
		aria-busy={sending}
	>
		{#if messages.length === 0}
			<div class="text-center mt-2">
				<p class="chat-empty-copy text-sm opacity-70">
					{#if consentGateVisible}
						Här kan du sätta ord på dina tankar.
					{:else}
						AI-stödet kan hjälpa dig att resonera och sätta ord på det du tänker. Det ersätter inte vård
						eller en människa att prata med.
					{/if}
				</p>
			</div>
		{/if}

		{#each messages as msg, i}
			<div class="space-y-1">
				{#if msg.role === 'assistant'}
					<div class="assistant-label text-xs opacity-70 px-1 text-left">✦ AI-stöd</div>
				{/if}

				<div class="flex {msg.role === 'user' ? 'justify-end' : 'justify-start'}">
					<div
						class="message-bubble max-w-[80%] px-4 py-3 rounded-[var(--radius-card)] text-sm leading-relaxed
							{msg.role === 'user'
								? 'user-bubble rounded-br-md'
								: msg.crisis
									? 'bg-rose-50 dark:bg-rose-900/30 border border-rose-300 dark:border-rose-700 rounded-bl-md crisis-message'
									: 'bg-black/5 dark:bg-white/10 rounded-bl-md'}"
					>
						{#each msg.content.split('\n') as line, j}
							{#if j > 0}<br />{/if}
							{line}
						{/each}
					</div>
				</div>

				{#if msg.role === 'assistant'}
					<div class="speech-message-actions px-1 text-left">
						<button
							type="button"
							class="speech-button"
							class:speaking={speakingMessageIndex === i}
							onclick={() => toggleReplySpeech(msg.content, i)}
							disabled={!speechSupported}
							aria-pressed={speakingMessageIndex === i}
							aria-label={speakingMessageIndex === i
								? 'Stoppa uppläsning av AI-svaret'
								: 'Läs upp AI-svaret'}
							title={!speechSupported ? 'Uppläsning stöds inte i den här webbläsaren.' : undefined}
						>
							{#if speakingMessageIndex === i}
								<Square size={13} aria-hidden="true" />
								<span>Stoppa uppläsning</span>
							{:else}
								<Volume2 size={14} aria-hidden="true" />
								<span>Lyssna</span>
							{/if}
						</button>
					</div>
				{/if}
			</div>
		{/each}

		{#if sending}
			<div class="flex justify-start" role="status" aria-live="polite" aria-label="Väntar på AI-svar">
				<div class="bg-black/5 dark:bg-white/10 px-4 py-3 rounded-[var(--radius-card)] rounded-bl-md text-sm opacity-60">
					AI-stödet formulerar ett svar…
				</div>
			</div>
		{/if}
	</div>

	{#if showAccountNudge}
		<div class="account-nudge border-t border-black/5 px-4 py-2 text-xs dark:border-white/5">
			<p class="account-nudge-copy">Vill du kunna återvända hit? Skapa konto för att spara dina reflektioner.</p>
			<div class="account-nudge-actions" aria-label="Kontolänkar">
				<a
					href="/register"
					class="account-nudge-link account-nudge-link-primary"
					onclick={() => {
						void trackEvent('click_chat_nudge');
					}}
				>
					Skapa konto
				</a>
				<a href="/" class="account-nudge-link account-nudge-link-secondary">Till startsidan</a>
				<button
					type="button"
					class="account-nudge-close"
					onclick={() => {
						showAccountNudge = false;
						nudgeDismissed = true;
					}}
					aria-label="Stäng förslaget om att skapa konto"
				>
					Stäng
				</button>
			</div>
		</div>
	{/if}

	<!-- Inmatningsytan tar den höjd innehållet behöver. Samtyckesvarianten hade
	     tidigare ett eget, högre höjdtak eftersom ytan låg i en inre skrollruta;
	     den rutan finns inte längre, så kryssrutan och knappen kan inte hamna
	     under vecket och taket behövs inte. -->
	<div class="chat-input-area border-t border-black/8 dark:border-white/10 px-3 pt-2 pb-3">
		<div class="chat-input-extras">
		<!-- Samtyckesrutan visas först när servern svarat att samtycke saknas.
		     Under tiden syns bara en kort statusrad; skrivfältet kräver
		     fortfarande hasSensitiveDataConsent. -->
		{#if !hasSensitiveDataConsent && !consentStatusKnown}
			<p class="consent-pending mb-2 px-1 text-xs opacity-60" role="status">Öppnar chatten…</p>
		{:else if !hasSensitiveDataConsent}
			<div class="mb-3">
				<ConsentGate
					title="Innan du chattar med AI"
					dataLabel="Meddelanden du väljer att skicka i chatten"
					serviceLabel="MittPsyke och OpenAI"
					purposeLabel="för att skapa ett svar"
					requireExplicitConfirmation
					confirmationLabel="Jag samtycker uttryckligen till att MittPsyke och OpenAI behandlar meddelanden jag väljer att skicka i chatten för att kunna ge ett svar här, och att chatten sparar ett kort AI-minne när jag är inloggad."
					showEmergencyGuidance
					showDataflowDetails
					memoryHref="/integritet#ai-minne"
					acceptLabel="Jag samtycker och vill fortsätta"
					onAccept={acceptSensitiveConsent}
				/>
			</div>
		{/if}

		<!-- Stödpaneler: akut och förhöjd visas alltid; standardnivå är diskret tills användaren klickar -->
		{#if currentSupportLevel === 'acute'}
			<div class="support-panel support-panel-acute mb-3 rounded-[var(--radius-card)] border border-rose-300/70 bg-rose-50 dark:bg-rose-900/20 px-3 py-3 text-sm">
				<p class="font-medium text-rose-900 dark:text-rose-100">
					Om du är i akut fara eller riskerar att skada dig själv eller någon annan, ring 112 direkt.
				</p>
				<div class="mt-2 flex flex-wrap gap-2">
					<a href="tel:112" class="support-chip support-chip-urgent">Ring 112</a>
					<a href="tel:90101" class="support-chip support-chip-mind">Mind 90101</a>
					<a href="tel:116111" class="support-chip">Bris&nbsp;116&nbsp;111 (under&nbsp;18)</a>
					<a href="tel:1177" class="support-chip">Ring 1177</a>
					<a href="https://stodlinjer.se" target="_blank" rel="noopener noreferrer" class="support-chip">Se stödlinjer</a>
				</div>
				<p class="mt-2 text-xs opacity-70">
					MittPsyke är inte en akuttjänst. Vid akut kris, kontakta alltid professionell hjälp.
				</p>
			</div>
		{:else if currentSupportLevel === 'acute-third-party'}
			<div class="support-panel support-panel-acute mb-3 rounded-[var(--radius-card)] border border-rose-300/70 bg-rose-50 dark:bg-rose-900/20 px-3 py-3 text-sm">
				<p class="font-medium text-rose-900 dark:text-rose-100">
					Om du eller någon annan är i fara just nu, ring 112 direkt.
				</p>
				<div class="mt-2 flex flex-wrap gap-2">
					<a href="tel:112" class="support-chip support-chip-urgent">Ring 112</a>
					<a href="tel:1177" class="support-chip">Ring 1177</a>
				</div>
				<p class="mt-2 text-xs opacity-70">
					MittPsyke är inte en akuttjänst. Vid risk för någons säkerhet, kontakta alltid 112 eller vården.
				</p>
			</div>
		{:else if currentSupportLevel === 'elevated'}
			<div class="support-panel support-panel-elevated mb-3 rounded-[var(--radius-card)] border border-amber-300/70 bg-amber-50 dark:bg-amber-900/20 px-3 py-3 text-sm">
				<p class="text-amber-900 dark:text-amber-100">
					Du behöver inte bära allt ensam. Här finns stödlinjer om du vill prata med någon.
				</p>
				<div class="mt-2 flex flex-wrap gap-2">
					<a href="https://stodlinjer.se" target="_blank" rel="noopener noreferrer" class="support-chip">Se stödlinjer</a>
					<a href="https://stodlinjer.se" target="_blank" rel="noopener noreferrer" class="support-chip">Prata med någon</a>
				</div>
			</div>
		{:else if showHumanSupport}
			<div class="support-panel support-panel-standard mb-2 rounded-[var(--radius-card)] border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-white/[0.03] px-3 py-3 text-sm">
				<p class="opacity-85">
					Behöver du mänsklig kontakt? Här finns stödlinjer med chatt och telefon.
				</p>
				<div class="mt-2 flex gap-3 items-center flex-wrap">
					<a href="https://stodlinjer.se" target="_blank" rel="noopener noreferrer" class="support-chip">Se stödlinjer</a>
					<button
						type="button"
						class="text-xs opacity-45 hover:opacity-75 transition-opacity"
						onclick={() => (showHumanSupport = false)}
					>
						Stäng
					</button>
				</div>
			</div>
		{:else}
			<p class="human-support-link">
				<button
					type="button"
					class="human-support-button"
					onclick={() => (showHumanSupport = true)}
				>
					Behöver du mänskligt stöd?
				</button>
			</p>
		{/if}

		<!-- Snabbförslag: starter-chips eller uppföljningschips, inga rubriker -->
		{#if showStarterSuggestions}
			<div class="chips-row mb-1">
				{#each starterSuggestions as suggestion}
					<button
						type="button"
						class="starter-chip"
						onclick={() => useStarterSuggestion(suggestion)}
						aria-label={`Använd förslaget: ${suggestion}`}
					>
						{suggestion}
					</button>
				{/each}
			</div>
		{:else if showFollowUpSuggestions}
			<div class="chips-row mb-1">
				{#each followUpSuggestions as suggestion}
					<button
						type="button"
						class="starter-chip"
						onclick={() => useFollowUpSuggestion(suggestion)}
						aria-label={`Använd uppföljningen: ${suggestion}`}
					>
						{suggestion}
					</button>
				{/each}
			</div>
		{/if}

		<!-- Ligger utanför samtyckesgrenen nedan. Ett 403 på grund av saknat
		     eller återkallat samtycke sätter både felet och hasSensitiveDataConsent
		     = false, så inuti grenen hade meddelandet aldrig kunnat visas. -->
		{#if chatError}
			<div class="mb-2 rounded-[var(--radius-card)] border border-rose-300/70 bg-rose-50 dark:bg-rose-900/20 px-3 py-2 text-sm">
				<p id="chat-error-text" role="alert" class="text-rose-900 dark:text-rose-100">{chatError}</p>
				{#if chatServiceDown && currentSupportLevel !== 'acute'}
					<div role="group" aria-label="Stöd av en människa" class="mt-2">
						<p>Vill du prata med någon nu? Vid akut fara, ring 112.</p>
						<div class="mt-2 flex flex-wrap gap-2">
							<a href="tel:112" class="support-chip support-chip-urgent">Ring 112</a>
							<a href="tel:90101" class="support-chip support-chip-mind">Mind 90101</a>
							<a href="https://stodlinjer.se" target="_blank" rel="noopener noreferrer" class="support-chip">Se stödlinjer</a>
						</div>
					</div>
				{/if}
			</div>
		{/if}

		<div role="status" aria-atomic="true" style:visibility={concealed ? 'hidden' : undefined}>
			{#if historySyncNotice}
				<p class="mb-2 px-1 text-sm text-slate-700 dark:text-slate-200">{historySyncNotice}</p>
			{/if}
		</div>

		{#if hasSensitiveDataConsent}
			<VoiceInput
				bind:this={voiceInput}
				disabled={sending}
				autoSend={autoSendVoice}
				hasDraft={input.trim().length > 0}
				onTranscript={useVoiceTranscript}
				onAutoSend={send}
				onClear={clearDraft}
				onBusyChange={(busy) => (voiceBusy = busy)}
				showPrivacyNote={false}
			/>
		{/if}
		</div>

		{#if hasSensitiveDataConsent}
			<div class="composer-row flex gap-2" style:visibility={concealed ? 'hidden' : undefined}>
				<label class="sr-only" for="chat-message">Skriv ditt meddelande</label>
				<textarea
					id="chat-message"
					bind:value={input}
					maxlength={MAX_MESSAGE_LENGTH}
					oninput={() => {
						voiceInput?.cancel();
						if (chatError) chatError = '';
					}}
					onkeydown={handleKeydown}
					aria-label="Skriv ditt meddelande"
					placeholder={sending ? 'Väntar på svar…' : 'Skriv här…'}
					aria-describedby={chatError ? 'chat-safety-note chat-error-text' : 'chat-safety-note'}
					aria-invalid={chatError.length > 0}
					aria-busy={sending}
					disabled={sending}
					rows={1}
					class="flex-1 resize-none rounded-[var(--radius-input)] border border-black/12 dark:border-white/12
						bg-white dark:bg-white/5 px-4 py-3 text-sm outline-none focus-visible:outline-2 focus-visible:outline-[var(--primary)] focus-visible:outline-offset-2
						focus:border-[var(--primary)] transition-colors"
				></textarea>
				<button
					type="button"
					onclick={send}
					disabled={sending || voiceBusy || !input.trim()}
					class="send-button px-5 py-3 rounded-[var(--radius-input)] text-sm font-medium"
					aria-label={sending ? 'Väntar på AI-svar' : 'Skicka meddelandet'}
				>
					{sending ? 'Väntar…' : 'Skicka'}
				</button>
			</div>

			<!-- Tillgänglighet: akut säkerhetsinformation för skärmläsare -->
			<span id="chat-safety-note" class="sr-only">Vid akut fara, ring 112. För vårdråd, kontakta 1177.</span>

			<!-- Inställningar & hjälp: kollapsbar sektion längst ned -->
			<div class="settings-footer">
				<span class="char-count" aria-live="off">{inputLength}/{MAX_MESSAGE_LENGTH}</span>
				<button
					type="button"
					class="settings-toggle"
					onclick={() => (showSettings = !showSettings)}
					aria-expanded={showSettings}
				>
					{showSettings ? 'Stäng' : 'Inställningar & hjälp'}
				</button>
			</div>

			{#if showSettings}
				<div class="settings-panel">
					<RecentConversations />
					<div class="chat-setting">
						<label>
							<input
								type="checkbox"
								checked={autoSendVoice}
								onchange={(event) =>
									setAutoSendVoice((event.currentTarget as HTMLInputElement).checked)}
							/>
							<span>Skicka automatiskt efter tal</span>
						</label>
						<p>{autoSendVoice ? 'På' : 'Av'}. När den är på skickas färdig rösttext efter en kort paus. Du kan avbryta innan den skickas.</p>
					</div>
					<div class="chat-setting">
						<label>
							<input
								type="checkbox"
								checked={sendWithEnter}
								onchange={(event) =>
									setSendWithEnter((event.currentTarget as HTMLInputElement).checked)}
							/>
							<span>Skicka med Enter</span>
						</label>
						<p>
							På dator skickar Enter när den är på. Shift + Enter ger alltid en ny rad. På mobil
							använder du Skicka-knappen.
						</p>
					</div>
					<div class="speech-setting" class:unsupported={!speechSupported}>
						<label>
							<input
								type="checkbox"
								checked={autoReadReplies}
								disabled={!speechSupported}
								onchange={(event) =>
									setAutoReadReplies((event.currentTarget as HTMLInputElement).checked)}
							/>
							<span>Läs upp AI-svar automatiskt</span>
						</label>
						{#if !speechSupported}
							<p role="status">Uppläsning stöds inte i den här webbläsaren. AI-svaret visas alltid i text.</p>
						{:else if autoReadReplies}
							<p>Nya AI-svar läses upp tills du stänger av. Svaret visas alltid i text.</p>
						{:else}
							<p>Av som standard. Du kan också välja Lyssna vid ett enskilt svar.</p>
						{/if}
					</div>
					<div class="settings-links">
						<a
							href="https://stodlinjer.se"
							target="_blank"
							rel="noopener noreferrer"
							class="settings-link"
						>
							Se stödlinjer
						</a>
						<a
							href={PUBLIC_CONTACT_MAILTO}
							class="settings-link"
							title="Skicka e-post till support"
						>
							Kontakta oss
						</a>
						<a href="/integritet" class="settings-link">Integritetspolicy</a>
					</div>
					<!-- Kort besked i klartext först. Den fullständiga, tekniskt
					     exakta beskrivningen finns kvar oförändrad i den utfällbara
					     delen, så att den inte dominerar en liten skärm. -->
					<p class="privacy-note-inline">
						{isAnonymous
							? 'MittPsyke sparar inte samtalet. Det försvinner när du lämnar eller laddar om sidan. Det du skickar går till OpenAI för att ett svar ska kunna skapas.'
							: 'Dina meddelanden sparas på ditt konto tills du raderar kontot.'}
					</p>
					<details class="privacy-details">
						<summary>Så hanteras dina meddelanden</summary>
						<p>
							{isAnonymous
								? `${dataflowCopy.guestChat.retention} ${dataflowCopy.guestChat.aiTransfer}`
								: `${dataflowCopy.accountChat.storage} ${dataflowCopy.accountChat.retention}`}
						</p>
					</details>
				</div>
			{/if}
		{/if}
	</div>
</div>

<style>

	.chat-container {
		flex: 1 1 auto;
		height: auto;
		width: 100%;
		max-width: min(42rem, 100%);
		min-height: 0;
		max-height: none;
		min-width: 0;
		overflow: hidden;
	}

	.ai-notice {
		display: flex;
		flex: 0 0 auto;
		align-items: center;
		gap: 0.35rem;
		margin: 0;
		padding-top: 0.15rem;
		color: hsl(var(--foreground) / 0.82);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.ai-notice :global(svg) {
		flex: 0 0 auto;
		opacity: 0.8;
	}

	.chat-empty-copy {
		max-width: 34rem;
		margin: 0 auto;
		line-height: 1.55;
	}

	.chat-toolbar {
		display: flex;
		flex: 0 0 auto;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		padding-top: 0.18rem;
	}

	.history-notice {
		font-size: 0.7rem;
		line-height: 1.3;
		color: rgba(15, 23, 42, 0.52);
	}

	.clear-history-button {
		padding: 0.38rem 0.72rem;
		border-radius: 999px;
		border: 1px solid rgba(15, 23, 42, 0.12);
		background: rgba(15, 23, 42, 0.03);
		font-size: 0.76rem;
		line-height: 1;
		color: rgba(15, 23, 42, 0.76);
		transition: opacity 0.18s ease, background 0.18s ease;
	}

	.clear-history-button:hover:not(:disabled) {
		background: rgba(15, 23, 42, 0.06);
	}

	.clear-history-button:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.clear-history-button:focus-visible,
	.starter-chip:focus-visible,
	.account-nudge-link:focus-visible,
	.account-nudge-close:focus-visible,
	.send-button:focus-visible,
	.settings-toggle:focus-visible,
	.human-support-button:focus-visible,
	.speech-setting input:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}

	.account-nudge {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.65rem;
		color: rgba(15, 23, 42, 0.66);
	}

	.account-nudge-copy {
		margin: 0;
		line-height: 1.45;
	}

	.account-nudge-actions {
		display: flex;
		flex: 0 0 auto;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 0.45rem;
	}

	.account-nudge-link,
	.account-nudge-close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 1.9rem;
		padding: 0.34rem 0.58rem;
		border-radius: 999px;
		font-size: 0.72rem;
		font-weight: 650;
		line-height: 1;
		text-decoration: none;
		transition: background-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
	}

	.account-nudge-link-primary {
		border: 1px solid rgba(15, 118, 110, 0.18);
		background: rgba(15, 118, 110, 0.08);
		color: rgba(15, 92, 86, 0.96);
	}

	.account-nudge-link-secondary,
	.account-nudge-close {
		border: 1px solid rgba(15, 23, 42, 0.1);
		background: transparent;
		color: rgba(15, 23, 42, 0.58);
	}

	.account-nudge-link:hover,
	.account-nudge-close:hover {
		opacity: 1;
	}

	.account-nudge-close {
		cursor: pointer;
	}

	:global(.dark) .account-nudge {
		color: rgba(248, 250, 252, 0.68);
	}

	:global(.dark) .account-nudge-link-primary {
		border-color: rgba(94, 234, 212, 0.16);
		background: rgba(94, 234, 212, 0.08);
		color: rgba(204, 251, 241, 0.92);
	}

	:global(.dark) .account-nudge-link-secondary,
	:global(.dark) .account-nudge-close {
		border-color: rgba(248, 250, 252, 0.12);
		color: rgba(248, 250, 252, 0.58);
	}

	@media (max-width: 520px) {
		.account-nudge {
			display: grid;
			gap: 0.5rem;
		}

		.account-nudge-actions {
			justify-content: flex-start;
		}
	}

	.speech-message-actions {
		margin-top: 0.22rem;
	}

	.speech-button {
		display: inline-flex;
		align-items: center;
		gap: 0.32rem;
		min-height: 1.8rem;
		padding: 0.26rem 0.5rem;
		border: 1px solid rgba(15, 23, 42, 0.1);
		border-radius: 999px;
		background: transparent;
		color: rgba(15, 23, 42, 0.64);
		font-size: 0.72rem;
		font-weight: 600;
		transition: background-color 0.16s ease, color 0.16s ease, opacity 0.16s ease;
	}

	.speech-button:hover:not(:disabled),
	.speech-button.speaking {
		background: rgba(15, 118, 110, 0.07);
		color: rgba(15, 118, 110, 0.9);
	}

	.speech-button:disabled {
		cursor: not-allowed;
		opacity: 0.42;
	}

	.speech-button:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}

	/* Stödlinjer-chips */
	.support-chip {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0.36rem 0.65rem;
		border-radius: 999px;
		border: 1px solid rgba(15, 23, 42, 0.18);
		background: rgba(255, 255, 255, 0.85);
		font-size: 0.76rem;
		font-weight: 600;
		color: #1e293b;
		text-decoration: none;
	}

	.support-chip-urgent {
		background: #b91c1c;
		border-color: #b91c1c;
		color: #fff;
	}

	.support-chip-mind {
		background: #7c3aed;
		border-color: #7c3aed;
		color: #fff;
	}

	/* Diskret stödlänk (standardnivå) */
	.human-support-link {
		margin: 0 0 0.3rem;
	}

	.human-support-button {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		font-size: 0.8rem;
		/* Diskret men läsbar: minst 4,5:1 mot bakgrunden (WCAG 1.4.3). */
		color: rgba(15, 23, 42, 0.68);
		text-decoration: underline;
		text-underline-offset: 2px;
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		transition: color 0.15s;
	}

	.human-support-button:hover {
		color: rgba(15, 23, 42, 0.78);
	}

	/* Snabbförslagschips */
	.chips-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}

	.starter-chip {
		padding: 0.38rem 0.72rem;
		border-radius: 999px;
		border: 1px solid rgba(15, 23, 42, 0.1);
		background: rgba(15, 23, 42, 0.02);
		font-size: 0.78rem;
		line-height: 1.3;
		text-align: left;
		color: rgba(15, 23, 42, 0.75);
		transition: background 0.15s, opacity 0.15s;
	}

	.starter-chip:hover {
		background: rgba(15, 23, 42, 0.06);
		color: rgba(15, 23, 42, 0.9);
	}

	/* Inställningar-footer */
	.settings-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-top: 0.25rem;
	}

	.char-count {
		font-size: 0.75rem;
		font-variant-numeric: tabular-nums;
	}

	.settings-toggle {
		font-size: 0.8rem;
		color: rgba(15, 23, 42, 0.72);
		text-decoration: underline;
		text-underline-offset: 2px;
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		transition: color 0.15s;
	}

	.settings-toggle:hover {
		color: rgba(15, 23, 42, 0.72);
	}

	/* Inställningspanel */
	.settings-panel {
		max-height: 40dvh;
		overflow-y: auto;
		margin-top: 0.6rem;
		padding: 0.7rem 0.8rem;
		border-radius: 12px;
		border: 1px solid rgba(15, 23, 42, 0.07);
		background: rgba(15, 23, 42, 0.02);
		display: grid;
		gap: 0.55rem;
	}

	.speech-setting,
	.chat-setting {
		display: grid;
		gap: 0.14rem;
	}

	.speech-setting label,
	.chat-setting label {
		display: flex;
		align-items: center;
		gap: 0.48rem;
		font-size: 0.78rem;
		font-weight: 650;
		line-height: 1.35;
		cursor: pointer;
	}

	.speech-setting input,
	.chat-setting input {
		width: 1rem;
		height: 1rem;
		margin: 0;
		accent-color: var(--primary);
	}

	.speech-setting p,
	.chat-setting p {
		margin: 0 0 0 1.48rem;
		font-size: 0.75rem;
		line-height: 1.45;
		color: rgba(15, 23, 42, 0.72);
	}

	.speech-setting.unsupported label {
		cursor: not-allowed;
		opacity: 0.55;
	}

	.privacy-note-inline,
	.privacy-details {
		margin: 0;
		font-size: 0.78rem;
		line-height: 1.5;
		color: rgba(15, 23, 42, 0.76);
	}

	.privacy-details summary {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		cursor: pointer;
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.privacy-details p {
		margin: 0;
	}

	.settings-links {
		display: flex;
		gap: 0.8rem;
		flex-wrap: wrap;
	}

	.settings-link {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		font-size: 0.8rem;
		color: rgba(15, 23, 42, 0.76);
		text-decoration: underline;
		text-underline-offset: 2px;
		transition: color 0.15s;
	}

	.settings-link:hover {
		color: rgba(15, 23, 42, 0.82);
	}

	:global(.dark) .history-notice {
		color: rgba(229, 231, 235, 0.72);
	}

	:global(.dark) .clear-history-button {
		border-color: rgba(255, 255, 255, 0.12);
		background: rgba(255, 255, 255, 0.05);
		color: rgba(229, 231, 235, 0.84);
	}

	:global(.dark) .clear-history-button:hover:not(:disabled) {
		background: rgba(255, 255, 255, 0.1);
	}

	:global(.dark) .speech-button {
		border-color: rgba(255, 255, 255, 0.11);
		color: rgba(226, 232, 240, 0.68);
	}

	:global(.dark) .speech-button:hover:not(:disabled),
	:global(.dark) .speech-button.speaking {
		background: rgba(45, 212, 191, 0.08);
		color: rgba(153, 246, 228, 0.9);
	}

	:global(.dark) .support-chip {
		border-color: rgba(255, 255, 255, 0.18);
		background: rgba(255, 255, 255, 0.08);
		color: #e5e7eb;
	}

	:global(.dark) .support-chip-urgent {
		background: #dc2626;
		border-color: #dc2626;
		color: #fff;
	}

	:global(.dark) .support-chip-mind {
		background: #8b5cf6;
		border-color: #8b5cf6;
		color: #fff;
	}

	:global(.dark) .human-support-button {
		color: rgba(226, 232, 240, 0.82);
	}

	:global(.dark) .human-support-button:hover {
		color: rgba(226, 232, 240, 0.96);
	}

	:global(.dark) .starter-chip {
		border-color: rgba(255, 255, 255, 0.12);
		background: rgba(255, 255, 255, 0.04);
		color: rgba(255, 255, 255, 0.8);
	}

	:global(.dark) .settings-toggle,
	:global(.dark) .settings-link {
		color: rgba(226, 232, 240, 0.82);
	}

	:global(.dark) .settings-toggle:hover,
	:global(.dark) .settings-link:hover {
		color: rgba(226, 232, 240, 0.96);
	}

	:global(.dark) .speech-setting p,
	:global(.dark) .chat-setting p {
		color: rgba(226, 232, 240, 0.74);
	}

	:global(.dark) .settings-panel {
		border-color: rgba(255, 255, 255, 0.07);
		background: rgba(255, 255, 255, 0.025);
	}

	:global(.dark) .speech-setting label {
		color: rgba(226, 232, 240, 0.86);
	}

	:global(.dark) .privacy-note-inline,
	:global(.dark) .privacy-details {
		color: rgba(226, 232, 240, 0.8);
	}

	:global(.dark) .char-count {
		color: rgba(226, 232, 240, 0.68);
	}

	:global(.crisis-message) {
		white-space: pre-line;
	}

	:global(.message-bubble) {
		min-width: 0;
		word-break: break-word;
		overflow-wrap: anywhere;
	}

	.chat-messages,
	.chat-input-area,
	.chat-input-extras,
	.composer-row {
		min-width: 0;
		max-width: 100%;
	}

	.chat-messages {
		flex: 1 1 auto;
		min-height: 0;
		overflow-x: hidden;
	}

	.chat-input-area {
		flex: 0 0 auto;
	}

	.composer-row textarea {
		width: 100%;
		min-width: 0;
		min-height: 2.75rem;
		max-height: 8rem;
		field-sizing: content;
		overflow-y: auto;
		overflow-wrap: anywhere;
	}

	/* Fylld accentyta med vit text. --primary följer användarens färgtema, och
	 * de ljusare temana (Sand, Lavendel, Havsblå, Salvia) gav vit text under
	 * 4,5:1. Accenten mörkas därför mot navy här, så att kontrasten håller i
	 * alla teman utan att temat tappar sin färg. */
	.chat-container {
		--chat-accent-fill: color-mix(in srgb, var(--primary) 62%, #0b1220);
	}

	:global(.user-bubble) {
		background: var(--chat-accent-fill);
		color: #fff;
	}

	.send-button {
		flex: 0 0 auto;
		min-height: 2.75rem;
		border: 1px solid transparent;
		background: var(--chat-accent-fill);
		color: #fff;
		transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
	}

	/* Inaktiv knapp är en egen, läsbar yta i stället för samma knapp med låg
	 * opacitet: skillnaden mot aktiv syns på formen, inte bara på styrkan. */
	.send-button:disabled {
		border-color: rgba(15, 23, 42, 0.16);
		background: transparent;
		color: rgba(15, 23, 42, 0.62);
		cursor: not-allowed;
	}

	:global(.dark) .send-button:disabled {
		border-color: rgba(255, 255, 255, 0.16);
		background: rgba(255, 255, 255, 0.04);
		color: rgba(226, 232, 240, 0.7);
	}

	.composer-row textarea::placeholder {
		color: rgba(15, 23, 42, 0.6);
		opacity: 1;
	}

	:global(.dark) .composer-row textarea::placeholder {
		color: rgba(226, 232, 240, 0.7);
	}

	@media (max-width: 768px) {

		.chat-container {
			flex: 1 1 auto;
			height: auto;
			min-height: 0;
			max-height: none;
			overflow: hidden;
		}

		.chat-toolbar {
			padding: 0.15rem 0.75rem 0.25rem;
			gap: 0.4rem;
		}

		.clear-history-button {
			padding: 0.3rem 0.6rem;
			font-size: 0.76rem;
		}

		/* flex-basis 0: meddelandelistan tar det utrymme som blir över när
		 * inmatningsytan fått sitt, i stället för att utgå från sin egen
		 * innehållshöjd. Ett långt samtal ska inte tränga undan textfältet. */
		.chat-messages {
			flex: 1 1 0;
			min-height: 0;
			padding: 0.6rem 0.65rem 1rem;
			overflow-y: auto;
			overflow-x: hidden;
			overscroll-behavior: contain;
			-webkit-overflow-scrolling: touch;
		}

		/* Samtyckesvyn utan meddelanden: introtexten ska kunna läsas i sin helhet
		 * innan användaren tar ställning. Annars har meddelandelistan flex-basis 0
		 * och krymper till ~27 px bredvid samtyckesrutan, så texten klipps mitt i
		 * en rad.
		 *
		 * I den här vyn finns inget skrivfält och inget tangentbord, så hela
		 * chattytan får bli en enda skrollyta: introtexten och samtyckestexten
		 * läses i ett flöde, AI-raden ligger kvar överst och kryssrutan och
		 * knappen (.consent-actions, sticky) ligger kvar i botten. */
		.consent-intro-view {
			overflow-y: auto;
			overscroll-behavior: contain;
			-webkit-overflow-scrolling: touch;
		}

		.consent-intro-view :global(.consent-gate :is(a, summary)) {
			/* Lämna plats för AI-raden och de fasta samtyckesvalen vid tabbning. */
			scroll-margin-block: 3rem min(18rem, 55vh);
		}

		/* Över .chat-input-area, som har z-index: 30 i app.css. */
		.consent-intro-view .ai-notice {
			position: sticky;
			top: 0;
			z-index: 31;
			background: hsl(var(--background));
		}

		.consent-intro-view .chat-messages,
		.consent-intro-view .chat-input-area,
		.consent-intro-view .chat-input-extras {
			flex: 0 0 auto;
			overflow: visible;
		}

		/* Tom chatt efter samtycke: samma problem på riktigt låga skärmar
		 * (320×568 och lägre). Länken till mänskligt stöd, snabbvalen och
		 * röstpanelen tar ~280 px, och listan med flex-basis 0 fick bara det som
		 * blev över (27-47 px), så introtexten klipptes. Att i stället låta
		 * .chat-input-extras skrolla klipper röstpanelen mitt i knappen.
		 *
		 * Så länge chatten är tom finns inget samtal att skrolla i listan. Då blir
		 * hela chattytan en enda skrollyta, som i samtyckesvyn: listan tar minst
		 * sin innehållshöjd och växer när det finns plats, AI-raden ligger kvar
		 * överst och textfältet med skicka-knappen ligger kvar i botten. Med
		 * första meddelandet tas klassen bort och den vanliga layouten gäller. */
		.empty-chat-view {
			overflow-y: auto;
			overscroll-behavior: contain;
			-webkit-overflow-scrolling: touch;
		}

		.empty-chat-view .ai-notice {
			position: sticky;
			top: 0;
			z-index: 31;
			background: hsl(var(--background));
		}

		.empty-chat-view .chat-messages {
			flex: 1 0 auto;
			overflow: visible;
		}

		.empty-chat-view .chat-input-area,
		.empty-chat-view .chat-input-extras {
			flex: 0 0 auto;
			overflow: visible;
		}

		.empty-chat-view .composer-row {
			position: sticky;
			bottom: 0;
			z-index: 1;
			padding-bottom: 0.5rem;
		}

		/* Med tangentbordet uppe räcker höjden inte för en klistrad textruta:
		 * den kan inte flyttas ovanför inmatningsytans överkant och hamnar då
		 * delvis utanför. Här gäller i stället samma prioritet som i ett pågående
		 * samtal - textfältet står fast i flödet och extras-rutan är den som ger
		 * efter och skrollar. */
		:global(html[data-keyboard-open='true']) .empty-chat-view {
			overflow-y: hidden;
		}

		/* Ryms inte både introtexten och textfältet (t.ex. 320 px bred skärm
		 * med tangentbord) går textfältet först: listan får då krympa och
		 * skrolla, men utgår fortfarande från sin innehållshöjd. */
		:global(html[data-keyboard-open='true']) .empty-chat-view .chat-messages {
			flex: 1 1 auto;
			min-height: 0;
			overflow-y: auto;
		}

		:global(html[data-keyboard-open='true']) .empty-chat-view .chat-input-area {
			flex: 0 1 auto;
			min-height: 0;
		}

		:global(html[data-keyboard-open='true']) .empty-chat-view .chat-input-extras {
			flex: 0 1 auto;
			min-height: 0;
			overflow-y: auto;
		}

		:global(html[data-keyboard-open='true']) .empty-chat-view .composer-row {
			position: static;
			padding-bottom: 0;
		}

		/* Samtalet är det viktigaste på en liten skärm: 1rem (17 px) i
		 * bubblorna, och bubblan får använda nästan hela bredden. */
		:global(.message-bubble) {
			max-width: 92%;
			padding: 0.6rem 0.85rem;
			font-size: 1rem;
			line-height: 1.5;
		}

		/* Minst 16 px i skrivfältet, annars zoomar iOS in sidan vid fokus.
		 * flex-basis i rem: vid normal textstorlek ryms fältet bredvid knappen,
		 * men med kraftigt förstorad text (200 %) bryter knappen ner under
		 * fältet i stället för att pressa ihop det till en smal spalt. */
		.composer-row {
			flex-wrap: wrap;
		}

		.composer-row textarea {
			flex: 1 1 10rem;
			font-size: 1rem;
		}

		.send-button {
			margin-left: auto;
		}

		.send-button {
			font-size: 1rem;
		}

		.human-support-link {
			margin: 0;
		}

		/* Inmatningsytan tar den höjd innehållet behöver och inget mer.
		 *
		 * Tidigare låg här max-height: min(48dvh, 25rem) plus overflow: hidden, och
		 * .chat-input-extras var en egen skrollruta inuti. Taket räknades mot hela
		 * skärmhöjden, inte mot den yta som syns när tangentbordet är uppe, så ytan
		 * krävde 384 px av ~475 px synligt. Det som inte fick plats klipptes mitt i
		 * en textrad i stället för att layouten krympte.
		 *
		 * Nu är det meddelandelistan som ger efter: den har flex: 1 1 auto och
		 * min-height: 0 och är därmed enda ytan som skrollar. */
		.chat-input-area {
			display: flex;
			flex: 0 1 auto;
			flex-direction: column;
			min-height: 0;
			padding: 0.4rem 0.75rem calc(0.5rem + env(safe-area-inset-bottom));
		}

		/* Sista utvägen, inte normalläget.
		 *
		 * Extras (samtyckestext, stödlänk, chips, röstpanel) skrollar bara när
		 * innehållet omöjligt får plats - typiskt samtyckesvyn på en riktigt kort
		 * viewport. I det vanliga samtalet ryms allt och rutan skrollar inte alls,
		 * så meddelandelistan är i praktiken enda skrollytan.
		 *
		 * Tidigare tvingades den här rutan att skrolla även när det fanns gott om
		 * plats, eftersom .chat-input-area hade taket min(48dvh, 25rem) räknat mot
		 * hela skärmhöjden i stället för mot den yta som syns med tangentbord uppe. */
		.chat-input-extras {
			flex: 0 1 auto;
			min-height: 0;
			overflow-y: auto;
			overscroll-behavior: contain;
			-webkit-overflow-scrolling: touch;
		}

		/* Textfältet och skicka-knappen får aldrig krympas bort. */
		.composer-row {
			flex: 0 0 auto;
		}

		/* Med tangentbordet uppe gäller prioriteringen samtal > textfält >
		 * skicka/röst. "Rensa historik" och historiknotisen är sekundära och får
		 * inte konkurrera om höjden medan användaren skriver - de kommer tillbaka
		 * så fort tangentbordet stängs. Ger meddelandelistan ~51 px. */
		:global(html[data-keyboard-open='true']) .chat-toolbar {
			display: none;
		}

		/* Panelen öppnas av användaren själv och får då ta plats. Det tidigare
		 * taket på 20dvh gav en skrollruta på ett par rader, där integritets-
		 * texten och länkarna inte gick att läsa i ett svep. */
		.settings-panel {
			min-height: 0;
			max-height: min(45dvh, 22rem);
			overflow-y: auto;
		}

		/* Med tangentbordet uppe gäller samtal och skrivfält först. */
		:global(html[data-keyboard-open='true']) .settings-panel {
			max-height: min(20dvh, 10rem);
		}

		.composer-row,
		.settings-footer {
			flex: 0 0 auto;
		}

		.composer-row {
			align-items: flex-end;
			padding-top: 0.25rem;
			background: hsl(var(--background));
		}

		:global(.dark) .composer-row {
			background: var(--chat-input-bg-dark);
		}

		.support-panel {
			margin-bottom: 0.45rem;
			padding: 0.62rem;
			font-size: 0.85rem;
		}

		/* Horisontell skroll i egen ruta, inte radbrytning: med tangentbordet uppe
		 * är höjden det dyra, och wrap hade gjort raden två-tre gånger så hög.
		 *
		 * scroll-snap är tillagt för att raden aldrig ska stanna mitt i ett chip.
		 * Utan den kunde första chipet ligga avskuret mitt i ett ord vid
		 * vänsterkanten, vilket såg ut som att innehållet var klippt i stället för
		 * skrollbart. Raden skrollar i sin egen container - dokumentet får aldrig
		 * någon horisontell overflow. */
		.chips-row {
			flex-wrap: nowrap;
			overflow-x: auto;
			overscroll-behavior-x: contain;
			scroll-snap-type: x proximity;
			-webkit-overflow-scrolling: touch;
			padding-bottom: 0.1rem;
			scrollbar-width: none;
			/* Tonar ut högerkanten så att ett förslag som fortsätter utanför
			 * skärmen läses som "det finns mer", inte som avklippt text. */
			padding-right: 1.5rem;
			mask-image: linear-gradient(to right, #000 calc(100% - 1.75rem), transparent);
		}

		.chips-row::-webkit-scrollbar {
			display: none;
		}

		.starter-chip {
			flex: 0 0 auto;
			max-width: none;
			scroll-snap-align: start;
			min-height: 2.25rem;
			padding: 0.36rem 0.75rem;
			font-size: 0.82rem;
			white-space: nowrap;
		}

		.settings-footer {
			margin-top: 0.1rem;
		}

		/* 44 px träffyta på pekskärm. */
		.settings-toggle {
			min-height: 2.75rem;
		}
	}

	@media (max-width: 340px) {

		.composer-row {
			gap: 0.4rem;
		}

		.composer-row textarea {
			padding-inline: 0.75rem;
		}

		.send-button {
			padding-inline: 0.85rem;
		}
	}
</style>
