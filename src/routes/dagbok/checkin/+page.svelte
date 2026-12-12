<script lang="ts">
	import { helpfulTags, readHelpfulTags } from '$lib/diary-helpful';
	import { HELPFUL_REMINDER_LABELS, HELPFUL_REMINDER_OPTIONS, type HelpfulReminder } from '$lib/progress-helpful-reminders';
	import SEO from '$lib/components/SEO.svelte';
	import { browser, dev } from '$app/environment';
	import { afterNavigate, beforeNavigate, goto, replaceState } from '$app/navigation';
	import { PROGRESS_PATH, progressReturnHref } from '$lib/progress-url';
	import { getContext, onDestroy, onMount, tick } from 'svelte';
	import { DIARY_LEAVE_CONTEXT, type DiaryLeaveContext } from '$lib/diary-leave-context';
	import { page } from '$app/stores';
	import {
		countWords,
		trackDiaryEntryCreated,
		trackDiaryEntryDeleted,
		trackDiaryEntryUpdated,
		trackDiaryPageOpenedFromHoroscope,
		trackSignupCompleted
	} from '$lib/analytics';
	import ConsentGate from '$lib/components/ConsentGate.svelte';
	import { DAILY_QUESTION_CONSENT_COPY } from '$lib/daily-question-consent-copy';
	import MilestoneToast from '$lib/components/MilestoneToast.svelte';
	import PortalSubnav from '$lib/components/PortalSubnav.svelte';
	import DiaryCalendar from '$lib/components/DiaryCalendar.svelte';
	import LocalEntriesImportPrompt from '$lib/components/LocalEntriesImportPrompt.svelte';
	import { confirmLocalTextSaved, type LocalDiaryEntry } from '$lib/diary-local-history';
	import VideoRecorder from '$lib/components/VideoRecorder.svelte';
	import { renderDiaryMarkdown } from '$lib/markdown';
	import { scrollIntoViewWithMotionPreference } from '$lib/scroll';
	import {
		clearDiaryDraft,
		consumeDiaryCheckinPrefill,
		consumeDiaryPromptHandoff,
		readDiaryDraft
	} from '$lib/diary-draft';
	import {
		awardMilestone,
		consumePendingMilestone,
		getEarnedMilestonesStorageKey,
		getMilestoneStorageKey,
		hasEarnedMilestone,
		hasSeenMilestone,
		loadEarnedMilestones,
		markMilestoneSeen,
		type MilestoneId
	} from '$lib/milestone-state';
	import {
		SENSITIVE_CONSENT_HEADER,
		SENSITIVE_CONSENT_VERSION,
		grantSensitiveConsent,
		hasSensitiveConsent,
		type HealthConsentRecord
	} from '$lib/consent';
	import { supabase } from '$lib/supabase';
	import {
		DIARY_ENTRY_PAGE_SIZE,
		DIARY_LIST_REFRESH_NOTICE,
		LOCAL_IMPORT_LIST_REFRESH_NOTICE,
		loadDiaryEntriesPage,
		notifyDiaryEntriesChanged,
		pageAfterLoadingMore,
		refreshAfterConfirmedChange,
		type DiaryEntry
	} from '$lib/state/diary';
	import { recordSuccessfulReflectionSave } from '$lib/diary-events';
	import { RECURRING_THEME_TIMING_COPY } from '$lib/progress-recurring-themes';
	import {
		LINKED_ENTRY_MISSING_MESSAGE,
		diaryEntryElementId,
		linkedEntryPlacement,
		pageForEntry
	} from '$lib/diary-entry-link';
	import {
		LOAD_RETRY_LABEL,
		NOTES_LOAD_ERROR_MESSAGE,
		NOTES_LOADING_MESSAGE,
		initialLoadState,
		loadStateAfterClientFetch,
		type LoadState,
		type LoadStatus
	} from '$lib/load-state';
	import type { Session, User } from '@supabase/supabase-js';

	type PageData = {
		entries?: DiaryEntry[];
		hasMoreEntries?: boolean;
		entriesStatus?: LoadStatus;
		session?: Session | null;
	};

	type DailyQuestionPayload = {
		id?: string | null;
		question?: string | null;
		date?: string | null;
		safety?: boolean;
		/** Sant när servern saknar sparad fråga för idag och generering krävs. */
		needsGeneration?: boolean;
		code?: string;
		error?: string;
	};

	type ActiveMilestoneToast = {
		id: MilestoneId;
		title: string;
		text: string;
	};

	const firstDiaryEntryMilestoneRecord = {
		id: 'first-diary-entry-v4',
		title: 'Första ordet',
		description:
			'Du lät något få en plats utanför huvudet. Det kan vara litet och ändå betyda mycket.',
		category: 'diary'
	};

	const firstDiaryEntryMilestone: ActiveMilestoneToast = {
		id: 'first_diary_entry',
		title: firstDiaryEntryMilestoneRecord.title,
		text: firstDiaryEntryMilestoneRecord.description
	};

	const DIARY_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
	const DIARY_IMAGE_UPLOAD_TARGET_BYTES = Math.floor(DIARY_IMAGE_MAX_BYTES * 0.9);
	const DIARY_IMAGE_ALLOWED_TYPES = new Set([
		'image/jpeg',
		'image/pjpeg',
		'image/png',
		'image/webp',
		'image/gif',
		'image/heic',
		'image/heif'
	]);
	const DIARY_IMAGE_MAX_DIMENSIONS = [1600, 1400, 1200, 1000, 850];
	const DIARY_IMAGE_COMPRESSION_QUALITIES = [0.82, 0.74, 0.66, 0.58, 0.5, 0.42];
	const DIARY_IMAGE_COMPRESSED_TYPE = 'image/jpeg';
	const fallbackDailyQuestion = 'Vad behöver få lite mer plats hos dig idag?';
	const entriesPerPage = 10;

	let { data } = $props<{ data: PageData }>();

	let entries = $state<DiaryEntry[]>([]);
	// Skiljer "inga inlägg" från "kunde inte hämta". Tomt läge visas bara i 'ready'.
	let entriesState = $state<LoadState>('loading');
	// Räknar lyckade hämtningar, så att ett fel från en äldre, långsam hämtning
	// inte kan ta tillbaka en lista som en nyare hämtning redan visat.
	let successfulEntryLoads = 0;
	let loading = $state(false);
	let loadingMoreEntries = $state(false);
	let hasMoreEntries = $state(false);
	let sessionUser = $state<User | null>(null);
	let isLoggedIn = $derived(Boolean(sessionUser));
	let loadError = $state('');
	let draftText = $state('');
	let draftPromptQuestion = $state('');
	let draftDailyQuestionId = $state<string | null>(null);
	let dailyQuestion = $state('');
	let dailyQuestionId = $state<string | null>(null);
	let dailyQuestionSafety = $state(false);
	let dailyQuestionLoading = $state(false);
	let dailyQuestionError = $state('');
	// Sant när servern inte har någon sparad fråga för idag. Då krävs ett aktivt
	// val innan dagbokskontext skickas till Anthropic.
	let dailyQuestionNeedsGeneration = $state(false);
	// Samtycket för dagens fråga är eget och läses serverägt. Null = inte hämtat än.
	let dailyQuestionConsent = $state<boolean | null>(null);
	// Sant när användaren klickat men saknar samtycke: då visas grinden i stället.
	let showDailyQuestionConsentGate = $state(false);
	let draftHelpful = $state<HelpfulReminder[]>([]);
	let draftMood = $state('');
	let draftMoodPreview = $state(5);
	let draftError = $state('');
	let draftSuccess = $state('');
	// Sparat men listan kunde inte laddas om. Skiljs från draftError, som bara
	// får betyda att själva sparandet misslyckades.
	let draftListNotice = $state('');
	let savingDraft = $state(false);
	let hasDraftToResume = $derived(draftText.trim().length > 0);
	let hasPromptQuestion = $derived(draftPromptQuestion.trim().length > 0);
	let dailyQuestionPanelQuestion = $derived(
		draftPromptQuestion || dailyQuestion || fallbackDailyQuestion
	);
	let dailyQuestionCtaLabel = $derived(draftPromptQuestion ? 'Fortsätt svara' : 'Svara i dagboken');
	let hasSavedEntries = $derived(entries.length > 0);
	let showWriteEditor = $state(false);
	let draftTextarea = $state<HTMLTextAreaElement | null>(null);
	let writeEditorOpener: HTMLElement | null = null;
	let leaveDialog: HTMLDialogElement;
	let stayButton: HTMLButtonElement;
	let leaveAction: (() => void) | undefined;
	let leaveFocus: HTMLElement | null = null;
	const diaryLeave = getContext<DiaryLeaveContext | undefined>(DIARY_LEAVE_CONTEXT);
	const editorLocked = $derived(savingDraft || Boolean(diaryLeave?.logoutPending));
	const unconfirmedSaveNotice =
		'Vi kunde inte bekräfta om inlägget sparades. Texten finns kvar här. Kontrollera dagboken i en annan flik innan du sparar igen.';
	let writeEditorPanel = $state<HTMLElement | null>(null);
	let hasHealthDataConsent = $state(false);
	let currentPage = $state(1);

	// Filtrerade inlägg baserat på valt kalenderdatum
	let filteredEntries = $derived.by(() => {
		if (!calendarFilterDate) return entries;
		return entries.filter((entry) => {
			if (!entry.created_at) return false;
			const d = new Date(entry.created_at);
			if (Number.isNaN(d.getTime())) return false;
			const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
			return key === calendarFilterDate;
		});
	});
	let totalEntries = $derived(filteredEntries.length);
	let totalPages = $derived(Math.ceil(totalEntries / entriesPerPage));
	let startIndex = $derived((currentPage - 1) * entriesPerPage);
	let endIndex = $derived(Math.min(startIndex + entriesPerPage, totalEntries));
	let paginatedEntries = $derived(filteredEntries.slice(startIndex, endIndex));
	// Kalenderfilter: YYYY-MM-DD eller null för att visa alla inlägg
	let calendarFilterDate = $state<string | null>(null);

	// Bilduppladdning för nytt inlägg
	let draftImageUrl = $state<string | null>(null);
	let draftImagePreviewUrl = $state<string | null>(null);
	let uploadingImage = $state(false);
	let uploadImageError = $state('');
	let draftImageUploadId = 0;

	// Videoinspelning för nytt inlägg.
	// Den inspelade videon hålls i minnet (blob) och laddas upp först när inlägget
	// sparas — på så vis blir inga föräldralösa filer kvar om användaren lämnar sidan.
	let showVideoRecorder = $state(false);
	let draftVideoBlob = $state<Blob | null>(null);
	const hasUnsavedDraft = $derived(showWriteEditor && Boolean(
		draftText || draftMood || draftHelpful.length || draftImagePreviewUrl || draftImageUrl || showVideoRecorder || draftVideoBlob
	));
	let uploadingVideo = $state(false);
	let uploadVideoError = $state('');
	// Signerade videolänkar per inlägg-id (laddas vid expand)
	let videoSignedUrls = $state<Record<string, string>>({});
	let loadingVideoUrls = $state<Record<string, boolean>>({});

	let editingEntryId = $state('');
	let editingText = $state('');
	let editingMood = $state('');
	let editingMoodPreview = $state(5);
	let savingEditId = $state('');
	let editError = $state('');
	let confirmingDeleteEntryId = $state('');
	let deletingEntryId = $state('');
	let deleteErrorEntryId = $state('');
	let deleteErrorMessage = $state('');
	let canRenderMarkdown = $state(false);
	let expandedEntryId = $state('');
	// Anteckningen en länk från Framsteg pekar ut. Den öppnas i listan när den
	// finns där, annars visas den för sig överst.
	let linkedEntry = $derived(data.linkedEntry ?? { status: 'none' as const });
	// Tas den länkade anteckningen bort här ska den inte dyka upp igen överst.
	let linkedEntryRemoved = $state(false);
	let linkedPlacement = $derived(
		linkedEntryRemoved ? 'none' : linkedEntryPlacement(linkedEntry, entries)
	);
	let linkedEntryFocused = false;

	function isLinkedEntry(entryId: string): boolean {
		return linkedEntry.status === 'found' && linkedEntry.entry.id === entryId;
	}
	let activeMilestoneToast = $state<ActiveMilestoneToast | null>(null);

	$effect(() => {
		entries = data.entries ?? [];
		hasMoreEntries = data.hasMoreEntries ?? false;
		sessionUser = data.session?.user ?? null;
		// Serverfel: klienten försöker igen i initializeDiary och visar laddning
		// under tiden, aldrig tomt läge.
		entriesState = initialLoadState(data.entriesStatus);
	});

	function formatDate(value: string | null): string {
		if (!value) return 'Okänt datum';
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return 'Okänt datum';
		return date.toLocaleDateString('sv-SE', {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});
	}

	function plainDiaryText(value: string | null | undefined): string {
		return (value ?? '')
			.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
			.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
			.replace(/[`*_>#-]/g, ' ')
			.replace(/\s+/g, ' ')
			.trim();
	}

	function escapeRegExp(value: string): string {
		return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	function getEntryPromptQuestion(entry: DiaryEntry): string {
		return entry.prompt_question?.trim() ?? '';
	}

	function getEntryDisplayContent(entry: DiaryEntry): string {
		const content = entry.content.trim();
		const promptQuestion = getEntryPromptQuestion(entry);
		if (!content || !promptQuestion) return content;

		const escapedPrompt = escapeRegExp(promptQuestion);
		const prefixedPromptPattern = new RegExp(
			`^(?:Dagens fråga:\\s*)?${escapedPrompt}\\s*(?:\\r?\\n){0,2}`,
			'i'
		);

		return content.replace(prefixedPromptPattern, '').trimStart();
	}

	function getEntryTitle(entry: DiaryEntry): string {
		const firstLine = getEntryDisplayContent(entry)
			.split(/\r?\n/)
			.map((line) => plainDiaryText(line))
			.find(Boolean);
		if (!firstLine) return 'Dagboksinlägg';
		return firstLine.length > 72 ? `${firstLine.slice(0, 69).trim()}...` : firstLine;
	}

	function getEntryExcerpt(entry: DiaryEntry): string {
		const text = plainDiaryText(getEntryDisplayContent(entry));
		if (!text) return 'Inget textinnehåll ännu.';
		return text.length > 180 ? `${text.slice(0, 177).trim()}...` : text;
	}

	/** Öppnar den länkade anteckningen i listan och skrollar dit, en gång. */
	async function focusLinkedEntry() {
		if (linkedEntryFocused || linkedEntry.status !== 'found') return;
		linkedEntryFocused = true;
		const entryId = linkedEntry.entry.id;
		const targetPage = pageForEntry(entries, entryId, entriesPerPage);
		if (targetPage === null) {
			// Visas för sig överst i stället.
			await tick();
			const separate = document.getElementById('lankad-anteckning');
			if (separate) scrollIntoViewWithMotionPreference(separate, { block: 'start' });
			return;
		}
		calendarFilterDate = null;
		currentPage = targetPage;
		expandedEntryId = entryId;
		await tick();
		const element = document.getElementById(diaryEntryElementId(entryId));
		if (element) scrollIntoViewWithMotionPreference(element, { block: 'start' });
	}

	function toggleEntryExpanded(entryId: string) {
		expandedEntryId = expandedEntryId === entryId ? '' : entryId;
	}

	function parseMoodValue(value: string | null): number | null {
		if (!value) return null;
		const numeric = Number(value);
		if (!Number.isFinite(numeric)) return null;
		if (numeric < 1 || numeric > 10) return null;
		return Math.round(numeric);
	}

	function moodLabel(value: number) {
		if (value <= 2) return 'Väldigt tungt';
		if (value <= 4) return 'Tungt';
		if (value <= 6) return 'Mitt emellan';
		if (value <= 8) return 'Lite lättare';
		return 'Mer stabilt';
	}

	function handleMoodInput(event: Event) {
		if (editorLocked) return;
		const value = Number((event.currentTarget as HTMLInputElement).value);
		if (!Number.isFinite(value)) return;
		draftMoodPreview = value;
		draftMood = String(value);
	}

	function clearMoodSelection() {
		draftMood = '';
		draftMoodPreview = 5;
	}

	function logMilestoneDebug(details: {
		milestoneKey?: string;
		alreadyShown?: boolean;
		previousCount: number | null;
		savedEntryId?: string | null;
		toastTriggered?: boolean;
		shouldShowMilestone?: boolean;
		reason?: string;
		source: string;
	}) {
		if (!dev) return;
		console.info('[MittPsyke milestone]', details);
	}

	function getMilestoneUserId() {
		return sessionUser?.id ?? null;
	}

	function awardFirstDiaryEntryMilestone(userId: string | null | undefined = getMilestoneUserId()) {
		return awardMilestone(firstDiaryEntryMilestoneRecord, userId);
	}

	function showMilestoneOnce(
		milestone: ActiveMilestoneToast,
		userId: string | null | undefined,
		context: { previousCount: number | null; savedEntryId?: string | null; source: string }
	) {
		const milestoneKey = getMilestoneStorageKey(milestone.id, userId);

		if (!userId) {
			logMilestoneDebug({
				...context,
				milestoneKey,
				alreadyShown: false,
				toastTriggered: false,
				reason: 'no user/browser'
			});
			return;
		}

		const alreadyShown = hasSeenMilestone(milestone.id, userId);
		if (alreadyShown) {
			logMilestoneDebug({
				...context,
				milestoneKey,
				alreadyShown,
				toastTriggered: false,
				reason: 'already shown'
			});
			return;
		}

		activeMilestoneToast = milestone;
		if (milestone.id === 'first_diary_entry') {
			awardFirstDiaryEntryMilestone(userId);
		}
		markMilestoneSeen(milestone.id, userId);
		logMilestoneDebug({
			...context,
			milestoneKey,
			alreadyShown,
			toastTriggered: true
		});
	}

	function recordManualDiaryMilestone(userId: string | null | undefined, savedEntryId?: string | null) {
		const milestoneKey = getMilestoneStorageKey(firstDiaryEntryMilestone.id, userId);
		const earnedMilestonesKey = getEarnedMilestonesStorageKey(userId);

		if (dev) {
			console.debug('[milestone] manual diary save success');
			console.debug('[milestone] key', milestoneKey);
			console.debug('[milestone] userId', userId ?? 'guest');
		}

		if (!browser) {
			if (dev) {
				console.debug('[milestone] alreadyShown', false);
				console.debug('[milestone] toast triggered', false, 'reason', 'no user/browser');
			}
			return;
		}

		const alreadyShown = hasSeenMilestone(firstDiaryEntryMilestone.id, userId);
		if (dev) {
			console.debug('[milestone] alreadyShown', alreadyShown);
		}

		if (alreadyShown) {
			if (!hasEarnedMilestone(firstDiaryEntryMilestoneRecord.id, userId)) {
				if (dev) {
					console.debug('[milestone] earned before', loadEarnedMilestones(userId));
				}
				const nextMilestones = awardFirstDiaryEntryMilestone(userId);
				if (dev) {
					console.debug('[milestone] earned after', nextMilestones);
					console.debug('[milestone] localStorage raw', window.localStorage.getItem(earnedMilestonesKey));
				}
			}
			if (dev) {
				console.debug('[milestone] toast triggered', false, 'reason', 'already shown');
			}
			return;
		}

		if (dev) {
			console.debug('[milestone] silent milestone branch reached');
			console.debug('[milestone] earned before', loadEarnedMilestones(userId));
		}
		const nextMilestones = awardFirstDiaryEntryMilestone(userId);
		if (dev) {
			console.debug('[milestone] earned after', nextMilestones);
			console.debug('[milestone] localStorage raw', window.localStorage.getItem(earnedMilestonesKey));
		}
		// Milstolpen finns kvar i dagbokens historik, men sparbekräftelsen är den
		// huvudsakliga återkopplingen efter en manuell sparning. En samtidig toast
		// skulle konkurrera med den lugna överlämningen till Framsteg.
		markMilestoneSeen(firstDiaryEntryMilestone.id, userId);
		logMilestoneDebug({
			milestoneKey,
			alreadyShown,
			previousCount: null,
			savedEntryId,
			toastTriggered: false,
			reason: 'save confirmation is primary',
			source: 'manual diary save success'
		});
	}

	// Monteras om när en lokal text sparats via skrivfältet, så att importrutan
	// läser om den lokala historiken och inte erbjuder samma text igen.
	let localImportKey = $state(0);
	let localImportListNotice = $state('');
	// Medan en import pågår kan skrivfältet inte spara, och tvärtom. Annars kunde
	// samma återställda text sparas två gånger samtidigt.
	let localImporting = $state(false);

	// Lokala inlägg som just sparats till kontot från importrutan. Listan
	// hämtas om, och om samma text låg kvar som utkast i skrivfältet töms det,
	// så att den inte kan sparas en gång till. Importen är redan bekräftad, så
	// ett fel vid omladdningen visas bara som ett besked om listan.
	async function handleLocalEntriesImported(imported: LocalDiaryEntry[]) {
		const importedTexts = new Set(imported.map((item) => item.text.trim()));
		if (importedTexts.has(draftText.trim())) draftText = '';
		localImportListNotice = '';
		const listRefreshed = await refreshAfterConfirmedChange(() =>
			loadEntries({ force: true, limit: Math.max(entries.length, DIARY_ENTRY_PAGE_SIZE) })
		);
		if (!listRefreshed) localImportListNotice = LOCAL_IMPORT_LIST_REFRESH_NOTICE;
		notifyDiaryEntriesChanged();
	}

	async function loadEntries(options: { force?: boolean; limit?: number } = {}) {
		const { data } = await supabase.auth.getSession();
		const userId = data.session?.user?.id;
		if (!userId) {
			entries = [];
			hasMoreEntries = false;
			return;
		}

		const page = await loadDiaryEntriesPage(userId, options);
		entries = page.entries;
		hasMoreEntries = page.hasMore;
		successfulEntryLoads += 1;
		// En lyckad hämtning, oavsett varifrån (sparande, ändring, nytt försök),
		// ger en lista som stämmer. Ett tidigare fel får inte dölja den.
		entriesState = 'ready';
	}

	async function loadMoreEntries() {
		if (loadingMoreEntries || !hasMoreEntries) return;

		loadingMoreEntries = true;
		loadError = '';
		const previousCount = entries.length;

		try {
			await loadEntries({
				force: true,
				limit: previousCount + DIARY_ENTRY_PAGE_SIZE
			});
			currentPage = pageAfterLoadingMore(previousCount, entries.length, entriesPerPage, currentPage);
		} catch (error) {
			console.error('Dagbok: kunde inte hämta fler inlägg', error);
			loadError = 'Kunde inte hämta fler inlägg just nu. Försök igen om en liten stund.';
		} finally {
			loadingMoreEntries = false;
		}
	}

	/** Ny hämtning efter ett fel. Listan visas först när hämtningen faktiskt lyckats. */
	async function retryLoadEntries() {
		entriesState = 'loading';
		const loadsBefore = successfulEntryLoads;
		try {
			await loadEntries({ force: true });
			entriesState = loadStateAfterClientFetch('loading', true);
		} catch (error) {
			console.error('Dagbok: kunde inte hämta inlägg', error);
			entriesState = loadStateAfterClientFetch(
				'loading',
				false,
				successfulEntryLoads !== loadsBefore
			);
		}
	}

	function goToPreviousEntriesPage() {
		if (currentPage > 1) currentPage -= 1;
	}

	function goToNextEntriesPage() {
		if (currentPage < totalPages) currentPage += 1;
	}

	function openEditMode(entry: DiaryEntry) {
		confirmingDeleteEntryId = '';
		deleteErrorEntryId = '';
		deleteErrorMessage = '';
		editingEntryId = entry.id;
		editingText = entry.content;
		editingMood = entry.mood ?? '';
		editingMoodPreview = parseMoodValue(entry.mood) ?? 5;
		editError = '';
	}

	function closeEditMode() {
		if (savingEditId) return;
		editingEntryId = '';
		editingText = '';
		editingMood = '';
		editError = '';
	}

	async function saveEdit(entry: DiaryEntry) {
		if (savingEditId || !editingText.trim()) return;
		editError = '';
		savingEditId = entry.id;

		try {
			const { data } = await supabase.auth.getSession();
			const session = data.session;

			if (!session?.access_token) {
				editError = 'Logga in för att spara ändringar.';
				return;
			}

			const response = await fetch('/api/diary/update', {
				method: 'PUT',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${session.access_token}`
				},
				body: JSON.stringify({
					id: entry.id,
					text: editingText.trim(),
					mood: editingMood || null,
					tags: entry.tags
				})
			});

			const payload = await response.json().catch(() => null);
			if (!response.ok || !payload?.success) {
				editError = payload?.error ?? 'Kunde inte spara ändringen just nu.';
				return;
			}

			entries = entries.map((e) =>
				e.id === entry.id
					? { ...e, content: editingText.trim(), mood: editingMood || null }
					: e
			);
			trackDiaryEntryUpdated();
			editingEntryId = '';
			editingText = '';
			editingMood = '';
			// Ändringen är sparad och syns redan i listan ovan. Ett fel vid
			// omladdningen får inte visas som att ändringen misslyckades.
			await refreshAfterConfirmedChange(() =>
				loadEntries({ force: true, limit: Math.max(entries.length, DIARY_ENTRY_PAGE_SIZE) })
			);
		} catch (error) {
			editError = error instanceof Error ? error.message : 'Kunde inte spara ändringen just nu.';
		} finally {
			savingEditId = '';
		}
	}

	function openDeleteConfirmation(entryId: string) {
		if (deletingEntryId) return;
		confirmingDeleteEntryId = entryId;
		editingEntryId = '';
		deleteErrorEntryId = '';
		deleteErrorMessage = '';
	}

	function closeDeleteConfirmation() {
		if (deletingEntryId) return;
		confirmingDeleteEntryId = '';
		deleteErrorEntryId = '';
		deleteErrorMessage = '';
	}

	async function deleteEntry(entry: DiaryEntry) {
		if (deletingEntryId) return;
		deletingEntryId = entry.id;

		try {
			const { data } = await supabase.auth.getSession();
			const session = data.session;

			if (!session?.access_token) {
				deleteErrorEntryId = entry.id;
				deleteErrorMessage = 'Logga in för att ta bort inlägget.';
				return;
			}

			const response = await fetch('/api/diary/delete', {
				method: 'DELETE',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${session.access_token}`
				},
				body: JSON.stringify({ id: entry.id })
			});

			const payload = await response.json().catch(() => null);

			if (!response.ok || !payload?.success) {
				if (response.status === 404) {
					entries = entries.filter((e) => e.id !== entry.id);
					if (isLinkedEntry(entry.id)) linkedEntryRemoved = true;
					confirmingDeleteEntryId = '';
					await refreshAfterConfirmedChange(() =>
						loadEntries({ force: true, limit: Math.max(entries.length, DIARY_ENTRY_PAGE_SIZE) })
					);
					return;
				}
				deleteErrorEntryId = entry.id;
				deleteErrorMessage = payload?.error ?? 'Kunde inte ta bort inlägget just nu.';
				return;
			}

			entries = entries.filter((e) => e.id !== entry.id);
			if (isLinkedEntry(entry.id)) linkedEntryRemoved = true;
			trackDiaryEntryDeleted();
			confirmingDeleteEntryId = '';
			// Borttagningen är bekräftad och inlägget redan borta ur listan.
			await refreshAfterConfirmedChange(() =>
				loadEntries({ force: true, limit: Math.max(entries.length, DIARY_ENTRY_PAGE_SIZE) })
			);
		} catch (error) {
			deleteErrorEntryId = entry.id;
			deleteErrorMessage =
				error instanceof Error ? error.message : 'Kunde inte ta bort inlägget just nu.';
		} finally {
			deletingEntryId = '';
		}
	}

	function setDraftImagePreview(file: File) {
		if (draftImagePreviewUrl) {
			URL.revokeObjectURL(draftImagePreviewUrl);
		}
		draftImagePreviewUrl = URL.createObjectURL(file);
	}

	function getCompressedImageName(filename: string) {
		const baseName = filename.replace(/\.[^.]*$/, '') || 'dagboksbild';
		return `${baseName}.jpg`;
	}

	function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
		return new Promise<Blob | null>((resolve) => {
			canvas.toBlob((blob) => resolve(blob), type, quality);
		});
	}

	function getScaledImageSize(width: number, height: number, maxDimension: number) {
		const scale = Math.min(1, maxDimension / Math.max(width, height));
		return {
			width: Math.max(1, Math.round(width * scale)),
			height: Math.max(1, Math.round(height * scale))
		};
	}

	function createCompressedDiaryImageFile(file: File, blob: Blob) {
		return new File([blob], getCompressedImageName(file.name), {
			type: DIARY_IMAGE_COMPRESSED_TYPE,
			lastModified: file.lastModified
		});
	}

	function logDiaryImageUploadDebug(message: string, details?: unknown) {
		if (!dev) return;
		console.debug(`[dagbok/bilduppladdning] ${message}`, details ?? '');
	}

	async function loadImageForCompression(file: File) {
		const url = URL.createObjectURL(file);
		try {
			const image = new Image();
			image.decoding = 'async';
			const loaded = new Promise<HTMLImageElement>((resolve, reject) => {
				image.onload = () => resolve(image);
				image.onerror = () => reject(new Error('Bilden kunde inte läsas i webbläsaren.'));
			});
			image.src = url;
			return await loaded;
		} finally {
			URL.revokeObjectURL(url);
		}
	}

	async function compressDiaryImage(file: File) {
		const image = await loadImageForCompression(file);
		const originalWidth = image.naturalWidth || image.width;
		const originalHeight = image.naturalHeight || image.height;

		if (!originalWidth || !originalHeight) {
			throw new Error('Bilden kunde inte läsas i webbläsaren.');
		}

		const canvas = document.createElement('canvas');
		const context = canvas.getContext('2d');

		if (!context) {
			throw new Error('Bilden kunde inte förberedas i webbläsaren.');
		}

		let smallestFile: File | null = null;
		for (const maxDimension of DIARY_IMAGE_MAX_DIMENSIONS) {
			const { width, height } = getScaledImageSize(originalWidth, originalHeight, maxDimension);
			canvas.width = width;
			canvas.height = height;
			context.drawImage(image, 0, 0, width, height);

			for (const quality of DIARY_IMAGE_COMPRESSION_QUALITIES) {
				const blob = await canvasToBlob(canvas, DIARY_IMAGE_COMPRESSED_TYPE, quality);
				if (!blob) continue;

				const compressedFile = createCompressedDiaryImageFile(file, blob);

				if (!smallestFile || compressedFile.size < smallestFile.size) {
					smallestFile = compressedFile;
				}

				if (compressedFile.size <= DIARY_IMAGE_UPLOAD_TARGET_BYTES) {
					return compressedFile;
				}
			}
		}

		return smallestFile ?? file;
	}

	// Hanterar val av bild — visar lokal förhandsvisning och skickar till /api/diary/upload
	async function handleImageSelect(event: Event) {
		if (editorLocked) return;
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0] ?? null;
		if (!file) return;

		// Klientvalidering innan nätverksanrop
		if (!DIARY_IMAGE_ALLOWED_TYPES.has(file.type)) {
			uploadImageError = 'Endast JPEG, PNG, WebP, GIF, HEIC och HEIF stöds.';
			input.value = '';
			return;
		}

		uploadImageError = '';
		draftImageUrl = null;
		uploadingImage = true;
		const uploadId = ++draftImageUploadId;
		let imagePrepared = false;

		try {
			const imageFile = await compressDiaryImage(file);
			if (uploadId !== draftImageUploadId) return;

			if (imageFile.size > DIARY_IMAGE_MAX_BYTES) {
				uploadImageError =
					'Bilden blev fortfarande för stor efter komprimering. Prova att välja en mindre bild eller beskära den först.';
				clearDraftImage({ clearError: false });
				return;
			}

			setDraftImagePreview(imageFile);
			imagePrepared = true;

			const { data: sessionData } = await supabase.auth.getSession();
			const token = sessionData.session?.access_token;
			if (!token) {
				uploadImageError = 'Logga in för att ladda upp bilder.';
				clearDraftImage({ clearError: false });
				return;
			}

			const formData = new FormData();
			formData.append('file', imageFile);

			const uploadHeaders = new Headers();
			uploadHeaders.set('Authorization', `Bearer ${token}`);

			const res = await fetch('/api/diary/upload', {
				method: 'POST',
				headers: uploadHeaders,
				body: formData
			});

			const payload = await res.json().catch(() => ({})) as { url?: string; error?: string };

			if (!res.ok) {
				if (uploadId !== draftImageUploadId) return;
				const msg = payload.error ?? `Uppladdning misslyckades (HTTP ${res.status}).`;
				logDiaryImageUploadDebug('Fel från server vid uppladdning.', {
					status: res.status,
					error: msg
				});
				uploadImageError = msg;
				clearDraftImage({ clearError: false });
				return;
			}

			if (uploadId !== draftImageUploadId) return;
			draftImageUrl = payload.url ?? null;
			if (!draftImageUrl) {
				uploadImageError = 'Uppladdningen saknade bildlänk.';
				clearDraftImage({ clearError: false });
			}
		} catch (err) {
			if (uploadId !== draftImageUploadId) return;
			const msg = err instanceof Error ? err.message : 'Okänt fel vid bilduppladdning.';
			logDiaryImageUploadDebug('Bilden kunde inte förberedas eller laddas upp.', {
				error: msg,
				fileType: file.type,
				fileSize: file.size
			});
			uploadImageError = imagePrepared
				? 'Nätverksfel – kunde inte nå servern.'
				: 'Bilden kunde inte förberedas i webbläsaren. Prova en annan JPEG-, PNG-, WebP-, GIF-, HEIC- eller HEIF-bild.';
			clearDraftImage({ clearError: false });
		} finally {
			if (uploadId === draftImageUploadId) {
				uploadingImage = false;
			}
			input.value = '';
		}
	}

	function clearDraftImage(options: { clearError?: boolean } = {}) {
		draftImageUploadId += 1;
		uploadingImage = false;
		if (draftImagePreviewUrl) {
			URL.revokeObjectURL(draftImagePreviewUrl);
		}
		draftImagePreviewUrl = null;
		draftImageUrl = null;
		if (options.clearError ?? true) {
			uploadImageError = '';
		}
	}

	function clearVideoState() {
		draftVideoBlob = null;
		uploadVideoError = '';
		uploadingVideo = false;
		showVideoRecorder = false;
	}

	function clearDraftVideo() {
		clearVideoState();
	}

	// Anropas när användaren klickar "Spela in igen" i inspelaren
	function handleVideoReset() {
		if (editorLocked) return;
		draftVideoBlob = null;
		uploadVideoError = '';
	}

	// Inspelaren skickar den färdiga videon hit — vi sparar bara blobben i minnet.
	// Själva uppladdningen sker i uploadDraftVideo() när inlägget sparas.
	function handleVideoRecorded(blob: Blob) {
		if (editorLocked) return;
		uploadVideoError = '';
		draftVideoBlob = blob;
	}

	// Laddar upp den inspelade videon och returnerar storage-sökvägen.
	// Kastar vid fel så att anroparen kan avbryta sparandet.
	async function uploadDraftVideo(userId: string, video: Blob): Promise<string> {
		const ext = video.type.includes('mp4') ? 'mp4' : 'webm';
		const path = `${userId}/${crypto.randomUUID()}.${ext}`;
		const { error } = await supabase.storage
			.from('diary-videos')
			.upload(path, video, { contentType: video.type });
		if (error) throw error;
		return path;
	}

	async function loadVideoUrl(entryId: string, videoPath: string) {
		if (videoSignedUrls[entryId]) return;
		loadingVideoUrls = { ...loadingVideoUrls, [entryId]: true };
		try {
			const { data } = await supabase.storage
				.from('diary-videos')
				.createSignedUrl(videoPath, 3600);
			if (data?.signedUrl) {
				videoSignedUrls = { ...videoSignedUrls, [entryId]: data.signedUrl };
			}
		} catch {
			// ignorera fel vid signering
		} finally {
			loadingVideoUrls = { ...loadingVideoUrls, [entryId]: false };
		}
	}

	// Listan finns först efter laddning och eventuellt samtycke.
	function focusRecentEntries(heading: HTMLElement) {
		if (window.location.hash !== '#senaste-inlagg') return;
		heading.focus({ preventScroll: true });
		heading.scrollIntoView({ block: 'start', behavior: 'instant' });
	}

	// Kallas från DiaryCalendar när användaren klickar ett datum
	function handleCalendarDaySelect(dateKey: string | null) {
		calendarFilterDate = dateKey;
		currentPage = 1;
		if (dateKey && typeof document !== 'undefined') {
			const latestEntries = document.getElementById('senaste-inlagg');
			if (latestEntries) scrollIntoViewWithMotionPreference(latestEntries, { block: 'start' });
		}
	}

	async function persistUserConsent(consent: HealthConsentRecord) {
		const {
			data: { session }
		} = await supabase.auth.getSession();

		if (!session) return;

		const { error } = await supabase.auth.updateUser({
			data: {
				health_data_processing_consent: consent
			}
		});

		if (!error) {
			await supabase.auth.refreshSession();
			sessionUser = (await supabase.auth.getSession()).data.session?.user ?? sessionUser;
		}
	}

	function acceptHealthConsent() {
		const consent = grantSensitiveConsent();
		hasHealthDataConsent = true;
		void persistUserConsent(consent);
	}

	async function focusWriteEditor() {
		if (typeof requestAnimationFrame === 'function') {
			await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
		}
		if (writeEditorPanel) scrollIntoViewWithMotionPreference(writeEditorPanel, { block: 'start' });
		draftTextarea?.focus({ preventScroll: true });
	}

	async function openWriteEditor() {
		if (editorLocked) return;
		if (!showWriteEditor && document.activeElement instanceof HTMLElement) {
			writeEditorOpener = document.activeElement;
		}
		showWriteEditor = true;
		await tick();
		await focusWriteEditor();
	}

	function resetDraft() {
		draftHelpful = [];
		draftText = '';
		draftPromptQuestion = '';
		draftDailyQuestionId = null;
		clearMoodSelection();
		clearDraftImage();
		clearVideoState();
	}

	function clearDraftUrl() {
		const url = new URL(location.href);
		const keys = ['prefill', 'prompt', 'daily_question_id'];
		if (!keys.some((key) => url.searchParams.has(key))) return;
		for (const key of keys) url.searchParams.delete(key);
		replaceState(url, $page.state);
	}

	function confirmLeave(leave: () => void) {
		if (leaveDialog.open) return;
		if (!hasUnsavedDraft) {
			leave();
			return;
		}
		if (savingDraft) return;
		leaveFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		leaveAction = leave;
		leaveDialog.showModal();
		stayButton.focus();
	}

	function closeLeaveDialog(discard: boolean) {
		const leave = leaveAction;
		leaveAction = undefined;
		leaveDialog.close();
		if (!discard) {
			(leaveFocus?.isConnected ? leaveFocus : draftTextarea)?.focus();
			leaveFocus = null;
			return;
		}
		leaveFocus = null;
		resetDraft();
		draftError = '';
		clearDraftUrl();
		leave?.();
	}

	function closeWriteEditor() {
		confirmLeave(async () => {
			showWriteEditor = false;
			draftError = '';
			await tick();
			writeEditorOpener?.focus();
		});
	}

	// "Tillbaka till Framsteg" leder till samma flik och period som anteckningen
	// öppnades från. Värdet sätts bara när användaren kom från Framsteg; annars
	// leder länken till Framsteg som vanligt.
	let progressBackHref = $state(PROGRESS_PATH);
	afterNavigate(({ from }) => {
		if (from?.url.pathname === PROGRESS_PATH) progressBackHref = progressReturnHref(from.url);
	});

	beforeNavigate((navigation) => {
		if (!hasUnsavedDraft) return;
		navigation.cancel();
		// SvelteKit använder webbläsarens standardvarning vid omladdning och stängning.
		if (navigation.type === 'leave' || !navigation.to || savingDraft) return;

		const { to, type, delta, willUnload } = navigation;
		if (type === 'popstate' && delta) {
			// Vänta på att SvelteKit återställer historikpositionen efter cancel().
			window.addEventListener('popstate', () => {
				confirmLeave(() => history.go(delta));
			}, { once: true });
		} else {
			confirmLeave(() => {
				if (willUnload) location.assign(to.url);
				else void goto(to.url);
			});
		}
	});

	function applyDailyQuestion(payload: DailyQuestionPayload) {
		dailyQuestionNeedsGeneration = Boolean(payload.needsGeneration);
		// Utan sparad fråga visas reservfrågan tills användaren själv hämtar dagens.
		dailyQuestion = payload.question?.trim() || '';
		dailyQuestionId = payload.id ?? null;
		dailyQuestionSafety = Boolean(payload.safety);
		dailyQuestionError = '';
	}

	async function loadDailyQuestionConsent() {
		try {
			const response = await fetch('/api/consent/diary-daily-question');
			const payload = (await response.json().catch(() => null)) as { status?: string } | null;
			dailyQuestionConsent = response.ok && payload?.status === 'granted';
		} catch {
			dailyQuestionConsent = false;
		}
	}

	/**
	 * Ger samtycket och hämtar frågan direkt. Ett lyckat godkännande ska inte
	 * kräva ett extra klick.
	 */
	async function acceptDailyQuestionConsent() {
		const response = await fetch('/api/consent/diary-daily-question', { method: 'POST' });
		if (!response.ok) throw new Error('Kunde inte spara samtycket just nu.');

		dailyQuestionConsent = true;
		showDailyQuestionConsentGate = false;
		await loadDailyQuestion(true);
	}

	/**
	 * Klickvägen. Utan giltigt samtycke visas grinden i stället för att generera -
	 * ingen dagbokskontext lämnar MittPsyke förrän användaren sagt ja.
	 */
	async function requestDailyQuestion() {
		if (dailyQuestionConsent === null) await loadDailyQuestionConsent();
		if (!dailyQuestionConsent) {
			showDailyQuestionConsentGate = true;
			return;
		}
		await loadDailyQuestion(true);
	}

	/**
	 * `generate` styr om anropet får orsaka ny AI-behandling. Vid sidladdning är
	 * det alltid false: då läser servern bara en redan sparad fråga, utan att
	 * röra dagboken eller providern.
	 */
	async function loadDailyQuestion(generate = false) {
		if (dailyQuestionLoading || (dailyQuestion && !generate)) return;
		dailyQuestionLoading = true;
		dailyQuestionError = '';

		try {
			const response = await fetch(generate ? '/api/daily-question?generate=true' : '/api/daily-question');
			const payload = (await response.json().catch(() => ({}))) as DailyQuestionPayload;
			if (response.status === 403) {
				// Saknat samtycke är inte ett fel - det är ett läge användaren kan ändra.
				dailyQuestionConsent = false;
				dailyQuestionNeedsGeneration = true;
				dailyQuestion = '';
				dailyQuestionError = '';
				return;
			}
			if (!response.ok) {
				dailyQuestionError = payload.error ?? 'Kunde inte hämta dagens fråga just nu.';
				return;
			}
			applyDailyQuestion(payload);
		} catch {
			dailyQuestionError = 'Kunde inte hämta dagens fråga just nu.';
		} finally {
			dailyQuestionLoading = false;
		}
	}

	async function answerDailyQuestion() {
		if (editorLocked) return;
		draftPromptQuestion = dailyQuestionPanelQuestion;
		draftDailyQuestionId = dailyQuestionId;
		await openWriteEditor();
	}

	async function openLatestEntries() {
		calendarFilterDate = null;
		currentPage = 1;
		await tick();
		if (typeof document !== 'undefined') {
			const latestEntries = document.getElementById('senaste-inlagg');
			if (latestEntries) scrollIntoViewWithMotionPreference(latestEntries, { block: 'start' });
		}
	}

	async function saveDraftToDiary() {
		if (!draftText.trim() || editorLocked || localImporting) return;
		if (showVideoRecorder && !draftVideoBlob) return;
		draftError = '';
		draftSuccess = '';
		draftListNotice = '';
		if (!hasHealthDataConsent) {
			draftError = 'Du behöver samtycka innan du kan spara i dagboken.';
			return;
		}
		if (uploadingImage) {
			draftError = 'Vänta tills bilden har laddats upp innan du sparar.';
			return;
		}
		savingDraft = true;
		if (document.activeElement === draftTextarea) draftTextarea?.blur();
		const submitted = {
			text: draftText,
			mood: draftMood,
			helpful: draftHelpful,
			image: draftImageUrl,
			video: draftVideoBlob,
			prompt: draftPromptQuestion,
			questionId: draftDailyQuestionId
		};
		const submittedText = submitted.text.trim();
		let postStarted = false;
		let saveConfirmed = false;

		try {
			const { data } = await supabase.auth.getSession();
			const session = data.session;

			if (!session?.access_token) {
				draftError = 'Logga in eller skapa konto för att spara i dagboken.';
				return;
			}

			sessionUser = session.user;

			// Ladda upp videon (om någon spelats in) precis innan inlägget skapas.
			// Misslyckas uppladdningen avbryter vi sparandet och inget föräldralöst skapas.
			let videoPath: string | null = null;
			if (submitted.video) {
				uploadingVideo = true;
				try {
					videoPath = await uploadDraftVideo(session.user.id, submitted.video);
				} catch (err) {
					draftError =
						err instanceof Error ? err.message : 'Kunde inte ladda upp videon. Försök igen.';
					return;
				} finally {
					uploadingVideo = false;
				}
			}

			postStarted = true;
			const response = await fetch('/api/diary/create', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					[SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION,
					Authorization: `Bearer ${session.access_token}`
				},
				body: JSON.stringify({
					text: submittedText,
					mood: submitted.mood || null,
					...(submitted.helpful.length ? { tags: helpfulTags(submitted.helpful) } : {}),
					image_url: submitted.image,
					video_path: videoPath,
					prompt_question: submitted.prompt || null,
					daily_question_id: submitted.questionId
				})
			});

			const payload = (await response.json().catch(() => null)) as {
				success?: boolean;
				error?: string;
				diary?: { id?: string | null };
			} | null;
			if (!response.ok) {
				if (payload?.success !== false) {
					draftError = unconfirmedSaveNotice;
					return;
				}
				// Inlägget kunde inte sparas — städa bort videon vi just laddade upp.
				if (videoPath) {
					supabase.storage.from('diary-videos').remove([videoPath]).catch(() => {});
				}
				logMilestoneDebug({
					milestoneKey: getMilestoneStorageKey('first_diary_entry', session.user.id),
					alreadyShown: hasSeenMilestone('first_diary_entry', session.user.id),
					previousCount: null,
					savedEntryId: null,
					toastTriggered: false,
					reason: 'save failed',
					source: 'dagbok/checkin'
				});
				draftError = payload?.error || 'Kunde inte spara inlägget just nu.';
				return;
			}

			if (payload?.success !== true || !payload.diary?.id) {
				draftError = unconfirmedSaveNotice;
				return;
			}
			saveConfirmed = true;
			draftSuccess = 'Inlägget är sparat';
			if (
				draftText === submitted.text &&
				draftMood === submitted.mood &&
				draftHelpful === submitted.helpful &&
				draftImageUrl === submitted.image &&
				draftVideoBlob === submitted.video &&
				draftPromptQuestion === submitted.prompt &&
				draftDailyQuestionId === submitted.questionId
			) {
				resetDraft();
			}
			recordManualDiaryMilestone(getMilestoneUserId(), payload.diary.id);

			// Samma städning av överlämnade gästutkast som före ändringen.
			clearDiaryDraft();
			if (confirmLocalTextSaved(submittedText) > 0) localImportKey += 1;
			clearDraftUrl();
			trackDiaryEntryCreated({ word_count: countWords(submittedText) });
			// Sparandet är bekräftat av servern. Från och med här får inget
			// visas som att det misslyckades, även om listan inte kan laddas om.
			const listRefreshed = await refreshAfterConfirmedChange(() =>
				loadEntries({ force: true, limit: Math.max(entries.length, DIARY_ENTRY_PAGE_SIZE) })
			);
			if (!listRefreshed) draftListNotice = DIARY_LIST_REFRESH_NOTICE;
			notifyDiaryEntriesChanged();
			recordSuccessfulReflectionSave();
			currentPage = 1;
		} catch (error) {
			if (saveConfirmed) {
				console.error('Dagbok: fel efter bekräftat sparande', error);
				draftSuccess = 'Inlägget är sparat';
				draftListNotice = DIARY_LIST_REFRESH_NOTICE;
			} else {
				draftError = postStarted
					? unconfirmedSaveNotice
					: error instanceof Error ? error.message : 'Kunde inte spara inlägget just nu.';
			}
		} finally {
			savingDraft = false;
		}
	}

	async function initializeDiary() {
		if (!sessionUser) {
			entries = [];
			hasMoreEntries = false;
			entriesState = 'ready';
			loading = false;
			return;
		}

		// Track signup completion if coming from welcome flow
		if ($page.url.searchParams.get('welcome') === 'true') {
			trackSignupCompleted();
		}

		// Track diary page opened from horoscope source
		if ($page.url.searchParams.get('from') === 'horoscope') {
			trackDiaryPageOpenedFromHoroscope();
		}

		const prefill =
			consumeDiaryCheckinPrefill() || $page.url.searchParams.get('prefill')?.trim() || '';
		// Spegelvattnets fråga (och andra skrivfrågor utan URL) tas emot här. Den
		// visas som separat kontext i editorn nedan — aldrig som `prefill`-text.
		const promptQuestion =
			consumeDiaryPromptHandoff() || $page.url.searchParams.get('prompt')?.trim();
		const promptDailyQuestionId = $page.url.searchParams.get('daily_question_id')?.trim();
		let shouldOpenWriteEditor = false;
		if (prefill) {
			draftText = prefill;
			shouldOpenWriteEditor = true;
		} else if (promptQuestion) {
			draftPromptQuestion = promptQuestion;
			draftDailyQuestionId = promptDailyQuestionId || null;
			dailyQuestion = promptQuestion;
			dailyQuestionId = promptDailyQuestionId || null;
			draftText = '';
			shouldOpenWriteEditor = true;
		} else if (typeof window !== 'undefined') {
			// Läser kanonisk dagboksnyckel först, äldre chattöverlämning som fallback.
			draftText = readDiaryDraft();
		}

		if (typeof window !== 'undefined' && window.location.hash === '#skriv-sjalv') {
			shouldOpenWriteEditor = true;
		}

		if (!promptQuestion) {
			void loadDailyQuestion();
		}

		if (shouldOpenWriteEditor) {
			await openWriteEditor();
		}

		// Inläggen hämtas i ett eget try, så att ett fel här aldrig blandas ihop
		// med milstolparna nedan och aldrig visas som en tom dagbok.
		if (entries.length === 0 || entriesState !== 'ready') {
			// Har servern redan bekräftat en tom lista är den tomma listan sann,
			// och en misslyckad extra kontroll här ska inte göra den till ett fel.
			const stateBeforeFetch = entriesState;
			const loadsBefore = successfulEntryLoads;
			try {
				await loadEntries();
				entriesState = loadStateAfterClientFetch(stateBeforeFetch, true);
			} catch (error) {
				console.error('Dagbok: kunde inte hämta inlägg', error);
				entriesState = loadStateAfterClientFetch(
					stateBeforeFetch,
					false,
					successfulEntryLoads !== loadsBefore
				);
			}
		}

		if (entriesState === 'ready') await focusLinkedEntry();

		try {
			const milestoneUserId = getMilestoneUserId();
			const pendingMilestone = consumePendingMilestone(milestoneUserId);
			if (pendingMilestone === 'first_diary_entry') {
				showMilestoneOnce(firstDiaryEntryMilestone, milestoneUserId, {
					previousCount: 0,
					savedEntryId: null,
					source: 'pending redirect'
				});
			}
		} catch (error) {
			// Gäller bara milstolpen. Inläggen hanteras ovan och påverkas inte.
			console.error('Dagbok: kunde inte visa milstolpe', error);
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		if (diaryLeave) diaryLeave.confirmLeave = confirmLeave;
		canRenderMarkdown = true;

		if (!data.session) {
			supabase.auth.getSession().then(({ data: sessionData }) => {
				sessionUser = sessionData.session?.user ?? null;
				hasHealthDataConsent = hasSensitiveConsent(sessionData.session?.user.user_metadata);
				void initializeDiary();
			});
		} else {
			sessionUser = data.session.user;
			hasHealthDataConsent = hasSensitiveConsent(data.session.user.user_metadata);
			void initializeDiary();
		}

		const {
			data: { subscription }
		} = supabase.auth.onAuthStateChange((_event, session) => {
			sessionUser = session?.user ?? null;
			if (hasSensitiveConsent(session?.user.user_metadata)) {
				hasHealthDataConsent = true;
			}
		});

		return () => {
			if (diaryLeave?.confirmLeave === confirmLeave) delete diaryLeave.confirmLeave;
			subscription.unsubscribe();
		};
	});

	$effect(() => {
		if (currentPage > totalPages) currentPage = Math.max(1, totalPages);
	});

	onDestroy(() => {
		if (draftImagePreviewUrl) {
			URL.revokeObjectURL(draftImagePreviewUrl);
		}
	});
</script>

<SEO canonical="https://mittpsyke.se/dagbok/checkin" />

<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<MilestoneToast
	visible={Boolean(activeMilestoneToast)}
	title={activeMilestoneToast?.title ?? ''}
	text={activeMilestoneToast?.text ?? ''}
	onclose={() => {
		activeMilestoneToast = null;
	}}
/>

<div class="auth-page">
	{#if loading}
		<div class="auth-shell">
			<section class="auth-panel">
				<p class="auth-muted">Laddar...</p>
			</section>
		</div>
	{:else if !isLoggedIn}
		<!-- Publik dagboksvy för utloggade besökare -->
		<div class="auth-shell">
			<header class="auth-hero">
				<div>
					<h1>Dagbok</h1>
					<p>Din plats för dagen — skriv fritt eller låt en röst guida dig.</p>
				</div>
			</header>

			<section class="auth-panel">
				<h2 class="text-base font-semibold">Så fungerar dagboken</h2>
				<p class="mt-2 text-sm auth-muted">
					Dagbok hjälper dig sätta ord på din dag. Du kan skriva fritt i din egen takt,
					eller välja en röst som ställer lugna frågor och hjälper dig forma tankarna
					till ett personligt dagboksinlägg.
				</p>
			</section>

			<section class="auth-panel">
				<h2 class="text-base font-semibold">Skriv i din egen takt</h2>
				<div class="diary-path-grid diary-path-grid--single mt-3">
					<div class="diary-path-card diary-path-card--preview diary-path-card--write">
						<span class="path-icon-wrap path-icon-wrap--write" aria-hidden="true">
							<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
						</span>
						<span class="diary-path-badge">Snabbast att börja</span>
						<span class="diary-path-title">Skriv själv</span>
						<span class="diary-path-copy">Fri text i din egen takt, direkt i dagboken.</span>
					</div>
				</div>
			</section>

			<section class="auth-panel auth-panel-accent">
				<p class="text-sm">
					Logga in för att skriva och spara dina dagboksinlägg.
				</p>
				<div class="actions-row mt-3">
					<a href="/login" class="auth-button primary">Logga in</a>
					<a href="/register" class="auth-button">Skapa konto</a>
				</div>
			</section>
		</div>
	{:else}
		<!-- Inloggad dagboksvy -->
		<PortalSubnav
			active="dagbok"
			title="Din dagbok"
			description="Din dagbok är en privat plats för dagen. Skriv själv, eller låt en lugn röst hjälpa dig att börja."
		/>

		{#if !hasHealthDataConsent}
			<div class="auth-shell">
				<ConsentGate
					title="Innan du sparar i dagboken"
					dataLabel="Det du väljer att spara i dagboken"
					serviceLabel="MittPsyke för lagring i din dagbok"
					onAccept={acceptHealthConsent}
				/>
			</div>
		{:else}
		<div class="auth-shell">
			<!-- Den som skapat konto från gästens skrivyta landar här. Lokala inlägg
			     sparas bara efter ett aktivt val, och rutan har sitt eget samtycke. -->
			{#if sessionUser && !sessionUser.is_anonymous}
				{#key localImportKey}
					<LocalEntriesImportPrompt
						onImported={handleLocalEntriesImported}
						onImportingChange={(importing) => (localImporting = importing)}
						busy={editorLocked}
					/>
				{/key}
				{#if localImportListNotice}
					<p class="auth-muted text-sm" role="status" data-testid="local-import-list-notice">
						{localImportListNotice}
					</p>
				{/if}
			{/if}
			<div class="diary-layout">
				<div class="diary-main">
					<!-- Startpanelen ligger först i huvudkolumnen: valet av hur dagen ska
					     börja kommer före all data. Full bredd över båda kolumnerna
					     prövades men sträckte ut raderna (188–316 px död yta mellan
					     text och knapp), så kolumnbredden är den naturliga. -->
					<section class="auth-panel diary-paths diary-paths--signed-in">
						<h2 class="text-base font-semibold">Din privata dagbok</h2>
						<p class="diary-start-intro text-sm auth-muted">
							Skriv det som känns viktigt just nu.<br />Det behöver inte vara perfekt. Börja där du är.
						</p>
						<div class="diary-start-primary">
							<svg class="diary-start-icon" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
							<span class="diary-start-text">
								<span class="diary-start-title">Skriv fritt</span>
								<span class="diary-start-copy">Börja med några ord, i din egen takt.</span>
							</span>
							<button type="button" class="auth-button primary diary-start-button" onclick={openWriteEditor}>
								Börja skriva
							</button>
						</div>
						<!-- Guidad incheckning är ett frivilligt alternativ till att skriva fritt.
						     Den ligger som en lugnare andra rad så att "Skriv fritt" förblir
						     sidans primära handling. Destinationen är den befintliga routen. -->
						<div class="diary-start-primary diary-start-guided">
							<svg class="diary-start-icon" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
							<span class="diary-start-text">
								<span class="diary-start-title">Guidad incheckning</span>
								<span class="diary-start-copy">Sex lugna steg för att sätta ord på hur du mår just nu.</span>
							</span>
							<a
								href="/dagars-avtryck/checkin"
								class="auth-button diary-start-button diary-start-guided-button"
							>
								Starta incheckning
							</a>
						</div>
						<div class="diary-start-secondary">
							<span>Behöver du inspiration?</span>
							<button
								type="button"
								class="diary-start-secondary-action"
								onclick={answerDailyQuestion}
								disabled={editorLocked || (dailyQuestionLoading && !dailyQuestion && !draftPromptQuestion)}
							>
								Svara på dagens fråga
							</button>
						</div>
					</section>

					<!-- Måendekortet och dagens fråga delar rad från 1024 px. Under det är
					     omslaget display: contents, så mobilvyn är oförändrad. -->
					<div class="diary-prompt-row">
					<section class="auth-panel progress-handoff" aria-labelledby="progress-handoff-title">
						<div class="progress-handoff-icon" aria-hidden="true">
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
								<path d="M3 3v18h18" />
								<path d="m7 16 4-4 3 3 5-6" />
							</svg>
						</div>
						<div class="progress-handoff-copy">
							<h2 id="progress-handoff-title">Det du har skrivit</h2>
							<p>Se vad som återkommer i Återblick. Du kan också välja att låta AI skriva en sammanhängande text om dina anteckningar.</p>
						</div>
						<!-- Leder direkt till texten under Mina insikter, inte till Min plats. -->
						<a class="auth-button progress-handoff-action" href="/framsteg?tab=insights">Öppna Återblick</a>
					</section>

					<section class="auth-panel daily-question-panel" aria-label="En fråga att skriva utifrån">
						<div>
							<p class="daily-question-kicker">En fråga att skriva utifrån</p>
							{#if dailyQuestionLoading && !dailyQuestion && !draftPromptQuestion}
								<div class="daily-question-skeleton" aria-label="Hämtar dagens fråga"></div>
							{:else}
								<h2>{dailyQuestionPanelQuestion}</h2>
							{/if}
							{#if showDailyQuestionConsentGate}
								<!-- Just-in-time: grinden visas först när användaren bett om frågan,
								     och innan någon dagbokskontext lämnar MittPsyke. -->
								<ConsentGate
									title={DAILY_QUESTION_CONSENT_COPY.title}
									dataLabel={DAILY_QUESTION_CONSENT_COPY.dataLabel}
									serviceLabel={DAILY_QUESTION_CONSENT_COPY.serviceLabel}
									onAccept={acceptDailyQuestionConsent}
								/>
								<p class="auth-muted">{DAILY_QUESTION_CONSENT_COPY.activeChoice}</p>
								<button
									type="button"
									class="auth-button"
									onclick={() => (showDailyQuestionConsentGate = false)}
								>
									Inte nu
								</button>
							{:else if dailyQuestionNeedsGeneration && !draftPromptQuestion}
								<!-- Dagens fråga skapas först när användaren väljer det. Att öppna
								     sidan skickar aldrig dagbokskontext vidare av sig själv. -->
								<button
									type="button"
									class="auth-button"
									onclick={requestDailyQuestion}
									disabled={dailyQuestionLoading}
								>
									{dailyQuestionLoading ? 'Hämtar...' : 'Hämta dagens fråga'}
								</button>
							{/if}
							{#if dailyQuestionSafety}
								<p class="auth-muted">
									Om det känns akut, ring 112. För vårdråd finns 1177, och fler stödlinjer finns på stodlinjer.se.
								</p>
							{:else if dailyQuestionNeedsGeneration && !draftPromptQuestion}
								<!-- Reservfrågan får inte se ut som dagens genererade fråga. -->
								<p class="auth-muted">
									Det här är en allmän fråga. Dagens egna fråga hämtas när du väljer det.
								</p>
							{:else}
								<p class="auth-muted">Du kan svara med en rad eller skriva längre, i din egen takt.</p>
							{/if}
							{#if dailyQuestionError}
								<p class="daily-question-error">{dailyQuestionError}</p>
							{/if}
						</div>
						<button
							type="button"
							class="auth-button primary"
							onclick={answerDailyQuestion}
							disabled={editorLocked || (dailyQuestionLoading && !dailyQuestion && !draftPromptQuestion)}
						>
							{dailyQuestionCtaLabel}
						</button>
					</section>
					</div>

					{#if showWriteEditor}
					<section
						bind:this={writeEditorPanel}
						class="auth-panel auth-panel-accent diary-editor-panel"
						id="skriv-sjalv"
					>
						<div class="editor-shell">
							<header class="editor-head">
								<p class="editor-kicker">Skriv själv</p>
								<h2 class="editor-title">Nytt inlägg</h2>
								<p class="editor-intro auth-muted">
									Läs igenom i lugn och ro. Du kan justera texten innan du sparar.
								</p>
								{#if hasPromptQuestion}
									<p class="editor-support auth-muted">
										Svara fritt. Frågan sparas bara som koppling, inte som text i ditt inlägg.
									</p>
								{:else if hasDraftToResume}
									<p class="editor-support auth-muted">
										Fortsätt där du var. Du kan spara när du känner dig klar.
									</p>
								{:else if hasSavedEntries}
									<p class="editor-support auth-muted">
										Du kan fortsätta i små steg. Det du sparar finns kvar här när du vill komma tillbaka.
									</p>
								{/if}
								<p class="editor-date">
									{new Date().toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })}
								</p>
							</header>
							<fieldset class="editor-card" disabled={editorLocked}>
								{#if hasPromptQuestion}
									<div class="editor-prompt-question">
										<p class="editor-prompt-label">En fråga att skriva utifrån</p>
										<blockquote>{draftPromptQuestion}</blockquote>
									</div>
								{/if}
								<div class="mood-field editor-mood-field">
							<p class="text-sm">Humör just nu (valfritt)</p>
							<p class="mood-current">
								{draftMood ? `Humör: ${draftMood}/10` : 'Humör: Ej valt'}
							</p>
							<p class="mood-meaning auth-muted">
								{draftMood ? moodLabel(Number(draftMood)) : 'Flytta reglaget om du vill lägga till humör.'}
							</p>
							<input
								id="draft-mood"
								type="range"
								min="1"
								max="10"
								step="1"
								value={draftMood || String(draftMoodPreview)}
								oninput={handleMoodInput}
								class="mood-slider"
								aria-describedby="draft-mood-anchors"
							/>
							<div id="draft-mood-anchors" class="mood-anchors auth-muted">
								<span>Tungt</span>
								<span>Mitt emellan</span>
								<span>Ljusare</span>
							</div>
							<button type="button" class="mood-clear auth-muted" onclick={clearMoodSelection} disabled={!draftMood}>
								Rensa humör
							</button>
								</div>
						<textarea
							bind:this={draftTextarea}
							bind:value={draftText}
							aria-label="Dagbokstext"
							rows={8}
							class="diary-input diary-input--editor"
							placeholder={hasPromptQuestion ? 'Skriv ditt svar här...' : 'Skriv några ord...'}
						></textarea>

						<details class="helpful-picker">
							<summary>Var det något som hjälpte? (valfritt){draftHelpful.length ? ' · ' + draftHelpful.length + ' val' : ''}</summary>
							<p>Dina val sparas med inlägget när du sparar det. I Återblick kan du se vad du markerat över tid.</p>
							{#each HELPFUL_REMINDER_OPTIONS as item}
								<label>
									<input type="checkbox" autocomplete="off" value={item} bind:group={draftHelpful} />
									{HELPFUL_REMINDER_LABELS[item]}
								</label>
							{/each}
						</details>

						<!-- Bilduppladdning (valfritt) -->
						<div class="image-upload-row">
							{#if draftImagePreviewUrl || draftImageUrl}
								<div class="image-preview-wrap">
									<img
										src={draftImagePreviewUrl ?? draftImageUrl}
										alt="Vald bild för inlägget"
										class="image-preview"
									/>
									<button
										type="button"
										class="image-remove-btn"
										onclick={() => clearDraftImage()}
									>
										Ta bort bild
									</button>
									{#if uploadingImage}
										<p class="image-upload-status auth-muted">Laddar upp bilden...</p>
									{/if}
								</div>
							{:else}
								<label class="image-upload-label" for="draft-image-input">
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
									{uploadingImage ? 'Laddar upp...' : 'Lägg till bild (valfritt)'}
									<input
										id="draft-image-input"
										type="file"
										accept="image/*"
										class="image-input-hidden"
										onchange={handleImageSelect}
										disabled={uploadingImage}
									/>
								</label>
							{/if}
							{#if uploadImageError}
								<p class="image-upload-error">{uploadImageError}</p>
							{/if}
						</div>

						<!-- Videoinspelning (valfritt) -->
						<div class="image-upload-row">
							{#if !showVideoRecorder}
								<button
									type="button"
									class="image-upload-label"
									onclick={() => { showVideoRecorder = true; }}
								>
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
									Lägg till video (valfritt)
								</button>
							{:else}
								<VideoRecorder onrecorded={handleVideoRecorded} onreset={handleVideoReset} />
								{#if uploadingVideo}
									<p class="image-upload-status auth-muted">Laddar upp videon...</p>
								{:else if draftVideoBlob}
									<p class="image-upload-status auth-muted">Video klar att sparas med inlägget.</p>
								{/if}
								{#if uploadVideoError}
									<p class="image-upload-error">{uploadVideoError}</p>
								{/if}
								<button type="button" class="image-remove-btn" onclick={clearDraftVideo}>
									Avbryt video
								</button>
							{/if}
						</div>
							</fieldset>

						<p class="editor-note auth-muted">
							När du sparar finns inlägget kvar i din dagbok, så att du kan fortsätta senare i din egen takt.
						</p>

						{#if draftError}
							<p class="mt-3 text-sm error-copy" role="alert">{draftError}</p>
						{/if}

						<p class="editor-save-status" role="status">{savingDraft ? (draftSuccess ? 'Sparat. Uppdaterar listan…' : 'Sparar inlägget…') : ''}</p>
						<div class="actions-row editor-actions">
							<button
								type="button"
								class="auth-button primary editor-primary"
								onclick={saveDraftToDiary}
								disabled={editorLocked || localImporting || uploadingImage || (showVideoRecorder && !draftVideoBlob) || !draftText.trim()}
							>
								{savingDraft ? (draftSuccess ? 'Sparat' : 'Sparar…') : uploadingImage ? 'Väntar på bild...' : uploadingVideo ? 'Väntar på video...' : 'Spara inlägg'}
							</button>

							<button type="button" class="auth-button editor-secondary" onclick={closeWriteEditor} disabled={editorLocked}>
								Stäng skrivytan
							</button>
						</div>
						</div>
					</section>
					{/if}

					{#if draftSuccess && !draftText}
						<section class="auth-panel auth-panel-success">
							<h2 class="text-base font-semibold">Inlägget är sparat</h2>
							<p class="mt-2 text-sm">
								Din text är nu en del av underlaget i Återblick. När något faktiskt återkommer eller
								förändras visas det där – inte innan.
							</p>
							<p class="mt-2 text-sm" data-testid="save-theme-timing">{RECURRING_THEME_TIMING_COPY}</p>
							{#if draftListNotice}
								<p class="mt-2 text-sm" data-testid="diary-list-refresh-notice">{draftListNotice}</p>
							{/if}
							<div class="actions-row mt-3">
								<a href="/framsteg" class="auth-button primary">Gå till Återblick</a>
								{#if !draftListNotice}
									<button type="button" class="auth-button" onclick={openLatestEntries}>
										Se inlägget
									</button>
								{/if}
								<button type="button" class="auth-button save-again-action" onclick={openWriteEditor}>
									Skriv igen
								</button>
							</div>
						</section>
					{/if}

					{#if loadError}
						<section class="auth-panel auth-panel-error">
							<p class="text-sm">{loadError}</p>
						</section>
					{/if}

					{#if entriesState === 'ready' && linkedPlacement === 'separate' && linkedEntry.status === 'found'}
						{@const linked = linkedEntry.entry}
						<section
							class="auth-panel linked-entry"
							id="lankad-anteckning"
							aria-labelledby="lankad-anteckning-rubrik"
							data-testid="linked-entry"
						>
							<p class="linked-entry-label auth-muted" id="lankad-anteckning-rubrik">
								Anteckningen du öppnade från Återblick
							</p>
							<div class="entry-teaser-meta">
								<p class="entry-date">{formatDate(linked.created_at)}</p>
								{#if linked.mood}
									<p class="entry-mood auth-muted">Humör: {linked.mood}/10</p>
								{/if}
							</div>
							{#if getEntryPromptQuestion(linked)}
								<div class="entry-prompt-question">
									<p>Dagens fråga:</p>
									<blockquote>{getEntryPromptQuestion(linked)}</blockquote>
								</div>
							{/if}
							{#if canRenderMarkdown}
								<div class="entry-markdown text-sm">
									{@html renderDiaryMarkdown(getEntryDisplayContent(linked))}
								</div>
							{:else}
								<p class="entry-fulltext">{getEntryDisplayContent(linked)}</p>
							{/if}
							{#if linked.image_url}
								<img src={linked.image_url} alt="Bild till dagboksinlägg" class="entry-image" loading="lazy" />
							{/if}
							{#if linked.video_path}
								{#if videoSignedUrls[linked.id]}
									<!-- svelte-ignore a11y_media_has_caption -->
									<video src={videoSignedUrls[linked.id]} controls playsinline class="entry-image"></video>
								{:else}
									<button
										type="button"
										class="entry-action-btn"
										onclick={() => loadVideoUrl(linked.id, linked.video_path!)}
										disabled={loadingVideoUrls[linked.id]}
									>
										{loadingVideoUrls[linked.id] ? 'Laddar video...' : 'Visa video'}
									</button>
								{/if}
							{/if}
							<a class="linked-entry-back" href={progressBackHref}>Tillbaka till Återblick</a>
						</section>
					{:else if entriesState === 'ready' && linkedPlacement === 'missing'}
						<section class="auth-panel" data-testid="linked-entry-missing">
							<p class="text-sm">{LINKED_ENTRY_MISSING_MESSAGE}</p>
							<a class="linked-entry-back" href={progressBackHref}>Tillbaka till Återblick</a>
						</section>
					{/if}

					{#if entriesState === 'error'}
						<section class="auth-panel auth-panel-error" role="alert" data-testid="diary-entries-error">
							<p class="text-sm">{NOTES_LOAD_ERROR_MESSAGE}</p>
							<button type="button" class="auth-button mt-3" onclick={retryLoadEntries}>
								{LOAD_RETRY_LABEL}
							</button>
						</section>
					{:else if entriesState === 'loading'}
						<section class="auth-panel" aria-busy="true" data-testid="diary-entries-loading">
							<p class="text-sm auth-muted">{NOTES_LOADING_MESSAGE}</p>
						</section>
					{:else if entries.length === 0}
						<section class="auth-panel">
							<h2 class="text-lg font-semibold">Din dagbok börjar här</h2>
							<p class="mt-2 text-sm auth-muted">Det räcker med några ord. Skriv i lugn och ro, i din egen takt.</p>
							<button type="button" class="auth-button mt-4" onclick={openWriteEditor}>
								Skriv första inlägget
							</button>
						</section>
					{:else}
						<div class="diary-flow" id="senaste-inlagg">
							<p class="flow-heading auth-muted" tabindex="-1" use:focusRecentEntries>
								{#if calendarFilterDate}
									Inlägg för {new Date(calendarFilterDate + 'T00:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })}
									<button type="button" class="cal-inline-clear" onclick={() => { calendarFilterDate = null; currentPage = 1; }}>
										× Visa alla
									</button>
								{:else}
									Senaste och äldre inlägg
								{/if}
							</p>
							<div class="diary-entries">
								{#each paginatedEntries as entry (entry.id)}
									<article
										class="auth-panel diary-entry"
										class:diary-entry--expanded={expandedEntryId === entry.id}
										id={diaryEntryElementId(entry.id)}
									>
										<div class="entry-teaser-meta">
											<p class="entry-date">{formatDate(entry.created_at)}</p>
											{#if entry.mood && editingEntryId !== entry.id}
												<p class="entry-mood auth-muted">Humör: {entry.mood}/10</p>
											{/if}
										</div>

										{#if editingEntryId === entry.id}
											<div class="entry-edit-form">
												<textarea
													class="entry-edit-textarea"
													rows={6}
													bind:value={editingText}
													placeholder="Skriv några ord..."
												></textarea>
												<div class="entry-edit-mood">
													<p class="edit-mood-label auth-muted">
														Humör: {editingMood ? `${editingMood}/10` : 'Ej valt'}
													</p>
													<input
														type="range"
														min="1"
														max="10"
														step="1"
														value={editingMood || String(editingMoodPreview)}
														oninput={(e) => {
															const v = Number((e.currentTarget as HTMLInputElement).value);
															editingMoodPreview = v;
															editingMood = String(v);
														}}
														class="mood-slider"
													/>
													<button
														type="button"
														class="mood-clear auth-muted"
														onclick={() => { editingMood = ''; editingMoodPreview = 5; }}
														disabled={!editingMood}
													>
														Rensa humör
													</button>
												</div>
												{#if editError}
													<p class="edit-error">{editError}</p>
												{/if}
												<div class="entry-edit-actions">
													<button
														type="button"
														class="auth-button primary"
														onclick={() => saveEdit(entry)}
														disabled={savingEditId === entry.id || !editingText.trim()}
													>
														{savingEditId === entry.id ? 'Sparar...' : 'Spara ändringar'}
													</button>
													<button
														type="button"
														class="auth-button"
														onclick={closeEditMode}
														disabled={savingEditId === entry.id}
													>
														Avbryt
													</button>
												</div>
											</div>
										{:else}
											<h3 class="entry-title">{getEntryTitle(entry)}</h3>
											{#if expandedEntryId === entry.id && readHelpfulTags(entry.tags).length}
												<p>Det som hjälpte mig · {readHelpfulTags(entry.tags).map(item => HELPFUL_REMINDER_LABELS[item]).join(', ')}</p>
											{/if}
											{#if getEntryPromptQuestion(entry)}
												<div class="entry-prompt-question">
													<p>Dagens fråga:</p>
													<blockquote>{getEntryPromptQuestion(entry)}</blockquote>
												</div>
											{/if}
											{#if expandedEntryId === entry.id}
												{#if canRenderMarkdown}
													<div class="entry-markdown text-sm">
														{@html renderDiaryMarkdown(getEntryDisplayContent(entry))}
													</div>
												{:else}
													<p class="entry-fulltext">{getEntryDisplayContent(entry)}</p>
												{/if}
												{#if entry.image_url}
													<img
														src={entry.image_url}
														alt="Bild till dagboksinlägg"
														class="entry-image"
														loading="lazy"
													/>
												{/if}
												{#if entry.video_path}
													{#if videoSignedUrls[entry.id]}
														<!-- svelte-ignore a11y_media_has_caption -->
														<video
															src={videoSignedUrls[entry.id]}
															controls
															playsinline
															class="entry-image"
														></video>
													{:else}
														<button
															type="button"
															class="entry-action-btn"
															onclick={() => loadVideoUrl(entry.id, entry.video_path!)}
															disabled={loadingVideoUrls[entry.id]}
														>
															{loadingVideoUrls[entry.id] ? 'Laddar video...' : 'Visa video'}
														</button>
													{/if}
												{/if}
											{:else}
												<p class="entry-excerpt">{getEntryExcerpt(entry)}</p>
											{/if}
											<button
												type="button"
												class="entry-read-more"
												aria-expanded={expandedEntryId === entry.id}
												onclick={() => toggleEntryExpanded(entry.id)}
											>
												{expandedEntryId === entry.id ? 'Visa mindre' : 'Läs vidare'}
											</button>
											{#if linkedPlacement === 'list' && isLinkedEntry(entry.id)}
												<a class="linked-entry-back" href={progressBackHref}>Tillbaka till Återblick</a>
											{/if}

											<div class="entry-actions">
												<button
													type="button"
													class="entry-action-btn"
													onclick={() => openEditMode(entry)}
												>
													Redigera
												</button>
												<span class="entry-action-sep" aria-hidden="true">·</span>
												<button
													type="button"
													class="entry-action-btn"
													onclick={() => openDeleteConfirmation(entry.id)}
													disabled={Boolean(deletingEntryId)}
												>
													Ta bort
												</button>
											</div>

											{#if confirmingDeleteEntryId === entry.id}
												<div class="entry-delete-confirm" role="status">
													<h3>Ta bort inlägg?</h3>
													<p>Inlägget raderas permanent och kan inte återställas.</p>
													<div class="entry-delete-actions">
														<button
															type="button"
															class="auth-button"
															onclick={closeDeleteConfirmation}
															disabled={deletingEntryId === entry.id}
														>
															Avbryt
														</button>
														<button
															type="button"
															class="auth-button primary"
															onclick={() => deleteEntry(entry)}
															disabled={deletingEntryId === entry.id}
														>
															{deletingEntryId === entry.id ? 'Tar bort...' : 'Ta bort'}
														</button>
													</div>
													{#if deleteErrorEntryId === entry.id && deleteErrorMessage}
														<p class="delete-error">{deleteErrorMessage}</p>
													{/if}
												</div>
											{/if}
										{/if}
									</article>
								{/each}
							</div>
							{#if totalPages > 1}
								<div class="diary-pagination" aria-label="Paginering för dagboksinlägg">
									<p class="diary-pagination-count auth-muted">
										Visar {startIndex + 1}-{endIndex} av {totalEntries} inlägg
									</p>
									<div class="diary-pagination-controls">
										<button
											type="button"
											class="auth-button"
											onclick={goToPreviousEntriesPage}
											disabled={currentPage === 1}
										>
											Föregående
										</button>
										<span class="diary-pagination-page auth-muted">Sida {currentPage} av {totalPages}</span>
										<button
											type="button"
											class="auth-button"
											onclick={goToNextEntriesPage}
											disabled={currentPage === totalPages}
										>
											Nästa
										</button>
									</div>
								</div>
							{/if}
							{#if hasMoreEntries && !calendarFilterDate}
								<button
									type="button"
									class="auth-button load-more-entries"
									onclick={loadMoreEntries}
									disabled={loadingMoreEntries}
								>
									{loadingMoreEntries ? 'Hämtar fler...' : 'Visa fler inlägg'}
								</button>
							{/if}
						</div>
					{/if}
				</div>

				<aside class="diary-side">
					<div class="diary-side-calendar">
						<DiaryCalendar entries={entries} onDaySelect={handleCalendarDaySelect} />
					</div>
				</aside>
			</div>
		</div>
		{/if}
	{/if}
</div>

<dialog
	bind:this={leaveDialog}
	class="auth-panel diary-leave-dialog"
	aria-labelledby="diary-leave-title"
	aria-describedby="diary-leave-description"
	oncancel={(event) => {
		event.preventDefault();
		closeLeaveDialog(false);
	}}
>
	<h2 id="diary-leave-title">Vill du lämna skrivytan?</h2>
	<p id="diary-leave-description">Du har osparade ändringar. De försvinner om du lämnar.</p>
	<div class="diary-leave-actions">
		<button type="button" bind:this={stayButton} class="auth-button primary" onclick={() => closeLeaveDialog(false)}>
			Fortsätt skriva
		</button>
		<button type="button" class="auth-button" onclick={() => closeLeaveDialog(true)}>
			Lämna utan att spara
		</button>
	</div>
</dialog>

<style>
	.helpful-picker summary { padding: 0.8rem 0; cursor: pointer; }
	.helpful-picker label { display: flex; align-items: center; gap: 0.65rem; min-height: 44px; cursor: pointer; }
	.helpful-picker input { width: 1.15rem; height: 1.15rem; }
	.helpful-picker :focus-visible { outline: 3px solid currentColor; outline-offset: 3px; }

	.diary-leave-dialog {
		width: min(calc(100% - 2rem), 28rem);
		max-height: calc(100dvh - 2rem);
		margin: auto;
		overflow: auto;
		color: inherit;
	}
	.diary-leave-dialog::backdrop {
		background: rgb(0 0 0 / 55%);
	}
	.diary-leave-dialog h2 {
		font-weight: 600;
	}
	.diary-leave-dialog p {
		margin-block: 0.75rem 1rem;
	}
	.diary-leave-actions {
		display: grid;
		gap: 0.5rem;
	}
	.editor-save-status:not(:empty) {
		margin-block: 0.75rem;
	}

	.diary-layout {
		display: grid;
		gap: 1rem;
	}

	:global(.auth-page:has(.diary-layout) .auth-hero) {
		padding: 1rem;
		border: 1px solid var(--color-dashboard-border);
		border-radius: var(--radius-card);
		background:
			radial-gradient(circle at top left, rgba(99, 102, 241, 0.1), transparent 38%),
			radial-gradient(circle at top right, rgba(99, 102, 241, 0.1), transparent 42%),
			hsl(var(--surface));
		box-shadow: 0 12px 30px rgba(15, 23, 42, 0.08);
	}

	:global(.auth-page:has(.diary-layout) .auth-shell + .auth-shell) {
		margin-top: clamp(1rem, 3vw, 1.6rem);
	}

	.diary-main {
		display: grid;
		gap: 0.85rem;
		min-width: 0;
		width: 100%;
	}

	.diary-paths {
		position: relative;
		display: grid;
		gap: 0.55rem;
		overflow: hidden;
		border-color: var(--color-dashboard-border);
		background:
			radial-gradient(circle at 92% 18%, rgba(var(--primary-rgb), 0.1), transparent 34%),
			var(--theme-bg, hsl(var(--surface-soft)));
		color: hsl(var(--foreground));
		box-shadow: 0 14px 34px var(--shadow-color);
	}

	/* Den mörka panelen är mörkt läges uttryck. I ljust läge gav den
	 * dov brödtext (.auth-muted) på mörk yta, under AA. */
	:global(.dark) .diary-paths {
		background:
			radial-gradient(circle at 92% 18%, rgba(96, 165, 250, 0.18), transparent 34%),
			linear-gradient(135deg, hsl(222 47% 13%), hsl(224 36% 18%) 58%, hsl(230 30% 16%));
		color: hsl(210 40% 98%);
		box-shadow: 0 14px 34px rgba(15, 23, 42, 0.14);
	}

	.diary-paths h2 {
		position: relative;
		color: hsl(var(--foreground));
	}

	:global(.dark) .diary-paths h2 {
		color: hsl(210 40% 98%);
	}

	/* Primärvalet ligger på en rad så att hela panelbredden används i stället för
	   att kortet låses till en smal kolumn med tom yta bredvid. Ikonen sitter
	   intill rubriken, inte ensam i ett hörn. */
	.diary-start-primary {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.9rem;
		margin-top: 0.75rem;
		padding: 1rem 1.1rem;
		border: 1px solid rgba(96, 165, 250, 0.34);
		border-radius: var(--radius-input);
		background: rgba(15, 23, 42, 0.34);
	}

	.diary-start-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.4rem;
		height: 2.4rem;
		border-radius: 0.6rem;
		background: var(--primary-soft);
		color: var(--primary);
		flex-shrink: 0;
	}

	:global(.dark) .diary-start-icon {
		background: hsl(214 34% 24%);
		color: hsl(214 78% 76%);
	}

	.diary-start-text {
		display: grid;
		gap: 0.2rem;
		min-width: 0;
	}

	.diary-start-title {
		font-size: 1rem;
		font-weight: 650;
		color: hsl(var(--foreground));
	}

	:global(.dark) .diary-start-title {
		color: hsl(210 40% 98%);
	}

	.diary-start-copy {
		font-size: 0.86rem;
		line-height: 1.5;
		color: hsl(var(--muted-foreground));
	}

	:global(.dark) .diary-start-copy {
		color: hsl(214 32% 86% / 0.8);
	}

	/* Bygger vidare på .auth-button, men får en egen fylld yta som håller mot den
	   mörka panelen. Detta är sidans viktigaste handling. */
	.diary-start-button {
		justify-self: end;
		min-height: 2.75rem;
		padding-inline: 1.35rem;
		/* 48 % ljushet ger 4,7:1 mot den ljusa etiketten. 52 % hamnade på 4,1:1
		   och klarade inte WCAG AA för normal textstorlek. */
		border-color: hsl(214 72% 48%);
		background: hsl(214 72% 48%);
		color: hsl(210 40% 98%);
		font-weight: 650;
		white-space: nowrap;
		cursor: pointer;
	}

	.diary-start-button:hover {
		border-color: hsl(214 72% 42%);
		background: hsl(214 72% 42%);
	}

	/* Fokusmarkering kommer från den globala *:focus-visible-regeln i app.css,
	   som sätter outline med !important. Lokala outline-regler vore död kod. */

	/* Sekundär rad: samma rutnät som primärvalet, men dämpad ram och ingen fylld
	   knapp så att den inte konkurrerar med "Börja skriva". */
	.diary-start-guided {
		margin-top: 0.85rem;
		border-color: rgba(191, 219, 254, 0.18);
		background: rgba(15, 23, 42, 0.16);
	}

	.diary-start-guided-button {
		border-color: var(--primary-border-soft);
		background: hsl(var(--surface));
		color: hsl(var(--foreground));
	}

	:global(.dark) .diary-start-guided-button {
		border-color: rgba(191, 219, 254, 0.42);
		background: rgba(15, 23, 42, 0.42);
		color: hsl(210 40% 96%);
	}

	.diary-start-guided-button:hover {
		border-color: var(--primary);
		background: var(--primary-soft);
	}

	:global(.dark) .diary-start-guided-button:hover {
		border-color: rgba(191, 219, 254, 0.62);
		background: rgba(15, 23, 42, 0.58);
	}

	.diary-start-secondary {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.3rem 0.45rem;
		margin-top: 0.7rem;
		font-size: 0.85rem;
		line-height: 1.5;
		color: hsl(var(--muted-foreground));
	}

	:global(.dark) .diary-start-secondary {
		color: hsl(214 32% 86% / 0.78);
	}

	.diary-start-secondary-action {
		padding: 0;
		border: 0;
		background: none;
		color: var(--primary);
		font: inherit;
		font-weight: 650;
		text-decoration: underline;
		text-underline-offset: 3px;
		border-radius: 4px;
		cursor: pointer;
	}

	.diary-start-secondary-action:hover:not(:disabled) {
		color: var(--color-primary-hover);
	}

	:global(.dark) .diary-start-secondary-action:hover:not(:disabled) {
		color: hsl(214 92% 88%);
	}

	.diary-start-secondary-action:disabled {
		/* 0.6 gav 2,37:1 mot panelen. 0.75 ger 3,07:1 – fortfarande tydligt
		   dämpad, men läsbar. */
		opacity: 0.75;
		cursor: default;
		text-decoration: none;
	}

	.diary-paths > p {
		position: relative;
		max-width: 58ch;
		color: hsl(var(--muted-foreground));
	}

	:global(.dark) .diary-paths > p {
		color: hsl(214 32% 86% / 0.86);
	}

	/* Den inloggade ingången ska kännas som en lugn personlig start, utan den
	   mer dekorativa panelbehandlingen som används för övriga dagboksvägar. */
	.diary-paths--signed-in {
		gap: 0.75rem;
		padding: clamp(1.2rem, 2.3vw, 1.55rem);
		background: hsl(var(--surface-muted));
		box-shadow: 0 10px 24px var(--shadow-color);
	}

	.diary-paths--signed-in .diary-start-intro {
		margin-top: 0.05rem;
		line-height: 1.6;
	}

	.diary-paths--signed-in .diary-start-primary {
		gap: 1rem;
		margin-top: 0.45rem;
		padding: 1.12rem 1.2rem;
		border-color: var(--primary-border-soft);
		background: var(--primary-soft);
	}

	:global(.dark) .diary-paths--signed-in .diary-start-primary {
		border-color: rgba(191, 219, 254, 0.22);
		background: rgba(15, 23, 42, 0.2);
	}

	/* Behöver egen regel eftersom .diary-paths--signed-in .diary-start-primary
	   har högre specificitet än .diary-start-guided. */
	.diary-paths--signed-in .diary-start-guided {
		margin-top: 0.9rem;
	}

	.diary-paths--signed-in .diary-start-icon {
		display: block;
		width: 1.4rem;
		height: 1.4rem;
		color: var(--primary);
		flex-shrink: 0;
	}

	:global(.dark) .diary-paths--signed-in .diary-start-icon {
		color: hsl(207 72% 78%);
	}

	.diary-paths--signed-in .diary-start-text {
		gap: 0.28rem;
	}

	.diary-paths--signed-in .diary-start-copy {
		line-height: 1.55;
	}

	.diary-paths--signed-in .diary-start-button {
		min-width: 10.25rem;
		min-height: 2.8rem;
		padding-inline: 1.55rem;
	}

	.diary-paths--signed-in .diary-start-secondary {
		align-items: center;
		gap: 0.35rem 0.55rem;
		margin-top: 0.1rem;
	}

	.diary-paths--signed-in .diary-start-secondary-action {
		min-height: 2.75rem;
		padding: 0.45rem 0.15rem;
	}

	.progress-handoff {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.85rem;
		padding: 1rem 1.1rem;
		background: hsl(var(--surface-soft));
	}

	.progress-handoff-icon {
		display: grid;
		width: 2.55rem;
		height: 2.55rem;
		place-items: center;
		border-radius: 0.85rem;
		background: var(--primary-soft);
		color: var(--primary);
	}

	.progress-handoff-copy {
		min-width: 0;
	}

	.progress-handoff-copy h2,
	.progress-handoff-copy p {
		margin: 0;
	}

	.progress-handoff-copy h2 {
		font-size: 1.02rem;
	}

	.progress-handoff-copy p {
		margin-top: 0.22rem;
		font-size: 0.88rem;
		line-height: 1.5;
		color: hsl(var(--muted-foreground));
	}

	.progress-handoff-action {
		min-height: 2.75rem;
		white-space: nowrap;
	}

	:global(.dark) .diary-paths--signed-in {
		background: hsl(216 25% 14%);
		box-shadow: 0 10px 24px rgba(0, 0, 0, 0.18);
	}

	.diary-path-grid {
		display: grid;
		gap: 0.65rem;
	}

	.diary-path-grid--single {
		grid-template-columns: minmax(0, 34rem);
	}

	.daily-question-panel {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		border-color: rgba(96, 165, 250, 0.2);
		background:
			linear-gradient(135deg, rgba(219, 234, 254, 0.64), rgba(255, 255, 255, 0.86)),
			hsl(var(--surface));
	}

	.daily-question-panel h2,
	.daily-question-panel p {
		margin: 0;
	}

	.daily-question-panel h2 {
		margin-top: 0.32rem;
		font-size: 1.08rem;
		line-height: 1.45;
	}

	.daily-question-panel .auth-muted {
		margin-top: 0.28rem;
		font-size: 0.88rem;
		line-height: 1.55;
	}

	.daily-question-kicker {
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: hsl(var(--muted-foreground));
	}

	.daily-question-skeleton {
		margin-top: 0.4rem;
		width: min(100%, 20rem);
		height: 1.5rem;
		border-radius: var(--radius-input);
		background: linear-gradient(
			90deg,
			hsl(var(--surface-muted)),
			rgba(96, 165, 250, 0.16),
			hsl(var(--surface-muted))
		);
		background-size: 200% 100%;
		animation: daily-question-loading 1.2s ease-in-out infinite;
	}

	.daily-question-error {
		margin-top: 0.35rem;
		font-size: 0.84rem;
		color: hsl(var(--error-foreground));
	}

	@keyframes daily-question-loading {
		from {
			background-position: 100% 0;
		}

		to {
			background-position: -100% 0;
		}
	}

	.diary-editor-panel {
		padding: clamp(1.15rem, 2vw, 1.65rem);
	}

	.editor-shell {
		width: min(100%, 760px);
		margin: 0 auto;
		display: grid;
		gap: 1rem;
	}

	.editor-head {
		display: grid;
		gap: 0.45rem;
		text-align: center;
	}

	.editor-kicker {
		margin: 0;
		font-size: 0.74rem;
		font-weight: 700;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: hsl(var(--muted-foreground));
	}

	.editor-title {
		margin: 0;
		font-size: clamp(1.55rem, 1.15rem + 1vw, 2.1rem);
		letter-spacing: -0.03em;
	}

	.editor-intro,
	.editor-support,
	.editor-date,
	.editor-note {
		margin: 0;
	}

	.editor-intro {
		font-size: 0.95rem;
		line-height: 1.7;
		color: hsl(var(--foreground) / 0.82);
	}

	.editor-support {
		font-size: 0.84rem;
		line-height: 1.6;
	}

	.editor-date {
		justify-self: center;
		padding: 0.42rem 0.8rem;
		border-radius: var(--radius-pill);
		border: 1px solid hsl(var(--border));
		background: hsl(var(--surface));
		font-size: 0.78rem;
		font-weight: 600;
		letter-spacing: 0.03em;
		text-transform: capitalize;
		color: hsl(var(--muted-foreground));
	}

	.editor-card {
		min-inline-size: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0;
		border-radius: calc(var(--radius-card) + 2px);
		border: 1px solid hsl(var(--border));
		background: hsl(var(--surface));
		box-shadow: 0 18px 40px var(--shadow-color);
		overflow: hidden;
	}

	/* Skrivytan är ett funktionellt formulärkort (textfält, humörreglage,
	   bilduppladdning), inte ett scen-/bildelement. Den mörka ytan hör
	   därför till mörkt läge. */
	:global(.dark) .editor-card {
		border-color: rgba(255, 255, 255, 0.08);
		background: linear-gradient(180deg, rgba(24, 28, 39, 0.98) 0%, rgba(15, 18, 28, 0.98) 100%);
		box-shadow:
			0 18px 40px rgba(15, 23, 42, 0.18),
			inset 0 1px 0 rgba(255, 255, 255, 0.03);
	}

	.editor-prompt-question {
		padding: 1rem 1.2rem;
		border-bottom: 1px solid hsl(var(--border));
		background: hsl(var(--surface-muted));
	}

	:global(.dark) .editor-prompt-question {
		border-bottom-color: rgba(255, 255, 255, 0.08);
		background: rgba(255, 255, 255, 0.025);
	}

	.editor-prompt-label {
		margin: 0 0 0.35rem;
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: hsl(var(--muted-foreground));
	}

	:global(.dark) .editor-prompt-label {
		color: rgba(226, 232, 240, 0.52);
	}

	.editor-prompt-question blockquote {
		margin: 0;
		padding-left: 0.75rem;
		border-left: 2px solid var(--primary-border-soft);
		color: hsl(var(--foreground));
		font-size: 0.93rem;
		line-height: 1.65;
	}

	:global(.dark) .editor-prompt-question blockquote {
		border-left-color: rgba(191, 219, 254, 0.35);
		color: rgba(226, 232, 240, 0.76);
	}

	.diary-path-card {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		padding: 1.1rem 1rem;
		border-radius: var(--radius-input);
		border: 1px solid var(--color-dashboard-border);
		background:
			linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(248, 250, 252, 0.94)),
			hsl(var(--surface));
		text-decoration: none;
		box-shadow: 0 10px 24px rgba(15, 23, 42, 0.08);
		transition: border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease, background-color 160ms ease;
	}

	/* Indigo — Skriv själv */
	.diary-path-card--write {
		background:
			linear-gradient(135deg, rgba(219, 234, 254, 0.98), rgba(239, 246, 255, 0.96)),
			hsl(220 55% 98%);
		border-color: rgba(59, 130, 246, 0.58);
		border-left: 4px solid hsl(214 72% 52%);
		box-shadow: 0 16px 34px rgba(37, 99, 235, 0.16);
	}

	/* Blå — Dagbok med olika stilar */
	.diary-path-card--preview {
		cursor: default;
	}

	.diary-path-card--write:hover:not(.diary-path-card--preview) {
		border-color: hsl(214 78% 68%);
		box-shadow: 0 14px 30px hsl(214 72% 44% / 0.18);
		transform: translateY(-1px);
	}

	.diary-path-card:focus-visible {
		outline: 2px solid rgba(191, 219, 254, 0.9);
		outline-offset: 2px;
	}

	/* Ikonbubblor */
	.path-icon-wrap {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.2rem;
		height: 2.2rem;
		border-radius: 0.5rem;
		margin-bottom: 0.35rem;
		flex-shrink: 0;
	}

	.path-icon-wrap--write {
		background: hsl(214 82% 92%);
		color: hsl(214 68% 36%);
	}

	.diary-path-badge {
		align-self: flex-start;
		margin-bottom: 0.1rem;
		padding: 0.18rem 0.48rem;
		border-radius: var(--radius-pill);
		background: rgba(29, 78, 216, 0.1);
		color: hsl(214 68% 34%);
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.02em;
	}

	.diary-path-title {
		font-size: 0.95rem;
		font-weight: 600;
		color: hsl(var(--foreground));
	}

	.diary-path-copy {
		font-size: 0.82rem;
		line-height: 1.55;
		color: hsl(var(--muted-foreground));
	}

	/* Mörkt läge */
	:global(.dark) .diary-path-card--write {
		background:
			linear-gradient(135deg, rgba(37, 99, 235, 0.28), rgba(15, 23, 42, 0.94)),
			hsl(222 24% 13%);
		border-color: rgba(96, 165, 250, 0.52);
		border-left: 3px solid hsl(214 72% 62%);
		box-shadow: 0 16px 34px rgba(37, 99, 235, 0.22);
	}

	:global(.dark) .daily-question-panel {
		border-color: rgba(96, 165, 250, 0.2);
		background:
			linear-gradient(135deg, rgba(30, 41, 59, 0.9), rgba(15, 23, 42, 0.94)),
			hsl(var(--surface));
	}

	:global(.dark) .path-icon-wrap--write {
		background: hsl(214 34% 22%);
		color: hsl(214 78% 72%);
	}

	:global(.dark) .diary-path-badge {
		background: rgba(147, 197, 253, 0.16);
		color: hsl(214 88% 80%);
	}

	.diary-side {
		display: grid;
		gap: 0.85rem;
		min-width: 0;
		order: 0;
	}

	.diary-input {
		width: 100%;
		margin-top: 0.8rem;
		padding: 0.75rem 0.85rem;
		border-radius: var(--radius-input);
		border: 1px solid hsl(var(--border));
		background: hsl(var(--surface));
		color: hsl(var(--foreground));
		resize: vertical;
	}

	.diary-input:focus {
		border-color: var(--primary, #436e8f);
		outline: none;
	}

	.diary-input::placeholder {
		color: hsl(var(--muted-foreground));
	}

	.diary-input--editor {
		margin-top: 0;
		padding: 1.2rem 1.2rem 1.35rem;
		border: 0;
		border-top: 1px solid hsl(var(--border));
		border-radius: 0;
		background: transparent;
		color: hsl(var(--foreground));
		font-size: 0.98rem;
		line-height: 1.8;
		min-height: 18rem;
		resize: vertical;
	}

	:global(.dark) .diary-input--editor {
		border-top-color: rgba(255, 255, 255, 0.08);
		color: rgba(248, 250, 252, 0.96);
	}

	.diary-input--editor:focus {
		border-color: transparent;
		outline: none;
		box-shadow: inset 0 0 0 2px var(--focus-ring);
	}

	:global(.dark) .diary-input--editor:focus {
		box-shadow: inset 0 0 0 1px rgba(94, 234, 212, 0.28);
	}

	.diary-input--editor::placeholder {
		color: hsl(var(--muted-foreground));
	}

	:global(.dark) .diary-input--editor::placeholder {
		color: rgba(226, 232, 240, 0.48);
	}

	.mood-field {
		margin-top: 0.8rem;
		display: grid;
		gap: 0.3rem;
	}

	.mood-current {
		margin: 0;
		font-size: 0.84rem;
		font-weight: 600;
		color: hsl(var(--foreground));
	}

	.mood-meaning {
		margin: 0;
		font-size: 0.82rem;
	}

	.mood-slider {
		width: 100%;
		height: 0.45rem;
		appearance: none;
		background: hsl(var(--surface-muted));
		border: 1px solid hsl(var(--border));
		border-radius: var(--radius-pill);
	}

	.mood-slider:focus-visible {
		outline: 2px solid hsl(var(--foreground) / 0.16);
		outline-offset: 2px;
	}

	.mood-slider::-webkit-slider-runnable-track {
		height: 0.45rem;
		background: hsl(var(--surface-muted));
		border-radius: var(--radius-pill);
	}

	.mood-slider::-webkit-slider-thumb {
		appearance: none;
		width: 1rem;
		height: 1rem;
		margin-top: -0.34rem;
		border-radius: 999px;
		background: var(--primary, #436e8f);
		border: 2px solid hsl(var(--surface));
		box-shadow: 0 0 0 1px hsl(var(--border));
		cursor: pointer;
	}

	.mood-slider::-moz-range-track {
		height: 0.45rem;
		background: hsl(var(--surface-muted));
		border-radius: var(--radius-pill);
		border: 0;
	}

	.mood-slider::-moz-range-thumb {
		width: 1rem;
		height: 1rem;
		border-radius: 999px;
		background: var(--primary, #436e8f);
		border: 2px solid hsl(var(--surface));
		box-shadow: 0 0 0 1px hsl(var(--border));
		cursor: pointer;
	}

	.mood-anchors {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		font-size: 0.75rem;
	}

	.mood-clear {
		justify-self: start;
		border: 0;
		background: transparent;
		padding: 0;
		font-size: 0.78rem;
		text-decoration: underline;
		text-underline-offset: 2px;
		cursor: pointer;
	}

	.mood-clear:disabled {
		opacity: 0.45;
		cursor: default;
		text-decoration: none;
	}

	.mood-clear:focus-visible {
		border-radius: 6px;
		outline: 2px solid hsl(var(--foreground) / 0.18);
		outline-offset: 1px;
	}

	.editor-mood-field {
		margin-top: 0;
		padding: 1rem 1.2rem 1.1rem;
		background: rgba(255, 255, 255, 0.02);
	}

	.editor-card .mood-current,
	.editor-card .text-sm:not(.auth-muted) {
		color: hsl(var(--foreground));
	}

	:global(.dark) .editor-card .mood-current,
	:global(.dark) .editor-card .text-sm:not(.auth-muted) {
		color: rgba(248, 250, 252, 0.96);
	}

	.editor-card .auth-muted,
	.editor-card .mood-meaning,
	.editor-card .mood-anchors,
	.editor-card .mood-clear {
		color: hsl(var(--muted-foreground));
	}

	:global(.dark) .editor-card .auth-muted,
	:global(.dark) .editor-card .mood-meaning,
	:global(.dark) .editor-card .mood-anchors,
	:global(.dark) .editor-card .mood-clear {
		color: rgba(226, 232, 240, 0.68);
	}

	.editor-card .mood-slider {
		background: hsl(var(--surface-muted));
		border-color: hsl(var(--border));
	}

	.editor-card .mood-slider::-webkit-slider-runnable-track,
	.editor-card .mood-slider::-moz-range-track {
		background: hsl(var(--surface-muted));
	}

	:global(.dark) .editor-card .mood-slider {
		background: rgba(255, 255, 255, 0.08);
		border-color: rgba(255, 255, 255, 0.08);
	}

	:global(.dark) .editor-card .mood-slider::-webkit-slider-runnable-track,
	:global(.dark) .editor-card .mood-slider::-moz-range-track {
		background: rgba(255, 255, 255, 0.08);
	}

	.actions-row {
		margin-top: 0.95rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}

	.error-copy {
		color: hsl(var(--error-foreground));
	}

	.editor-actions {
		justify-content: center;
		align-items: center;
	}

	.editor-primary {
		min-width: 12.5rem;
		padding-inline: 1.35rem;
		padding-block: 0.75rem;
		font-size: 0.96rem;
		box-shadow: 0 10px 24px rgba(15, 118, 110, 0.16);
	}

	.editor-secondary {
		background: hsl(var(--surface-soft));
	}

	.save-again-action {
		border-color: transparent;
		background: transparent;
		color: hsl(var(--muted-foreground));
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.diary-flow {
		display: grid;
		gap: 0.5rem;
		min-width: 0;
		width: 100%;
	}

	/* ── Kalenderfilter-knapp i flow-heading ── */
	.cal-inline-clear {
		border: none;
		background: transparent;
		padding: 0 0 0 0.4rem;
		font-size: inherit;
		color: hsl(var(--muted-foreground));
		text-decoration: underline;
		text-underline-offset: 2px;
		cursor: pointer;
	}

	.cal-inline-clear:hover {
		color: hsl(var(--foreground));
	}

	/* ── Bilduppladdning i editor ── */
	.image-upload-row {
		padding: 0.65rem 1rem 0.75rem;
		border-top: 1px solid hsl(var(--border) / 0.5);
		display: grid;
		gap: 0.4rem;
	}

	.image-upload-label {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.83rem;
		color: hsl(var(--muted-foreground));
		cursor: pointer;
		text-decoration: underline;
		text-underline-offset: 2px;
		width: fit-content;
		transition: color 130ms ease;
	}

	.image-upload-label:hover {
		color: hsl(var(--foreground));
	}

	.image-input-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border-width: 0;
	}

	.image-preview-wrap {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		flex-wrap: wrap;
	}

	.image-preview {
		max-width: 100%;
		max-height: 10rem;
		border-radius: var(--radius-input);
		object-fit: cover;
		border: 1px solid hsl(var(--border));
	}

	.image-remove-btn {
		border: none;
		background: transparent;
		padding: 0;
		font-size: 0.82rem;
		color: hsl(var(--muted-foreground));
		text-decoration: underline;
		text-underline-offset: 2px;
		cursor: pointer;
		align-self: flex-end;
	}

	.image-remove-btn:hover {
		color: hsl(var(--foreground));
	}

	.image-upload-status {
		margin: 0;
		font-size: 0.82rem;
		align-self: flex-end;
	}

	.image-upload-error {
		margin: 0;
		font-size: 0.82rem;
		color: hsl(var(--error-foreground));
	}

	/* ── Bild i inläggskort ── */
	.entry-image {
		display: block;
		max-width: 100%;
		max-height: 22rem;
		border-radius: var(--radius-input);
		object-fit: cover;
		margin-top: 0.6rem;
		border: 1px solid hsl(var(--border));
	}

	.flow-heading {
		scroll-margin-top: 7rem;
		margin: 0.1rem 0 0;
		font-size: 0.82rem;
	}

	/* ── Kompakt kalender i sidebaren ── */
	.diary-side-calendar {
		position: relative;
		width: 100%;
		min-width: 0;
		max-width: 100%;
	}

	.diary-side-calendar :global(.diary-calendar) {
		position: static;
		width: 100%;
		max-width: 100%;
		box-sizing: border-box;
		overflow: hidden;
		padding: 0.75rem;
		gap: 0.5rem;
	}

	.diary-side-calendar :global(.cal-header) {
		gap: 0.35rem;
	}

	.diary-side-calendar :global(.cal-month-label) {
		font-size: 0.84rem;
	}

	.diary-side-calendar :global(.cal-month-count) {
		font-size: 0.66rem;
		padding: 0.08rem 0.38rem;
	}

	.diary-side-calendar :global(.cal-nav-btn) {
		width: 1.7rem;
		height: 1.7rem;
	}

	.diary-side-calendar :global(.cal-weekdays) {
		gap: 0.1rem;
	}

	.diary-side-calendar :global(.cal-wd) {
		font-size: 0.62rem;
		padding-bottom: 0.1rem;
	}

	.diary-side-calendar :global(.cal-grid) {
		gap: 0.12rem;
	}

	.diary-side-calendar :global(.cal-day) {
		min-height: 1.7rem;
		border-radius: 6px;
	}

	.diary-side-calendar :global(.cal-day-num) {
		font-size: 0.72rem;
	}

	.diary-side-calendar :global(.cal-dot) {
		width: 3px;
		height: 3px;
	}

	.diary-side-calendar :global(.cal-filter-hint) {
		font-size: 0.74rem;
		gap: 0.3rem;
	}

	.diary-side-calendar :global(.cal-clear-btn) {
		font-size: 0.74rem;
	}

	.diary-entries {
		display: grid;
		grid-template-columns: 1fr;
		gap: 1rem;
		min-width: 0;
		width: 100%;
	}

	.load-more-entries {
		margin-top: 0.85rem;
		width: 100%;
		justify-content: center;
	}

	.diary-pagination {
		margin-top: 0.85rem;
		display: grid;
		gap: 0.55rem;
	}

	.diary-pagination-count {
		margin: 0;
		font-size: 0.82rem;
		text-align: center;
	}

	.diary-pagination-controls {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.65rem;
		flex-wrap: wrap;
	}

	.diary-pagination-page {
		font-size: 0.86rem;
	}

	.diary-entry {
		display: grid;
		gap: 0.65rem;
		padding: 1rem;
		border: 1px solid var(--color-dashboard-border);
		border-radius: 0.95rem;
		background: hsl(var(--surface));
		box-shadow: 0 8px 22px var(--shadow-color);
		transition: border-color 160ms ease, box-shadow 160ms ease;
	}

	/* Kortets mörka yta hör till mörkt läge. I ljust läge ärver texten
	 * hsl(var(--foreground)), som är nästan svart och tidigare hamnade på
	 * den mörka bakgrunden. */
	:global(.dark) .diary-entry {
		background: linear-gradient(145deg, rgba(30, 41, 59, 0.94), rgba(17, 24, 39, 0.95));
		box-shadow: 0 8px 22px rgba(2, 6, 23, 0.14);
	}

	.diary-entry:hover {
		border-color: color-mix(in srgb, var(--color-dashboard-border) 76%, #bfdbfe 24%);
		box-shadow: 0 12px 28px rgba(2, 6, 23, 0.2);
	}

	.entry-teaser-meta {
		display: flex;
		align-items: center;
		gap: 0.35rem 0.65rem;
		flex-wrap: wrap;
	}

	.entry-date,
	.entry-mood {
		margin: 0;
		font-size: 0.78rem;
	}

	.entry-date {
		letter-spacing: 0.01em;
		text-transform: uppercase;
		font-weight: 700;
		color: hsl(var(--muted-foreground));
	}

	.entry-title {
		margin: 0;
		font-size: 1.04rem;
		font-weight: 700;
		line-height: 1.35;
		color: hsl(var(--foreground));
	}

	.entry-prompt-question {
		display: grid;
		gap: 0.25rem;
		padding: 0.65rem 0.75rem;
		border-left: 2px solid rgba(191, 219, 254, 0.28);
		border-radius: 0.55rem;
		background: rgba(255, 255, 255, 0.025);
	}

	.entry-prompt-question p {
		margin: 0;
		font-size: 0.74rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: hsl(var(--muted-foreground));
	}

	.entry-prompt-question blockquote {
		margin: 0;
		color: hsl(var(--muted-foreground));
		font-size: 0.88rem;
		line-height: 1.55;
	}

	.entry-excerpt,
	.entry-fulltext {
		margin: 0;
		font-size: 0.92rem;
		line-height: 1.65;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}

	.entry-excerpt {
		color: hsl(var(--muted-foreground));
	}

	.linked-entry {
		display: grid;
		gap: 0.6rem;
	}

	.linked-entry-label {
		margin: 0;
		font-size: 0.82rem;
		font-weight: 600;
		letter-spacing: 0.02em;
	}

	.linked-entry-back {
		display: inline-block;
		margin-top: 0.5rem;
		font-size: 0.9rem;
		color: hsl(var(--primary));
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.entry-read-more {
		justify-self: start;
		border: 0;
		border-radius: 999px;
		background: hsl(var(--primary) / 0.1);
		padding: 0.28rem 0.62rem;
		font-family: var(--font-heading);
		font-size: 0.86rem;
		font-weight: 700;
		color: hsl(var(--primary));
		text-decoration: none;
		cursor: pointer;
	}

	.entry-read-more:hover,
	.entry-read-more:focus-visible {
		background: hsl(var(--primary) / 0.16);
		color: hsl(var(--foreground));
	}

	.entry-markdown {
		line-height: 1.65;
		overflow-wrap: anywhere;
	}

	.entry-markdown :global(p),
	.entry-markdown :global(ul),
	.entry-markdown :global(ol),
	.entry-markdown :global(blockquote),
	.entry-markdown :global(pre) {
		margin: 0.55rem 0 0;
	}

	.entry-markdown :global(p:first-child),
	.entry-markdown :global(ul:first-child),
	.entry-markdown :global(ol:first-child),
	.entry-markdown :global(blockquote:first-child),
	.entry-markdown :global(pre:first-child),
	.entry-markdown :global(h2:first-child),
	.entry-markdown :global(h3:first-child) {
		margin-top: 0;
	}

	.entry-markdown :global(ul),
	.entry-markdown :global(ol) {
		padding-left: 1.1rem;
	}

	.entry-markdown :global(li + li) {
		margin-top: 0.2rem;
	}

	.entry-markdown :global(strong) {
		font-weight: 700;
	}

	.entry-markdown :global(em) {
		font-style: italic;
	}

	.entry-markdown :global(h2),
	.entry-markdown :global(h3) {
		margin: 0.75rem 0 0;
		font-size: 0.98rem;
		line-height: 1.35;
	}

	.entry-markdown :global(blockquote) {
		padding-left: 0.8rem;
		border-left: 3px solid hsl(var(--border));
		color: hsl(var(--muted-foreground));
	}

	.entry-markdown :global(code) {
		padding: 0.08rem 0.25rem;
		border-radius: 0.35rem;
		background: hsl(var(--surface-soft));
		font-size: 0.9em;
	}

	.entry-markdown :global(pre) {
		max-width: 100%;
		overflow-x: auto;
		padding: 0.65rem;
		border-radius: var(--radius-input);
		background: hsl(var(--surface-soft));
	}

	.entry-markdown :global(pre code) {
		padding: 0;
		background: transparent;
	}

	:global(.dark) .diary-entry:hover {
		box-shadow: 0 12px 30px rgba(0, 0, 0, 0.32);
	}

	.entry-actions {
		margin-top: 0.6rem;
		display: flex;
		align-items: center;
		gap: 0.45rem;
	}

	.entry-action-btn {
		border: 0;
		background: transparent;
		padding: 0;
		font-size: 0.82rem;
		color: hsl(var(--muted-foreground));
		text-decoration: underline;
		text-underline-offset: 2px;
		cursor: pointer;
	}

	.entry-action-btn:hover {
		color: hsl(var(--foreground));
	}

	.entry-action-btn:disabled {
		opacity: 0.4;
		cursor: default;
		text-decoration: none;
	}

	.entry-action-sep {
		font-size: 0.75rem;
		color: hsl(var(--muted-foreground) / 0.45);
		user-select: none;
	}

	.entry-edit-form {
		margin-top: 0.55rem;
		display: grid;
		gap: 0.6rem;
	}

	.entry-edit-textarea {
		width: 100%;
		padding: 0.65rem 0.75rem;
		border-radius: var(--radius-input);
		border: 1px solid hsl(var(--border));
		background: hsl(var(--surface));
		color: hsl(var(--foreground));
		font: inherit;
		font-size: 0.9rem;
		line-height: 1.6;
		resize: vertical;
	}

	.entry-edit-textarea:focus {
		border-color: var(--primary, #436e8f);
		outline: none;
	}

	.entry-edit-textarea::placeholder {
		color: hsl(var(--muted-foreground));
	}

	.entry-edit-mood {
		display: grid;
		gap: 0.3rem;
	}

	.edit-mood-label {
		margin: 0;
		font-size: 0.82rem;
	}

	.entry-edit-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.edit-error {
		margin: 0;
		font-size: 0.82rem;
		color: hsl(var(--error-foreground));
	}

	.entry-delete-confirm {
		margin-top: 0.75rem;
		padding: 0.75rem 0.8rem;
		border: 1px solid hsl(var(--border));
		border-radius: var(--radius-input);
		background: hsl(var(--surface-soft));
	}

	.entry-delete-confirm h3 {
		margin: 0;
		font-size: 0.94rem;
	}

	.entry-delete-confirm p {
		margin: 0.45rem 0 0;
		font-size: 0.85rem;
		color: hsl(var(--muted-foreground));
		line-height: 1.55;
	}

	.entry-delete-actions {
		margin-top: 0.75rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.delete-error {
		margin: 0.5rem 0 0;
		font-size: 0.82rem;
		color: hsl(var(--error-foreground));
	}

	:global(.auth-page:has(.diary-layout) .auth-subnav) {
		border-color: rgba(96, 165, 250, 0.18);
		background:
			linear-gradient(135deg, rgba(219, 234, 254, 0.55), rgba(238, 242, 255, 0.5)),
			hsl(var(--surface));
		box-shadow: 0 10px 24px rgba(15, 23, 42, 0.06);
	}

	:global(.auth-page:has(.diary-layout) .auth-subnav-link) {
		color: hsl(var(--foreground) / 0.68);
	}

	:global(.auth-page:has(.diary-layout) .auth-subnav-link:hover) {
		color: hsl(var(--foreground));
		background: rgba(255, 255, 255, 0.62);
	}

	:global(.auth-page:has(.diary-layout) .auth-subnav-link.active) {
		color: hsl(222 47% 20%);
		background:
			linear-gradient(135deg, rgba(219, 234, 254, 0.96), rgba(255, 255, 255, 0.86));
		border-color: rgba(96, 165, 250, 0.38);
		box-shadow:
			0 8px 18px rgba(37, 99, 235, 0.1),
			inset 0 1px 0 rgba(255, 255, 255, 0.7);
	}

	:global(.dark .auth-page:has(.diary-layout) .auth-subnav) {
		border-color: rgba(96, 165, 250, 0.22);
		background:
			linear-gradient(135deg, rgba(30, 41, 59, 0.88), rgba(15, 23, 42, 0.92)),
			hsl(var(--surface));
	}

	:global(.dark .auth-page:has(.diary-layout) .auth-subnav-link.active) {
		color: hsl(210 40% 96%);
		background:
			linear-gradient(135deg, rgba(37, 99, 235, 0.34), rgba(79, 70, 229, 0.24));
		border-color: rgba(96, 165, 250, 0.38);
	}

	@media (max-width: 760px) {
		:global(.auth-page:has(.diary-layout)) {
			padding-inline: 0.55rem;
		}

		:global(.auth-page:has(.diary-layout) .auth-shell) {
			gap: 0.6rem;
		}

		:global(.auth-page:has(.diary-layout) .auth-hero p) {
			display: none;
		}

		:global(.auth-page:has(.diary-layout) .auth-subnav) {
			gap: 0.2rem;
			padding: 0.2rem;
			overflow-x: auto;
			flex-wrap: nowrap;
		}

		:global(.auth-page:has(.diary-layout) .auth-subnav-link) {
			flex: 0 0 auto;
			min-width: 5.8rem;
			padding: 0.42rem 0.55rem;
			font-size: 0.8rem;
		}

		.diary-layout,
		.diary-main,
		.diary-side {
			gap: 0.55rem;
		}

		.diary-paths {
			padding: 0.75rem;
			gap: 0.35rem;
		}

		.diary-paths h2 {
			font-size: 0.98rem;
		}

		.diary-paths > p,
		.diary-path-copy,
		.editor-kicker,
		.editor-intro,
		.editor-support,
		.editor-note,
		.mood-meaning,
		.mood-anchors {
			display: none;
		}

		/* Ikon och rubrik på egen rad, knappen i full bredd under. Ingen
		   horisontell trängsel och full tryckyta. */
		.diary-start-primary {
			grid-template-columns: auto minmax(0, 1fr);
			gap: 0.6rem 0.7rem;
			margin-top: 0.55rem;
			padding: 0.8rem;
		}

		.diary-start-icon {
			width: 2.1rem;
			height: 2.1rem;
		}

		.diary-start-button {
			grid-column: 1 / -1;
			justify-self: stretch;
			width: 100%;
		}

		.diary-start-secondary {
			margin-top: 0.55rem;
			font-size: 0.82rem;
		}

		.diary-paths--signed-in {
			padding: 1rem;
			gap: 0.65rem;
		}

		.diary-paths--signed-in .diary-start-primary {
			margin-top: 0.2rem;
			padding: 0.95rem;
		}

		.diary-paths--signed-in .diary-start-guided {
			margin-top: 0.7rem;
		}

		.diary-paths--signed-in .diary-start-secondary {
			align-items: flex-start;
			flex-direction: column;
			gap: 0;
		}

		.diary-paths--signed-in .diary-start-secondary-action {
			min-height: 2.75rem;
		}

		.diary-path-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.45rem;
			margin-top: 0.35rem !important;
		}

		.diary-path-grid--single {
			grid-template-columns: minmax(0, 1fr);
		}

		.diary-path-card {
			padding: 0.7rem;
			min-height: 4.5rem;
		}

		.path-icon-wrap {
			width: 1.85rem;
			height: 1.85rem;
			margin-bottom: 0.15rem;
		}

		.diary-path-title {
			font-size: 0.86rem;
			line-height: 1.25;
		}

		.diary-path-badge {
			padding: 0.14rem 0.36rem;
			font-size: 0.62rem;
		}

		.diary-editor-panel {
			padding: 0.65rem;
		}

		.daily-question-panel {
			align-items: stretch;
			flex-direction: column;
			gap: 0.7rem;
			padding: 0.8rem;
		}

		.daily-question-panel .auth-button {
			width: 100%;
		}

		.editor-shell {
			gap: 0.55rem;
		}

		.editor-head {
			text-align: left;
			gap: 0.3rem;
		}

		.editor-title {
			font-size: 1.22rem;
		}

		.editor-date {
			justify-self: start;
			padding: 0;
			border: 0;
			background: transparent;
			font-size: 0.74rem;
		}

		.editor-mood-field {
			padding: 0.68rem 0.75rem;
			gap: 0.35rem;
		}

		.mood-current {
			font-size: 0.78rem;
		}

		.diary-input--editor {
			min-height: 11.5rem;
			padding: 0.85rem;
			font-size: 0.95rem;
			line-height: 1.65;
		}

		.image-upload-row {
			padding: 0.55rem 0.75rem;
		}

		.image-preview {
			max-height: 7rem;
		}

		.editor-actions {
			margin-top: 0.55rem;
			gap: 0.45rem;
		}

		.editor-primary,
		.editor-secondary,
		.entry-edit-actions .auth-button,
		.entry-delete-actions .auth-button {
			width: 100%;
			min-width: 0;
		}

		.progress-handoff {
			grid-template-columns: auto minmax(0, 1fr);
			padding: 0.85rem;
		}

		.progress-handoff-action {
			grid-column: 1 / -1;
			width: 100%;
		}

		:global(.diary-calendar) {
			gap: 0.45rem;
		}

		.diary-entries {
			gap: 0.8rem;
		}

		.diary-entry {
			padding: 0.85rem;
		}

		.entry-actions {
			gap: 0.35rem 0.55rem;
		}
	}

	@media (min-width: 900px) {
		.diary-layout {
			grid-template-columns: minmax(0, 1fr) minmax(280px, 340px);
			align-items: start;
			gap: 1.35rem;
		}

		.diary-path-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.diary-entries {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.diary-entry--expanded {
			grid-column: 1 / -1;
		}

		.diary-side {
			order: 0;
			position: sticky;
			top: 1rem;
		}
	}

	.diary-prompt-row {
		display: contents;
	}

	/* Desktop från 1024 px (lg): bara översikten blir bredare. Allt under
	 * brytpunkten ser ut som tidigare. Den delade .auth-shell i app.css rörs
	 * inte, bredden gäller bara sidor som har dagbokens layout. */
	@media (min-width: 1024px) {
		:global(.auth-page:has(.diary-layout) .auth-shell) {
			max-width: 1240px;
		}

		.diary-prompt-row {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: stretch;
			gap: 0.85rem;
		}

		/* I halv bredd får knappen en egen rad, som i mobilvyn. */
		.progress-handoff {
			grid-template-columns: auto minmax(0, 1fr);
			align-content: start;
		}

		.progress-handoff-action {
			grid-column: 1 / -1;
			justify-self: start;
		}

		.daily-question-panel {
			flex-direction: column;
			align-items: flex-start;
			justify-content: flex-start;
		}

		/* Korten sträcks inte till grannkortets höjd. Det var det som gav
		 * tomma luckor mellan texten och knapparna. */
		.diary-entries {
			align-items: start;
		}

		.diary-entry {
			align-content: start;
		}

		.entry-excerpt {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 3;
			line-clamp: 3;
			overflow: hidden;
		}

		/* Skrivfältet och läsvyn behåller en smal läsbredd, cirka 70 tecken. */
		.diary-editor-panel,
		.linked-entry {
			width: 100%;
			max-width: 70ch;
		}

		.diary-entry--expanded > * {
			max-width: 70ch;
		}
	}

	@media (min-width: 1280px) {
		.diary-entries {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
</style>
