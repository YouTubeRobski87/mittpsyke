<script lang="ts">
	import SEO from '$lib/components/SEO.svelte';
	import { watchDiaryAccess } from '$lib/watch-diary-access';
	import { onMount, untrack } from 'svelte';
	import { THEMES, THEME_STORAGE_KEY, getCachedTheme } from '$lib/theme';
	import { browser } from '$app/environment';
	import { afterNavigate, goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { LOAD_RETRY_LABEL, PROGRESS_LOAD_ERROR_MESSAGE, type LoadStatus } from '$lib/load-state';
	import AccountTeaser from '$lib/components/AccountTeaser.svelte';
	import ConsentGate from '$lib/components/ConsentGate.svelte';
	import type { HelpfulReminderState } from '$lib/progress-helpful-reminders';
	import PeriodObservations from '$lib/components/progress/PeriodObservations.svelte';
	import type { ProgressWindow } from '$lib/progress-window';
	import SummaryReflections from '$lib/components/progress/SummaryReflections.svelte';
	import PeriodSummaryCard from '$lib/components/progress/PeriodSummaryCard.svelte';
	import HelpfulReminders from '$lib/components/progress/HelpfulReminders.svelte';
	import ProgressTabs, { type ProgressTab } from '$lib/components/progress/ProgressTabs.svelte';
	import ProgressPeriodPicker from '$lib/components/ProgressPeriodPicker.svelte';
	import LighterDaysCard from '$lib/components/progress/LighterDaysCard.svelte';
	import ProgressExamplePreview from '$lib/components/progress/ProgressExamplePreview.svelte';
	import RecurringThemesCard from '$lib/components/progress/RecurringThemesCard.svelte';
	import {
		RECURRING_THEME_THRESHOLD_COPY,
		withoutRecurringThemeInsight,
		type RecurringTheme
	} from '$lib/progress-recurring-themes';
	import FramstegComprehensionCard from '$lib/components/progress/FramstegComprehensionCard.svelte';
	import type { LighterDaysView } from '$lib/progress-lighter-days-types';
	import {
		trackInsightOpened,
		trackProgressViewOpened
	} from '$lib/analytics';
	import {
		SENSITIVE_CONSENT_HEADER,
		SENSITIVE_CONSENT_VERSION,
		createHealthConsentRecord,
		grantSensitiveConsent,
		hasHealthConsentInMetadata
	} from '$lib/consent';
	import { supabase } from '$lib/supabase';
	import RecentPeriodChart from '$lib/components/RecentPeriodChart.svelte';
	import {
		toMoodSamples,
		type ChartPoint,
		type MoodSample,
		type PeriodDays
	} from '$lib/progress-recent-period';
	import {
		buildMoodTimelineView,
		EMPTY_MOOD_COPY
	} from '$lib/progress-reflection';
	import { buildWeekSummary } from '$lib/progress-week-summary';
	import { getProgressLowDataCopy } from '$lib/progress-low-data-copy';
	import { buildHalfYearView } from '$lib/progress-half-year';
	import {
		EMPTY_SUPPORT_VIEW,
		SUPPORT_INTRO_COPY,
		SUPPORT_LEARNING_COPY,
		SUPPORT_LEARNING_DETAIL,
		getExampleTopics,
		getExamplesForTopic,
		readSupportPreferences,
		recordSupportResponse,
		selectVisibleSuggestions,
		type SupportPreferences,
		type SupportResponse,
		type SupportSuggestion,
		type SupportView
	} from '$lib/progress-support';
	import {
		buildEveningPatterns,
		EVENING_THIN_COPY,
		type EveningPatternRow
	} from '$lib/evening-patterns';
	import { stockholmTodayKey } from '$lib/stockholm-date';
	import {
		DEFAULT_PROGRESS_PERIOD,
		DEFAULT_PROGRESS_TAB,
		progressHref,
		readProgressPeriod,
		readProgressTab
	} from '$lib/progress-url';
	import { Leaf, TrendingUp, Lightbulb, Calendar, Moon } from 'lucide-svelte';

	let { data } = $props<{ data: PageData }>();


	interface StreakData {
		currentStreak: number;
		longestStreak: number;
		lastEntryDate: string | null;
		lastEntryDaysAgo: number;
	}

	interface Milestone {
		id: string;
		category: 'firstSteps' | 'diary' | 'consistency' | 'time' | 'writingDepth';
		metric:
			| 'totalEntries'
			| 'longestStreak'
			| 'daysSinceJoined'
			| 'maxWordsInEntry'
			| 'maxWordsInDay'
			| 'totalWords';
		threshold: number;
		title?: string;
		description?: string;
		text: string;
		achieved: boolean;
		emoji: string;
		current: number;
		remaining: number;
		progressPercent: number;
		unit: 'inlägg' | 'dagar' | 'ord';
	}

	interface MilestoneSection {
		id: 'firstSteps' | 'diary' | 'consistency' | 'time' | 'writingDepth';
		title: string;
		milestones: Milestone[];
	}

	interface MilestonesResponse {
		achieved: Milestone[];
		sections: MilestoneSection[];
		nextMilestone: Milestone | null;
		totalEntries: number;
	}

	// Speglar exakt vad /api/diary/insights svarar. Endpointens kontraktstest
	// låser svaret till { analysis, support }, så inga andra fält får antas här.
	// Tidigare fanns aiSummary, bestDay, worstDay, insights och
	// emotionDistribution kvar i typen för en äldre presentation. Servern slutade
	// skicka dem, men typen påstod fortfarande att de fanns - och läsningen av
	// insights.length kastade därför TypeError så fort analysen laddats.
	interface InsightsResponse {
		analysis: ProgressAnalysisResponse;
		// Underlaget till "Kanske värt att prova". Byggs deterministiskt av samma
		// rader som analysen och följer med i samma svar.
		support?: SupportView | null;
		// "Det som ofta fanns med under lättare dagar", med underlaget per tema.
		lighterDays?: LighterDaysView | null;
	}

	interface ProgressInsight {
		id: string;
		category: string;
		title: string;
		description: string;
		evidence: string;
		confidence: 'strong' | 'moderate';
		rank: number;
	}

	interface ProgressAnalysisResponse {
		comparison: import('$lib/progress-mood').PeriodComparison | null;
		windows?: ProgressWindow[];
		periodDays: PeriodDays;
		periodLabel: string;
		longPeriodSummary: string | null;
		coverage: {
			periodStart: string;
			periodEnd: string;
			entryCount: number;
			firstDate: string | null;
			latestDate: string | null;
			textEntryCount: number;
			activeDays: number;
			activeWeeks: number;
			coveredWeeks: number;
			coveredMonths: number;
			sparsePeriods: { id: string; label: string; kind: 'week' | 'month'; status: 'thin' | 'missing'; entryCount: number; activeDays: number }[];
			truncated: boolean;
		};
		moodSummary: { entryCount: number; activeDays: number; activeWeeks: number; mean: number | null; median: number | null; min: number | null; max: number | null; standardDeviation: number | null; lowShare: number | null; middleShare: number | null; highShare: number | null };
		monthly: { month: string; label: string; entryCount: number; activeDays: number; status: 'sufficient' | 'thin' | 'missing'; mean: number | null; median: number | null; standardDeviation: number | null }[];
		insights: ProgressInsight[];
		halfYearSummary: ProgressInsight[];
		// Högst tre återkommande teman med datum och ordagranna utdrag.
		recurringThemes?: RecurringTheme[];
		relevantEntryCount?: number;
		lowConfidence?: boolean;
	}

	interface HeatmapResponse {
		data?: Record<string, number>;
		error?: string;
		totalEntries?: number;
	}

	interface MoodTimelineResponse {
		evening?: { rows: EveningPatternRow[]; status: 'complete' | 'limited' | 'error' };
		truncated?: boolean;
		success?: boolean;
		data?: { date?: unknown; mood?: unknown }[];
	}

	interface ProgressCachePayload {
		streak: StreakData | null;
		milestones: MilestonesResponse | null;
		heatmap: HeatmapResponse | null;
		moodTimeline: MoodTimelineResponse | null;
	}

	interface PageData {
		streak: StreakData | null;
		milestones: MilestonesResponse | null;
		weeklyEntries: number;
		entryCount: number;
		// 'error' när servern inte kunde läsa antalet inlägg. Saknas = 'ready'.
		entriesStatus?: LoadStatus;
		heatmapData?: Record<string, number>;
		heatmapError?: string;
		profileTheme?: keyof typeof THEMES | null;
		isAnonymous?: boolean;
		helpfulReminderAccount?: { id: string; reminders: HelpfulReminderState[] | null };
	}

	const ANONYMOUS_PREVIEW_STREAK: StreakData = {
		currentStreak: 0,
		longestStreak: 0,
		lastEntryDate: null,
		lastEntryDaysAgo: 0
	};
	function previewDateKey(daysAgo: number) {
		const date = new Date();
		date.setDate(date.getDate() - daysAgo);
		return date.toISOString().split('T')[0];
	}

	function buildAnonymousPreviewHeatmap() {
		return [2, 3, 6, 9, 10, 15, 18, 22, 29, 36, 39, 45, 52, 58].reduce(
			(map, daysAgo, index) => {
				map[previewDateKey(daysAgo)] = (index % 3) + 1;
				return map;
			},
			{} as Record<string, number>
		);
	}

	function createPreviewMilestone(
		milestone: Pick<Milestone, 'id' | 'category' | 'metric' | 'threshold' | 'text'> &
			Partial<Milestone>
	): Milestone {
		return {
			title: milestone.title,
			description: milestone.description,
			emoji: milestone.emoji ?? '',
			achieved: milestone.achieved ?? false,
			current: milestone.current ?? 0,
			remaining: milestone.remaining ?? 0,
			progressPercent: milestone.progressPercent ?? 0,
			unit: milestone.unit ?? 'inlägg',
			...milestone
		};
	}

	const PREVIEW_FIRST_STEP = createPreviewMilestone({
		id: 'preview-first-step',
		category: 'firstSteps',
		metric: 'totalEntries',
		threshold: 1,
		text: 'Ett första varsamt avtryck.',
		description: 'En första rad fick finnas kvar.',
		achieved: true,
		current: 18,
		progressPercent: 100,
		unit: 'inlägg'
	});
	const PREVIEW_RETURNING = createPreviewMilestone({
		id: 'preview-returning',
		category: 'consistency',
		metric: 'longestStreak',
		threshold: 3,
		text: 'Platsen fick känna igen dig igen.',
		description: 'Flera små återkomster har börjat skapa rytm.',
		achieved: true,
		current: 6,
		progressPercent: 100,
		unit: 'dagar'
	});
	const PREVIEW_DEEPER_TEXT = createPreviewMilestone({
		id: 'preview-deeper-text',
		category: 'writingDepth',
		metric: 'maxWordsInEntry',
		threshold: 250,
		text: 'En tanke fick ta mer plats.',
		description: 'Ibland blir några rader lite mer sammanhängande.',
		achieved: true,
		current: 340,
		progressPercent: 100,
		unit: 'ord'
	});
	const PREVIEW_NEXT_STEP = createPreviewMilestone({
		id: 'preview-next-step',
		category: 'diary',
		metric: 'totalEntries',
		threshold: 25,
		text: 'Fler små stunder kan få landa här.',
		description: 'Trädgården får växa långsamt när du återvänder.',
		achieved: false,
		current: 18,
		remaining: 7,
		progressPercent: 72,
		unit: 'inlägg'
	});
	const ANONYMOUS_PREVIEW_MILESTONES: MilestonesResponse = {
		achieved: [],
		sections: [],
		nextMilestone: null,
		totalEntries: 0
	};

	// Utloggad vy använder aldrig exempelvärden som kan uppfattas som användarens.
	const ANONYMOUS_PREVIEW_MOOD_SAMPLES: MoodSample[] = [];

	// ── Theme ──

	let profileTheme = $state<keyof typeof THEMES>(getCachedTheme());
	const isAnonymous = $derived(Boolean(data.isAnonymous));
	const currentTheme = $derived(THEMES[profileTheme] ?? THEMES.neutral);
	const themeStyle = $derived(
		`--theme-accent: ${currentTheme.accent}; --theme-bg: ${currentTheme.bg};`
	);
	$effect(() => {
		const nextProfileTheme = data.profileTheme;
		if (nextProfileTheme && THEMES[nextProfileTheme]) {
			profileTheme = nextProfileTheme;
		}
	});

	// ── Props + State ──
	let loadedStreakData = $state<StreakData | null>({
		currentStreak: 0,
		longestStreak: 0,
		lastEntryDate: null,
		lastEntryDaysAgo: 0
	});
	let loadedMilestonesData = $state<MilestonesResponse | null>({
		achieved: [],
		sections: [],
		nextMilestone: null,
		totalEntries: 0
	});
	let loadedWeeklyEntries = $state(0);
	let loadedEntryCount = $state(0);
	let loadedActiveDays = $state(0);
	let loadedHeatmapData = $state<Record<string, number>>({});
	let loadedMoodSamples = $state<MoodSample[]>([]);
	let timelineNotice = $state('');
	let evening = $state<MoodTimelineResponse['evening']>();
	const eveningNotice = $derived(evening?.status === 'error'
		? 'Det gick inte att läsa kvällarna just nu.'
		: evening?.status === 'limited' ? 'Alla kvällar kunde inte hämtas. Därför visas ingen jämförelse.' : '');
	let selectedTab = $state<ProgressTab | null>(null);
	// Flik och period läses ur adressen (?tab=, ?period=) så att valet finns kvar
	// när användaren går till en anteckning och tillbaka. Utan flik visas Mina
	// insikter, samma standardvy för gäst och inloggad.
	const linkedTab = $derived(readProgressTab(page.url.searchParams));
	const activeTab: ProgressTab = $derived(selectedTab ?? linkedTab ?? DEFAULT_PROGRESS_TAB);
	// untrack: bara startvärdet. Senare navigeringar synkas i afterNavigate nedan.
	let selectedPeriod = $state<PeriodDays>(
		untrack(() => readProgressPeriod(page.url.searchParams) ?? DEFAULT_PROGRESS_PERIOD)
	);

	afterNavigate(() => {
		selectedTab = null;
		// En navigering till en annan adress för Framsteg (t.ex. bakåt i historiken)
		// tar med sig sin period. Efter våra egna adressbyten är den redan densamma.
		const linkedPeriod = readProgressPeriod(page.url.searchParams) ?? DEFAULT_PROGRESS_PERIOD;
		if (linkedPeriod !== selectedPeriod) applyPeriod(linkedPeriod);
	});

	/**
	 * Skriver vald flik och period till adressen. Historikposten ersätts, så
	 * flikbyten fyller inte bakåtknappen. Sidans laddare läser inte adressen och
	 * körs därför inte om.
	 */
	function syncProgressUrl() {
		const href = progressHref(activeTab, selectedPeriod);
		if (href === page.url.pathname + page.url.search) return;
		void goto(href, { replaceState: true, noScroll: true, keepFocus: true });
	}

	function selectTab(tab: ProgressTab) {
		selectedTab = tab;
		syncProgressUrl();
	}
	let selectedMoodPoint = $state<ChartPoint | null>(null);
	let heatmapError = $state('');
	let progressLoading = $state(false);
	let progressLoaded = $state(false);
	let progressError = $state('');
	let loadedInsightsData = $state<InsightsResponse | null>(null);
	let loadedInsightsPeriod = $state<PeriodDays | null>(null);
	let hasTrackedInsightOpened = false;
	let insightsLoading = $state(false);
	let insightsError = $state('');
	let hasSensitiveDataConsent = $state(false);
	let insightsRequest: AbortController | null = null;
	let healthConsentCheck = 0;
	let progressRequest: AbortController | null = null;
	let insightsVisible = $state(false);
	// Samma serverkälla som Dashboard: alla sparade rader i diary, utan tidsgräns.
	const entryCount = $derived(data.entryCount ?? 0);
	const entriesLoadFailed = $derived(data.entriesStatus === 'error');
	let entriesRetrying = $state(false);

	async function retryEntriesLoad() {
		entriesRetrying = true;
		try {
			await invalidateAll();
		} finally {
			entriesRetrying = false;
		}
	}

	// ── Kvällar över tid ──
	// Egen dataväg: kvällsincheckningarnas struktur, aldrig dagbokens humör och
	// aldrig kvällens fritext. Räknas om lokalt när perioden byts - servern har
	// redan hämtat alla rader som ryms i det längsta fönstret.
	const eveningPatterns = $derived(
		buildEveningPatterns(isAnonymous ? [] : (evening?.rows ?? []), {
			period: selectedPeriod,
			today: stockholmTodayKey()
		})
	);

	const moodSamples = $derived(loadedMoodSamples);
	const moodTimeline = $derived(buildMoodTimelineView(moodSamples, selectedPeriod));

	// Överblicken högst upp. Oberoende av periodvalet: den svarar alltid på den
	// senaste veckan, som annars inte hade någon yta alls på sidan.
	const weekSummary = $derived(buildWeekSummary(moodSamples));
	const progressAnalysis = $derived(loadedInsightsPeriod === selectedPeriod ? loadedInsightsData?.analysis ?? null : null);
	// Användarens egna ord först: återkommande teman får ett eget kort före
	// humörkurvan. Servern har redan godkänt dem med samma trösklar som resten
	// av analysen, så här väljs inget ut - bara det som skickats visas.
	const recurringThemes = $derived(progressAnalysis?.recurringThemes ?? []);
	const showRecurringThemes = $derived(
		!isAnonymous &&
		hasSensitiveDataConsent &&
		!insightsLoading &&
		!insightsError &&
		!progressAnalysis?.coverage.truncated && recurringThemes.length > 0
	);
	// Servern har redan sorterat och begränsat listan. De här två vyerna delar
	// därför samma data utan någon egen klientrangordning. Temainsikten tas
	// bara bort när samma tema redan visas i kortet ovan.
	const moodInsights = $derived(
		withoutRecurringThemeInsight(progressAnalysis?.insights ?? [], showRecurringThemes)
	);
	const primaryInsight = $derived(moodInsights[0] ?? null);
	const remainingInsights = $derived(moodInsights.slice(1));
	const analysisPeriodSummary = $derived.by(() => {
		if (!progressAnalysis || progressAnalysis.coverage.truncated) return null;
		const count = moodTimeline.sampleCount;
		const label = count === 1 ? 'skattning' : 'skattningar';
		return `Baserat på ${count} ${label} under den valda perioden.`;
	});
	// Halvårsvyn härleds ur samma månadsblock som redan kommer från servern.
	// Modulen räknar inget nytt ur databasen och anropas bara för 180 dagar, så
	// 30- och 90-dagarsvyn är oförändrad.
	const halfYear = $derived.by(() => {
		if (!progressAnalysis || selectedPeriod !== 180 || progressAnalysis.coverage.truncated) return null;
		return buildHalfYearView({
			months: progressAnalysis.monthly,
			comparison: progressAnalysis.comparison ?? null,
			truncated: progressAnalysis.coverage.truncated
		});
	});
	const sparseMonthCopy = $derived.by(() => {
		if (!progressAnalysis || selectedPeriod !== 180 || progressAnalysis.coverage.truncated) return null;
		const labels = progressAnalysis.coverage.sparsePeriods
			.filter((period) => period.kind === 'month')
			.map((period) => period.label);
		if (labels.length === 0) return null;
		return `${labels.join(', ')} har för få svar för ett eget månadssnitt. Dagar med svar ingår ändå i periodens snitt.`;
	});
	// Huvudvyn visar bara de starkast rankade insikterna. Beräkningen och
	// rangordningen sker server-side; här hålls endast det lokala visningsläget.
	let analysisBasisOpen = $state(false);

	// ── Kanske värt att prova ──
	// Svaren är en preferenssignal som ligger lokalt hos användaren. De går
	// aldrig in i dagboken eller måendehistoriken.
	let supportPreferences = $state<SupportPreferences>({});
	let supportRotation = $state(0);
	let supportResponses = $state<Record<string, SupportResponse>>({});
	let supportExamplesOpen = $state(false);
	let supportSelectedTopic = $state<string | null>(null);

	const supportView = $derived(loadedInsightsData?.support ?? EMPTY_SUPPORT_VIEW);
	const lighterDaysView = $derived(loadedInsightsData?.lighterDays ?? null);
	const supportSuggestions = $derived(
		selectVisibleSuggestions(supportView, supportPreferences, { rotation: supportRotation })
	);
	const hasConcretePersonalAnalysis = $derived(
		moodTimeline.hasChart ||
		(progressAnalysis?.insights.length ?? 0) > 0 ||
		recurringThemes.length > 0 ||
		supportSuggestions.length > 0 ||
		eveningPatterns.observations.length > 0
	);
	const showLowDataOverview = $derived(
		!isAnonymous &&
		hasSensitiveDataConsent &&
		!timelineNotice && !eveningNotice && !progressAnalysis?.coverage.truncated &&
		!insightsLoading &&
		!insightsError &&
		!hasConcretePersonalAnalysis
	);
	const lowDataCopy = $derived(getProgressLowDataCopy(progressAnalysis?.coverage.textEntryCount));
	const supportExampleTopics = $derived(getExampleTopics(supportView));
	const supportExamples = $derived(getExamplesForTopic(supportView, supportSelectedTopic));
	// Vid akut risk visas ingenting. Sektionen är vardagligt reflektionsstöd och
	// ska aldrig försöka möta ett akut läge med en promenad eller en övning.
	// Ett misslyckat anrop får inte läsas som att underlaget saknas, så kortet
	// döljs hellre än att visa "vi lär fortfarande känna dina mönster".
	const showSupportCard = $derived(
		!supportView.withheldForSafety &&
		!insightsError &&
		(isAnonymous || hasSensitiveDataConsent) &&
		!showLowDataOverview
	);

	function supportStorage() {
		return browser ? window.localStorage : null;
	}

	function respondToSuggestion(suggestion: SupportSuggestion, response: SupportResponse) {
		supportPreferences = recordSupportResponse(supportStorage(), suggestion.kind, response);
		supportResponses = { ...supportResponses, [suggestion.id]: response };
	}

	function showAnotherSuggestion() {
		supportRotation += 1;
		supportResponses = {};
	}


	function chooseSupportTopic(topic: string) {
		supportSelectedTopic = topic;
		supportExamplesOpen = true;
	}

	function toggleSupportExamples() {
		supportExamplesOpen = !supportExamplesOpen;
		if (supportExamplesOpen && !supportSelectedTopic) {
			supportSelectedTopic = supportExampleTopics[0] ?? null;
		}
	}

	function chooseMoodPoint(point: ChartPoint) {
		selectedMoodPoint = point;
	}

	function changePeriod(period: PeriodDays) {
		if (period === selectedPeriod) return;
		applyPeriod(period);
		syncProgressUrl();
	}

	function applyPeriod(period: PeriodDays) {
		selectedPeriod = period;
		loadedInsightsData = null;
		loadedInsightsPeriod = null;
		selectedMoodPoint = null;
		analysisBasisOpen = false;
		supportRotation = 0;
		if (!isAnonymous && hasSensitiveDataConsent && insightsVisible) void loadInsights();
	}

	const emptyProgress = $derived(
		!isAnonymous && evening?.status === 'complete' && entryCount === 0 && evening.rows.length === 0
	);

	let loading = $derived(progressLoading && !progressLoaded);
	let error = $derived(progressError);

	function startOfWeekKey() {
		const now = new Date();
		const dayOfWeek = now.getDay();
		const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
		const monday = new Date(now);
		monday.setDate(now.getDate() + mondayOffset);
		monday.setHours(0, 0, 0, 0);
		return monday.toISOString().split('T')[0];
	}

	function applyProgressPayload(payload: ProgressCachePayload) {
		loadedStreakData = payload.streak;
		loadedMilestonesData = payload.milestones;
		loadedHeatmapData = payload.heatmap?.data ?? {};
		const timeline = payload.moodTimeline;
		evening = timeline?.evening;
		timelineNotice = !hasSensitiveDataConsent ? '' : !timeline?.success || !Array.isArray(timeline.data)
			? 'Det gick inte att läsa måendet just nu.'
			: timeline.truncated !== false ? 'Hela tidslinjen kunde inte hämtas. Därför visas ingen kurva eller veckojämförelse.' : '';
		loadedMoodSamples = timelineNotice ? [] : toMoodSamples(timeline?.data);
		heatmapError = payload.heatmap?.error ?? '';

		const weekStart = startOfWeekKey();
		loadedWeeklyEntries = Object.entries(loadedHeatmapData).reduce(
			(sum, [day, count]) => (day >= weekStart ? sum + count : sum),
			0
		);
		loadedEntryCount = loadedMilestonesData?.totalEntries ?? payload.heatmap?.totalEntries ?? 0;
		loadedActiveDays = Object.keys(loadedHeatmapData).length;
		progressLoaded = true;
	}

	async function loadProgressData() {
		if (isAnonymous || progressLoading) return;
		const check = healthConsentCheck;
		const controller = new AbortController();
		progressRequest = controller;
		const signal = controller.signal;

		progressLoading = true;
		progressError = '';

		try {
			const {
				data: { session }
			} = await supabase.auth.getSession();

			if (check !== healthConsentCheck) return;
			if (!session?.access_token || session.user.id !== data.helpfulReminderAccount?.id) {
				progressError = 'Du behöver vara inloggad för att öppna Återblick.';
				return;
			}

			const { data: { user }, error } = await supabase.auth.getUser();
			if (check !== healthConsentCheck) return;
			if (error || !user || user.is_anonymous || user.id !== session.user.id) {
				progressError = 'Kunde inte verifiera kontot.';
				return;
			}
			hasSensitiveDataConsent = hasHealthConsentInMetadata(user.user_metadata);
			const headers = { Authorization: `Bearer ${session.access_token}` };
			const [streakRes, milestonesRes, heatmapRes, moodTimelineRes] = await Promise.all([
				fetch('/api/diary/streak', { headers, signal }),
				fetch('/api/diary/milestones', { headers, signal }),
				fetch('/api/diary/heatmap', { headers, signal }),
				hasSensitiveDataConsent ? fetch('/api/diary/stats-timeline', {
					signal,
					headers: {
						...headers,
						[SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION,
						'x-mittpsyke-evening': '1'
					}
				}) : null
			]);

			const [streakPayload, milestonesPayload, heatmapPayload, moodTimelinePayload] =
				await Promise.all([
					streakRes.ok ? streakRes.json() : null,
					milestonesRes.ok ? milestonesRes.json() : null,
					heatmapRes.ok ? heatmapRes.json() : null,
					moodTimelineRes?.ok ? moodTimelineRes.json() : null
				]);

			if (check !== healthConsentCheck) return;
			if (moodTimelineRes && [401, 403, 503].includes(moodTimelineRes.status)) {
				clearInsights();
				if (moodTimelineRes.status === 503) progressError = 'Kunde inte verifiera samtycket.';
				return;
			}
			const payload = {
				streak: streakPayload as StreakData | null,
				milestones: milestonesPayload as MilestonesResponse | null,
				heatmap: heatmapPayload as HeatmapResponse | null,
				moodTimeline: moodTimelinePayload as MoodTimelineResponse | null
			};
			applyProgressPayload(payload);
		} catch {
			if (check !== healthConsentCheck) return;
			progressError = 'Kunde inte ladda Återblick just nu.';
		} finally {
			if (check === healthConsentCheck) progressLoading = false;
		}
	}

	function maybeLoadInsights() {
		if (
			isAnonymous ||
			!browser ||
			!hasSensitiveDataConsent ||
			!insightsVisible ||
			insightsLoading ||
			insightsError ||
			loadedInsightsPeriod === selectedPeriod
		) {
			return;
		}

		void loadInsights();
	}

	onMount(() => {
		// Enbart om vyn öppnades och om besökaren var inloggad. Ingen dagboksdata.
		trackProgressViewOpened({ signed_in: !isAnonymous });
		supportPreferences = readSupportPreferences(supportStorage());

		if (isAnonymous) {
			progressLoaded = true;
			insightsVisible = true;
			if (browser) {
				localStorage.setItem(THEME_STORAGE_KEY, profileTheme);
			}
			return;
		}

		void loadProgressData();
		if (browser) {
			localStorage.setItem(THEME_STORAGE_KEY, profileTheme);
		}
		insightsVisible = true;

		const stopWatching = watchDiaryAccess(clearInsights, loadProgressData, () => {
			clearInsights();
			progressError = 'Du behöver vara inloggad för att öppna Återblick.';
		});
		return stopWatching;
	});

	$effect(() => {
		if (hasSensitiveDataConsent && insightsVisible) {
			maybeLoadInsights();
		}
	});

	function clearInsights() {
		healthConsentCheck++;
		progressRequest?.abort();
		progressRequest = null;
		progressLoading = false;
		loadedMoodSamples = [];
		evening = undefined;
		timelineNotice = '';
		loadedHeatmapData = {};
		loadedStreakData = null;
		loadedMilestonesData = null;
		loadedWeeklyEntries = loadedEntryCount = loadedActiveDays = 0;
		hasSensitiveDataConsent = false;
		insightsRequest?.abort();
		insightsRequest = null;
		insightsLoading = false;
		insightsError = '';
		loadedInsightsData = null;
		loadedInsightsPeriod = null;
	}

	async function refreshHealthConsent() {
		clearInsights();
		await loadProgressData();
	}

	async function loadInsights() {
		if (!hasSensitiveDataConsent || insightsLoading) return;
		const requestedPeriod = selectedPeriod;

		const insightsFetchController = new AbortController();
		insightsRequest = insightsFetchController;
		insightsLoading = true;
		insightsError = '';

		try {
			const {
				data: { session }
			} = await supabase.auth.getSession();

			if (insightsRequest !== insightsFetchController) return;
			if (!session?.access_token || session.user.id !== data.helpfulReminderAccount?.id) {
				clearInsights();
				return;
			}

			const insightsFetchTimeout = setTimeout(() => {
				insightsFetchController.abort();
			}, 12000);

			const response = await fetch(`/api/diary/insights?period=${requestedPeriod}`, {
				cache: 'no-store',
				headers: {
					Authorization: `Bearer ${session.access_token}`,
					[SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION
				},
				signal: insightsFetchController.signal
			}).finally(() => {
				clearTimeout(insightsFetchTimeout);
			});

			const result = (await response.json().catch(() => null)) as
				| InsightsResponse
				| { error?: string }
				| null;

			if (insightsRequest !== insightsFetchController) return;
			if (response.status === 401 || response.status === 403 || response.status === 503) {
				clearInsights();
				if (response.status === 503) progressError = 'Kunde inte verifiera samtycket.';
				return;
			}
			if (!response.ok || !result || !('analysis' in result)) {
				insightsError =
					result && 'error' in result && typeof result.error === 'string'
						? result.error
						: 'Kunde inte ladda analysen just nu.';
				loadedInsightsData = null;
				loadedInsightsPeriod = null;
				return;
			}

			if (selectedPeriod !== requestedPeriod) return;
			loadedInsightsData = result;
			loadedInsightsPeriod = requestedPeriod;

			// Behåll befintligt öppningstillfälle utan att skicka analysresultat.
			if (!hasTrackedInsightOpened) {
				hasTrackedInsightOpened = true;
				trackInsightOpened({ insight_type: 'diary_insights' });
			}
		} catch {
			if (insightsRequest === insightsFetchController) {
				insightsError = 'Kunde inte ladda analysen just nu.';
				loadedInsightsData = null;
				loadedInsightsPeriod = null;
			}
		} finally {
			if (insightsRequest === insightsFetchController) {
				insightsRequest = null;
				insightsLoading = false;
				if (selectedPeriod !== requestedPeriod) void loadInsights();
			}
		}
	}

	async function acceptSensitiveDataConsent() {
		const check = healthConsentCheck;
		const { data: { user }, error: authError } = await supabase.auth.getUser();
		if (authError || !user || user.is_anonymous || user.id !== data.helpfulReminderAccount?.id ||
			check !== healthConsentCheck) throw new Error();
		const { error } = await supabase.auth.updateUser({
			data: { health_data_processing_consent: createHealthConsentRecord() }
		});
		if (error) throw new Error();
		grantSensitiveConsent();
		await refreshHealthConsent();
	}

</script>

<SEO canonical="https://mittpsyke.se/framsteg" />
<svelte:head>
	<title>Återblick | MittPsyke</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#snippet helpfulReminders()}
	{#if !isAnonymous && data.helpfulReminderAccount}
		<section class="card reflection-card" aria-labelledby="helpful-reminders-heading">
			{#key data.helpfulReminderAccount.id}
				<HelpfulReminders accountId={data.helpfulReminderAccount.id} initial={data.helpfulReminderAccount.reminders} />
			{/key}
		</section>
	{/if}
{/snippet}

<div class="auth-page framsteg-page" style={themeStyle}>
	<div class="auth-shell framsteg-shell">
		<header class="auth-hero">
			<div>
				{#if isAnonymous}
					<a class="home-return-link" href="/">&larr; Till startsidan</a>
				{/if}
				<p class="auth-eyebrow">
					<!-- Balder är en stillsam bild intill rubriken. Ingen pose som roterar,
						 ingen plats som mäts, inget som växer: bara en vänlig närvaro. -->
					<img
						class="balder-figure"
						data-testid="balder-figure"
						src="/images/avatars/presets/bear-sitting.png"
						alt=""
						aria-hidden="true"
						width="96"
						height="96"
						decoding="async"
					/>
					<span>Återblick</span>
				</p>
				<h1>Din historia, i dina egna ord</h1>
				<p>
					{isAnonymous
						? 'Se ett exempel på hur teman kan återkomma. Din egen återblick kräver konto och bygger på anteckningar du sparar.'
						: 'Under Mina insikter kan du se vad som återkommer i dina sparade anteckningar.'}
				</p>
			</div>
		</header>
	</div>

	<div class="auth-shell framsteg-shell">
		<div class="journey-container">
			{#if loading}
				<section class="auth-panel loading-state">Laddar Återblick...</section>
			{:else if error}
				<section class="auth-panel auth-panel-error error-state">
					<p>{error}</p>
					<small>Försök att ladda sidan igen</small>
				</section>
			{:else if !isAnonymous && entriesLoadFailed}
				<!-- Ett läsfel får aldrig se ut som tomt läge: antalet 0 kommer då
				     från felet, inte från att användaren saknar anteckningar. -->
				<section
					class="auth-panel auth-panel-error error-state"
					role="alert"
					data-testid="progress-load-error"
				>
					<p>{PROGRESS_LOAD_ERROR_MESSAGE}</p>
					<button
						type="button"
						class="auth-button"
						onclick={retryEntriesLoad}
						disabled={entriesRetrying}
					>
						{entriesRetrying ? 'Hämtar…' : LOAD_RETRY_LABEL}
					</button>
				</section>
			{:else}
				{#if !isAnonymous && !emptyProgress}
					<ProgressPeriodPicker period={selectedPeriod} onSelect={changePeriod} />
				{/if}
				<ProgressTabs active={activeTab} onSelect={selectTab} />

				<div
					class="progress-tab-panel"
					id="progress-panel-insights"
					role="tabpanel"
					aria-labelledby="progress-tab-insights"
					tabindex="0"
					hidden={activeTab !== 'insights'}
				>
					{#if !isAnonymous && !emptyProgress}
						{#if hasSensitiveDataConsent && !insightsLoading && !insightsError && progressAnalysis?.periodDays === selectedPeriod && progressAnalysis.windows}
							<section class="card reflection-card" aria-labelledby="observations-title">
								{#key progressAnalysis}
									<PeriodObservations comparison={progressAnalysis.comparison ?? null} windows={progressAnalysis.windows} days={selectedPeriod} truncated={progressAnalysis.coverage.truncated} />
								{/key}
							</section>
						{/if}
						{#if hasSensitiveDataConsent}
							<section class="card reflection-card period-summary-card" aria-labelledby="period-summary-heading">
								{#key data.helpfulReminderAccount?.id}
									<PeriodSummaryCard accountId={data.helpfulReminderAccount?.id} />
								{/key}
							</section>
						{/if}
					{/if}
					{#if isAnonymous}
						<ProgressExamplePreview />
						<AccountTeaser variant="progress" />
					{:else if emptyProgress}
						{#if hasSensitiveDataConsent && data.helpfulReminderAccount}
							{#key data.helpfulReminderAccount.id}
								<SummaryReflections accountId={data.helpfulReminderAccount.id} />
							{/key}
						{/if}
						<section class="card empty-state" aria-labelledby="progress-empty-heading">
							<h2 id="progress-empty-heading">Din första återblick</h2>
							<p>
								Här kan du med tiden se vilka teman som återkommer i din dagbok.
								Skriv när du vill, det finns inget att hålla igång.
							</p>
							<a href="/dagbok/checkin#skriv-sjalv" class="auth-button primary">Skriv i dagboken</a>
						</section>
					{:else if hasSensitiveDataConsent}
						<LighterDaysCard
							accountId={data.helpfulReminderAccount?.id}
							onRecognized={(theme, value) => {
								if (lighterDaysView?.helpfulPatterns?.themes.includes(theme)) theme.recognized = value;
							}}
							view={lighterDaysView?.periodDays === selectedPeriod ? lighterDaysView : null}
							comparisonLimited={Boolean(progressAnalysis?.coverage.truncated)}
							loading={insightsLoading}
							failed={Boolean(insightsError)}
							onChanged={loadInsights}
						/>
					{:else}
						<section class="card reflection-card" aria-labelledby="personal-reflection-heading">
							<h2 id="personal-reflection-heading">Se mönster i dina anteckningar</h2>
							<p class="reflection-copy">MittPsyke kan visa vad som återkommer och vad som ofta fanns med under lättare dagar. Det räknas fram med fasta regler, utan AI.</p>
							<ConsentGate
								title="Se analys av dina mönster"
								dataLabel="Dina sparade texter, humörvärden och val i kvällsincheckningar"
								serviceLabel="MittPsykes regelbaserade mönsteranalys"
									acceptLabel="Jag samtycker och vill se analysen"
								onAccept={acceptSensitiveDataConsent}
							/>
						</section>
					{/if}
					{#if !emptyProgress && showLowDataOverview && progressAnalysis}
						<section class="card low-data-overview" aria-labelledby="low-data-heading" data-testid="low-data-overview">
							<div class="card-header">
								<div class="icon-badge milestone-leaf"><Leaf size={24} /></div>
								<h2 id="low-data-heading">{lowDataCopy.heading}</h2>
							</div>
							<p class="reflection-copy">{lowDataCopy.description}</p>
							<p class="reflection-copy" data-testid="low-data-theme-threshold">{RECURRING_THEME_THRESHOLD_COPY}</p>
							{#if entryCount > 0}
								<a class="auth-button" href="/dagbok/checkin#senaste-inlagg">Läs dina anteckningar</a>
							{/if}
						</section>
					{/if}
					{#if showRecurringThemes && progressAnalysis}
						<section class="card reflection-card recurring-themes-card" aria-labelledby="recurring-themes-heading" data-testid="recurring-themes">
							<RecurringThemesCard themes={recurringThemes} periodLabel={progressAnalysis.periodLabel} />
						</section>
					{/if}
					<!-- Förslag och egen lista ligger här, under lättare dagar, inte i Min utveckling. -->
					{#if !isAnonymous && !emptyProgress && showSupportCard}
						<section class="card reflection-card support-card" aria-labelledby="support-heading" data-testid="support-suggestions">
							<div class="card-header">
								<div class="icon-badge milestone-leaf"><Leaf size={24} /></div>
								<h2 id="support-heading">Kanske värt att prova</h2>
							</div>
							<p class="analysis-intro">{SUPPORT_INTRO_COPY}</p>

							{#if insightsLoading}
								<p class="reflection-copy">Letar efter något som har täckning i din egen historik.</p>
							{:else if supportView.learning || supportSuggestions.length === 0}
								<p class="reflection-copy">{SUPPORT_LEARNING_COPY}</p>
								<p class="reflection-copy">{SUPPORT_LEARNING_DETAIL}</p>
							{:else}
								<ul class="support-suggestions">
									{#each supportSuggestions as suggestion (suggestion.id)}
										<li class="support-suggestion">
											<strong>{suggestion.title}</strong>
											<span>{suggestion.body}</span>
											{#if supportResponses[suggestion.id]}
												<p class="support-receipt" aria-live="polite">
													{supportResponses[suggestion.id] === 'fits'
														? 'Noterat som något som kan passa. Det påverkar inte din måendehistorik.'
														: 'Okej. Det här får vila resten av dagen.'}
												</p>
											{:else}
												<div class="support-actions">
													<button type="button" class="support-action" onclick={() => respondToSuggestion(suggestion, 'fits')}>
														Det här passar idag
													</button>
													<button type="button" class="support-action" onclick={() => respondToSuggestion(suggestion, 'not-today')}>
														Inte idag
													</button>
												</div>
											{/if}
										</li>
									{/each}
								</ul>

								{#if supportView.suggestions.length > supportSuggestions.length}
									<button type="button" class="support-link" onclick={showAnotherSuggestion}>Visa något annat</button>
								{/if}

								{#if supportView.breathingRoom.length > 0}
									<div class="analysis-section">
										<h3>Teman under dagar med högre registrerat mående</h3>
										<ul class="support-topics">
											{#each supportView.breathingRoom as topic}
												<li>
													<button
														type="button"
														class="support-chip"
														aria-pressed={supportExamplesOpen && supportSelectedTopic === topic}
														onclick={() => chooseSupportTopic(topic)}
													>
														{topic.toLocaleLowerCase('sv-SE')}
													</button>
												</li>
											{/each}
										</ul>
									</div>
								{/if}

								{#if supportExampleTopics.length > 0}
									<button
										type="button"
										class="support-link"
										aria-expanded={supportExamplesOpen}
										onclick={toggleSupportExamples}
									>
										{supportExamplesOpen ? 'Dölj tidigare anteckningar' : 'Utforska vad du har skrivit tidigare'}
									</button>
									{#if supportExamplesOpen}
										{#if supportExamples.length > 0}
											<ul class="evidence-observations support-examples">
												{#each supportExamples as example (`${example.topicLabel}-${example.date}-${example.summary}`)}
													<li>
														<strong>{example.date}</strong>
														{#if example.quote}
															<span>”{example.quote}”</span>
														{/if}
														<small>{example.summary}</small>
													</li>
												{/each}
											</ul>
										{:else}
											<p class="reflection-copy">Det finns inga sparade rader att visa för det temat än.</p>
										{/if}
									{/if}
								{/if}
							{/if}
						</section>
					{/if}
					{@render helpfulReminders()}
				</div>
				<div
					class="progress-tab-panel"
					id="progress-panel-mood"
					role="tabpanel"
					aria-labelledby="progress-tab-mood"
					tabindex="0"
					hidden={activeTab !== 'mood'}
				>
					{#if isAnonymous || emptyProgress}
						<p class="reflection-copy">Här visas humörvärden som du själv sparar i dagboken.</p>
					{:else if showLowDataOverview}
						<p class="reflection-copy">Det finns ännu för lite underlag för att visa humör och mönster under den valda perioden.</p>
					{:else}
						<section class="card recent-card" data-low-data-hidden={showLowDataOverview} aria-labelledby="mood-history-heading" data-testid="mood-history">
							<div class="card-header">
								<div class="icon-badge heat"><TrendingUp size={24} /></div>
								<h2 id="mood-history-heading">Senaste tiden</h2>
							</div>
							<p class="recent-intro">Här syns bara de humörvärden du själv har satt i dagboken. Välj en punkt för att se den i sitt sammanhang.</p>
							{#if timelineNotice}
								<p class="reflection-copy">{timelineNotice}</p>
							{:else}
								<RecentPeriodChart
									points={moodTimeline.points}
									period={selectedPeriod}
									onSelectPeriod={changePeriod}
									options={[]}
									selectedPointKey={selectedMoodPoint?.key}
									onSelectPoint={chooseMoodPoint}
									textAlternative={moodTimeline.textAlternative}
									hasChart={moodTimeline.hasChart}
									fallbackText={EMPTY_MOOD_COPY}
								/>
								{#if moodTimeline.hasChart && analysisPeriodSummary}
									<p class="recent-summary">{analysisPeriodSummary}</p>
								{/if}
								{#if selectedMoodPoint}
									<section class="chart-detail" aria-live="polite" aria-label="Detaljer för vald punkt">
										<!-- Bara datum och värde: ingen jämförelse mot snitt och inget antal,
										     så att punkten läses som en dag och inte som statistik. -->
										<strong>{selectedMoodPoint.fullLabel} · {selectedMoodPoint.value.toFixed(1).replace('.', ',')}/10</strong>
									</section>
								{/if}
							{/if}
						</section>

						<section class="card reflection-card analysis-card" data-low-data-hidden={showLowDataOverview} aria-labelledby="analysis-heading" data-testid="mood-analysis">
							<div class="card-header">
								<div class="icon-badge insight"><Lightbulb size={24} /></div>
								<h2 id="analysis-heading">Humör och mönster över tid</h2>
							</div>
							<p class="analysis-intro">Samband som går att räkna fram ur dina egna registreringar.</p>
							{#if progressAnalysis?.lowConfidence && !progressAnalysis.coverage.truncated && !insightsLoading && !insightsError && (isAnonymous || hasSensitiveDataConsent)}
								<p class="analysis-low-confidence" data-testid="analysis-low-confidence">
									<strong>Låg säkerhet.</strong> Det gäller samband mellan text och humör. Perioden har {progressAnalysis.relevantEntryCount ?? 0} inlägg med både text och humör. Med färre än 10 är underlaget litet.
								</p>
							{/if}
							{#if !isAnonymous && !hasSensitiveDataConsent}
								<p class="reflection-copy">Du kan välja om du vill visa analysen under Mina insikter.</p>
							{:else if insightsLoading}
								<p class="reflection-copy">Räknar bara på sådant som har tillräckligt underlag.</p>
							{:else if insightsError}
								<p class="reflection-copy">Det gick inte att hämta analysen just nu.</p>
							{:else if progressAnalysis}
								{#if progressAnalysis.coverage.truncated}
									<p class="analysis-coverage-note">Analysen bygger på en begränsad del av periodens anteckningar.</p>
								{/if}
								{#if primaryInsight}
									<section class="analysis-primary-insight" aria-labelledby="primary-insight-heading">
										<h3 id="primary-insight-heading">Det som syns tydligast i perioden</h3>
										<p class="analysis-primary-title">{primaryInsight.title}</p>
										<p class="analysis-primary-conclusion">{primaryInsight.description}</p>
									</section>
								{/if}
								{#if selectedPeriod === 180 && halfYear}
									<section class="analysis-section analysis-long-period" aria-labelledby="half-year-summary-heading">
										<h3 id="half-year-summary-heading">Ditt senaste halvår</h3>
										<div class="half-year-reflection">
											{#each halfYear.reflection.sentences as sentence}
												<p>{sentence}</p>
											{/each}
										</div>
										{#if halfYear.reflection.highlights.length > 0}
											<section class="half-year-highlights" aria-labelledby="half-year-highlights-heading">
												<h4 id="half-year-highlights-heading">Det som sticker ut</h4>
												<ul>
													{#each halfYear.reflection.highlights as highlight}
														<li>{highlight}</li>
													{/each}
												</ul>
											</section>
										{/if}
									</section>
								{/if}
								{#if moodInsights.length === 0 && showRecurringThemes}
									<p class="reflection-copy">Utöver temana under Mina insikter syns inget tydligt mönster i registreringarna ännu. Det är okej — underlaget kan vara för glest eller för jämnt för en försiktig slutsats.</p>
								{:else if moodInsights.length === 0}
									{#if !progressAnalysis.coverage.truncated}
										<p class="reflection-copy">Inget tydligt mönster syns ännu i den här perioden. Det är okej — underlaget kan vara för glest eller för jämnt för en försiktig slutsats.</p>
									{/if}
								{:else if remainingInsights.length > 0}
									<ul class="analysis-grid">
										{#each remainingInsights as item (item.id)}
											<li class="analysis-tile" data-card={item.category}>
											<h3>{item.title}</h3>
											<p class="analysis-tile-conclusion">{item.description}</p>
											</li>
										{/each}
									</ul>
								{/if}

								{#if recurringThemes.length === 0}
									<!-- Utan återkommande teman: en lugn förklaring av när de kan synas,
									     med samma trösklar som analysen. Ingen uppmaning att skriva mer. -->
									<p class="analysis-coverage-note" data-testid="analysis-theme-threshold">{RECURRING_THEME_THRESHOLD_COPY}</p>
								{/if}

								<button
									type="button"
									class="analysis-more analysis-basis-toggle"
									aria-expanded={analysisBasisOpen}
									onclick={() => (analysisBasisOpen = !analysisBasisOpen)}
								>
									{analysisBasisOpen ? 'Dölj datagrunden' : 'Vad bygger det här på?'}
								</button>
								{#if analysisBasisOpen}
									<p class="analysis-basis">
										Analysen bygger på {progressAnalysis.coverage.entryCount} {progressAnalysis.coverage.entryCount === 1 ? 'anteckning' : 'anteckningar'}, varav {progressAnalysis.moodSummary.entryCount} {progressAnalysis.moodSummary.entryCount === 1 ? 'måenderegistrering' : 'måenderegistreringar'} och {progressAnalysis.coverage.textEntryCount} {progressAnalysis.coverage.textEntryCount === 1 ? 'sparad text' : 'sparade texter'}{#if progressAnalysis.coverage.firstDate && progressAnalysis.coverage.latestDate} från {progressAnalysis.coverage.firstDate} till {progressAnalysis.coverage.latestDate}{/if}. Varje dag med skattningar väger lika mycket i snittet. Här visas bara mönster som går att räkna fram ur den valda periodens registreringar och sparade texter. Varje slutsats visas först när den passerat ett tröskelvärde, och den beskriver samband — inte orsak.
										{#if progressAnalysis.coverage.truncated} Hela underlaget kunde inte hämtas. Därför visas inga jämförelser. {/if}
									</p>
									{#if halfYear}
										<!-- Halvårets eget underlag: vilka månader som jämförts, hur många
										     registreringar de bygger på, och varför en slutsats kan eller
										     inte kan dras. -->
										<p class="analysis-basis">{halfYear.basis}</p>
									{/if}
									{#if sparseMonthCopy}<p class="analysis-basis">{sparseMonthCopy}</p>{/if}
									{#if moodInsights.length > 0}
										<!-- En enda knapp för underlaget: varje observations uträkning samlas
										     här i stället för en egen knapp per kort. -->
										<dl class="analysis-details">
											{#each moodInsights as item (item.id)}
												<dt>{item.title}</dt>
												<dd>{item.evidence}</dd>
											{/each}
										</dl>
									{/if}
								{/if}
							{:else}
								<p class="reflection-copy">Det finns ännu inte tillräckligt med data för en personlig analys.</p>
							{/if}
						</section>
					{/if}
				</div>
				<div
					class="progress-tab-panel"
					id="progress-panel-development"
					role="tabpanel"
					aria-labelledby="progress-tab-development"
					tabindex="0"
					hidden={activeTab !== 'development'}
				>
					{#if isAnonymous}
						<p class="reflection-copy">Med ett konto kan du se här hur veckorna och kvällarna förändras över tid.</p>
					{:else}
						{#if emptyProgress || showLowDataOverview}
							<!-- Fliken visar bara förändring över tid. Utan underlag sägs det
							     lugnt, utan krav på att skriva mer. -->
							<p class="reflection-copy" data-testid="development-empty">
								När det finns lite mer att jämföra kan du se här hur veckorna och kvällarna har sett ut. Det finns inget du behöver hinna med.
							</p>
						{/if}
						{#if timelineNotice && !emptyProgress}<p class="reflection-copy">{timelineNotice}</p>{/if}
						{#if !emptyProgress && !weekSummary.insufficient}
							<!-- Med för lite underlag säger kortet bara att det inte räcker,
							     så då visas det inte alls. -->
							<section class="card week-summary-card" data-low-data-hidden={showLowDataOverview} aria-labelledby="week-summary-heading" data-testid="week-summary">
								<div class="card-header">
									<div class="icon-badge heat"><Calendar size={24} /></div>
									<h2 id="week-summary-heading">Den senaste veckan</h2>
								</div>
								<p class="week-summary-lead">{weekSummary.summary}</p>
								{#if weekSummary.comparisonText}
									<p class="week-summary-comparison">{weekSummary.comparisonText}</p>
								{:else}
									<p class="week-summary-note">
										Veckan innan har svar från för få olika dagar för en jämförelse.
									</p>
								{/if}
							</section>
						{/if}
						{#if !emptyProgress}
							{#if !isAnonymous && hasSensitiveDataConsent && evening}
								<!-- Kvällsincheckningens egen återblick. Strukturen i kvällarna, aldrig
								     tanken användaren skrev och aldrig ihopvägd med dagbokens humör -
								     en kväll har inget siffervärde för mående (se evening-patterns.ts). -->
								<section class="card reflection-card evening-patterns-card" data-low-data-hidden={showLowDataOverview} aria-labelledby="evening-patterns-heading" data-testid="evening-patterns">
									<div class="card-header">
										<div class="icon-badge milestone-leaf"><Moon size={24} /></div>
										<h2 id="evening-patterns-heading">Kvällar över tid</h2>
									</div>
									<p class="reflection-copy">{eveningNotice || eveningPatterns.intro}</p>
									{#if eveningPatterns.observations.length > 0}
										{#each eveningPatterns.observations as observation (observation.id)}
											<p class="reflection-copy">{observation.text} {observation.basis ?? ''}</p>
										{/each}
									{:else if eveningPatterns.level !== 'empty'}
										<p class="reflection-copy">{EVENING_THIN_COPY}</p>
									{/if}
								</section>
							{/if}
							<FramstegComprehensionCard enabled={!isAnonymous} />
						{/if}
					{/if}
				</div>
			{/if}
		</div>
	</div>
</div>

<style>
	[data-low-data-hidden='true'] {
		display: none !important;
	}

	/* Balder vid rubriken: samma radhöjd som etiketten, aldrig större än texten
	   behöver. Bilden är dekorativ och tar ingen plats i läsordningen. */
	.auth-eyebrow {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.balder-figure {
		width: 2.25rem;
		height: 2.25rem;
		object-fit: contain;
	}
	.journey-container { display: grid; gap: 20px; }

	.framsteg-page {
		padding: 30px 3rem 40px;
	}

	.home-return-link {
		display: inline-flex;
		align-items: center;
		width: fit-content;
		margin-bottom: 0.65rem;
		color: var(--color-dashboard-text-muted);
		font-size: 0.9rem;
		font-weight: 700;
		text-decoration: none;
	}

	.home-return-link:hover,
	.home-return-link:focus-visible {
		color: var(--color-dashboard-text);
		text-decoration: underline;
		text-underline-offset: 0.18em;
	}

	.journey-container,
	.progress-tab-panel {
		min-width: 0;
	}

	.progress-tab-panel:not([hidden]) {
		display: grid;
		gap: 1rem;
	}

	#progress-panel-insights {
		grid-template-columns: minmax(0, 1fr);
	}

	.progress-tab-panel:focus-visible {
		outline: 2px solid hsl(var(--ring, var(--primary)));
		outline-offset: 4px;
		border-radius: var(--radius-card);
	}

	.framsteg-shell {
		width: min(var(--portal-max), 100%);
		max-width: none;
	}

	.framsteg-shell + .framsteg-shell {
		margin-top: 28px;
	}

	.framsteg-page .auth-hero {
		padding: 0.25rem 0;
	}

	.framsteg-page .auth-eyebrow {
		margin: 0 0 0.35rem;
		font-family: var(--font-heading);
		font-size: 0.76rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--color-dashboard-text-muted);
	}



	.reflection-card {
		display: grid;
		gap: 0.8rem;
	}

	.reflection-copy {
		margin: 0;
		color: hsl(var(--muted-foreground));
		line-height: 1.6;
	}

	.analysis-card {
		gap: 1rem;
	}

	.analysis-intro,
	.analysis-basis {
		margin: 0;
		max-width: 48rem;
		line-height: 1.6;
	}

	.chart-detail {
		display: grid;
		gap: 0.3rem;
		max-width: 42rem;
		padding: 0.9rem 1rem;
		border: 1px solid var(--color-dashboard-border);
		border-radius: 0.75rem;
		background: hsl(var(--muted) / 0.24);
		line-height: 1.5;
	}

	.chart-detail strong {
		color: hsl(var(--foreground));
		font-size: 0.95rem;
	}



	.analysis-intro {
		color: hsl(var(--muted-foreground));
	}

	/* Litet underlag ska synas direkt, före slutsatserna - inte gömt i detaljerna. */
	.analysis-low-confidence {
		margin: 0;
		padding: 0.7rem 0.9rem;
		border-left: 3px solid hsl(var(--border));
		border-radius: 0 0.65rem 0.65rem 0;
		background: hsl(var(--muted) / 0.4);
		color: hsl(var(--foreground));
		line-height: 1.5;
	}

	.analysis-basis {
		padding: 0.85rem 1rem;
		border-left: 3px solid color-mix(in srgb, var(--theme-accent, #557c68) 56%, transparent);
		border-radius: 0 0.65rem 0.65rem 0;
		background: hsl(var(--muted) / 0.28);
		color: hsl(var(--foreground));
		font-size: 0.94rem;
	}

	.analysis-section {
		display: grid;
		gap: 0.7rem;
		padding-top: 0.2rem;
	}

	.analysis-section h3 {
		margin: 0;
		color: hsl(var(--foreground));
		font-size: 1.05rem;
	}

	.analysis-long-period {
		padding: 0.9rem 1rem;
		border-left: 3px solid color-mix(in srgb, var(--theme-accent, #557c68) 56%, transparent);
		border-radius: 0 0.65rem 0.65rem 0;
		background: hsl(var(--muted) / 0.2);
	}

	.analysis-long-period p,
	.analysis-coverage-note {
		margin: 0;
		color: hsl(var(--muted-foreground));
		line-height: 1.5;
	}

	/* Överblicken är sidans första innehållskort. Den får lite mer tyngd i
	   ingressen än övriga kort, men ingen egen färgkodning - riktningen ska
	   bäras av texten, inte av grönt eller rött (uppdragets Del 31). */
	.week-summary-lead {
		margin: 0;
		font-size: 1.02rem;
		line-height: 1.6;
	}

	.week-summary-comparison {
		margin: 0.55rem 0 0;
		line-height: 1.6;
	}

	.week-summary-note {
		margin: 0.55rem 0 0;
		color: hsl(var(--muted-foreground));
		line-height: 1.5;
	}

	.half-year-reflection {
		display: grid;
		gap: 0.45rem;
	}

	.half-year-reflection p {
		line-height: 1.58;
	}

	.half-year-reflection p:first-child {
		color: hsl(var(--foreground));
		font-weight: 500;
	}

	.half-year-highlights {
		display: grid;
		gap: 0.4rem;
		min-width: 0;
		margin: 0.1rem 0 0;
		padding: 0.75rem 0.85rem;
		border: 1px solid var(--color-dashboard-border);
		border-radius: 0.65rem;
		background: hsl(var(--background) / 0.46);
	}

	.half-year-highlights h4 {
		margin: 0;
		color: hsl(var(--foreground));
		font-size: 0.9rem;
	}

	.half-year-highlights ul {
		display: grid;
		gap: 0.28rem;
		min-width: 0;
		margin: 0;
		padding-left: 1.1rem;
		color: hsl(var(--muted-foreground));
		font-size: 0.88rem;
		line-height: 1.48;
	}

	.half-year-highlights li {
		overflow-wrap: anywhere;
	}

	/* Nyckeltalen ligger på en rad på desktop och två i bredd på mobil, så
	   halvåret går att överblicka utan att detaljtexten läses. 8rem är valt så
	   att två ryms i bredd även på 390px-skärmar; med 9rem föll de ned till fyra
	   staplade rader. */





	@media (max-width: 620px) {
		.analysis-long-period {
			gap: 0.65rem;
			padding: 0.85rem 0.9rem;
		}

		.half-year-reflection {
			gap: 0.4rem;
		}

		.half-year-highlights {
			padding: 0.7rem 0.75rem;
		}
	}

	/* 7,5rem räcker för "Nära ditt halvårssnitt" på två rader och låter alla sex
	   månaderna ligga på en rad på desktop. Med 10rem föll den sjätte månaden
	   ned på egen rad, vilket gjorde halvåret svårare att jämföra i ett svep. */


	/* Samma dämpade ton oavsett om månaden ligger över, under eller nära
	   snittet. Markeringen ska hjälpa jämförelsen, inte värdera månaden. */

	.evidence-observations {
		display: grid;
		gap: 0.65rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.evidence-observations li {
		display: grid;
		gap: 0.35rem;
		padding: 0.9rem 1rem;
		border: 1px solid var(--color-dashboard-border);
		border-radius: 0.75rem;
		background: hsl(var(--muted) / 0.24);
		line-height: 1.5;
	}

	.evidence-observations strong {
		color: hsl(var(--foreground));
		font-size: 0.95rem;
	}

	.evidence-observations span,
	.evidence-observations small {
		color: hsl(var(--muted-foreground));
	}

	.evidence-observations span {
		font-size: 0.92rem;
	}

	.evidence-observations small {
		font-size: 0.82rem;
		line-height: 1.45;
	}

	/* ── Analysen som fyra kort ──
	   Mobil först: en kolumn. Från 720 px läggs de i 2x2, vilket håller alla
	   fyra slutsatserna inom en skärmhöjd på desktop. */
	.analysis-grid {
		display: grid;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.analysis-primary-insight {
		display: grid;
		align-content: start;
		gap: 0.45rem;
		padding: 1.1rem 1.2rem;
		border: 1px solid color-mix(in srgb, var(--theme-accent, #557c68) 34%, var(--color-dashboard-border));
		border-inline-start: 0.3rem solid color-mix(in srgb, var(--theme-accent, #557c68) 62%, transparent);
		border-radius: 0.9rem;
		background: hsl(var(--muted) / 0.3);
	}

	.analysis-primary-insight h3 {
		margin: 0;
		color: hsl(var(--muted-foreground));
		font-size: 0.78rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.analysis-primary-title,
	.analysis-primary-conclusion {
		margin: 0;
		color: hsl(var(--foreground));
	}

	.analysis-primary-title {
		font-size: 1rem;
		font-weight: 700;
	}

	.analysis-primary-conclusion {
		font-size: 1.08rem;
		font-weight: 600;
		line-height: 1.4;
	}

	.analysis-tile {
		display: grid;
		align-content: start;
		gap: 0.4rem;
		padding: 1rem 1.1rem;
		border: 1px solid var(--color-dashboard-border);
		border-radius: 0.9rem;
		background: hsl(var(--muted) / 0.2);
	}

	.analysis-tile h3 {
		margin: 0;
		color: hsl(var(--muted-foreground));
		font-size: 0.78rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	/* Slutsatsen är kortets tyngdpunkt och ska kunna läsas ensam. */
	.analysis-tile-conclusion {
		margin: 0.1rem 0 0;
		color: hsl(var(--foreground));
		font-size: 1.02rem;
		font-weight: 600;
		line-height: 1.35;
	}

	.analysis-more {
		justify-self: start;
		margin-top: 0.15rem;
		padding: 0;
		border: 0;
		background: none;
		color: hsl(var(--muted-foreground));
		font-size: 0.82rem;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.analysis-more:hover,
	.analysis-more:focus-visible {
		color: hsl(var(--foreground));
	}

	.analysis-more:focus-visible {
		outline: 2px solid hsl(var(--foreground));
		outline-offset: 3px;
		border-radius: 0.25rem;
	}

	/* Fördjupningen bär hela det ursprungliga underlaget. Den får vara lång -
	   den syns bara för den som bett om den. */
	.analysis-details {
		display: grid;
		gap: 0.45rem;
		margin: 0.35rem 0 0;
		padding-top: 0.6rem;
		border-top: 1px solid var(--color-dashboard-border);
	}

	.analysis-details dt {
		color: hsl(var(--foreground));
		font-size: 0.84rem;
		font-weight: 600;
	}

	.analysis-details dd {
		margin: 0;
		color: hsl(var(--muted-foreground));
		font-size: 0.82rem;
		line-height: 1.5;
	}

	.analysis-basis-toggle {
		margin-top: 0.35rem;
	}

	@media (max-width: 620px) {
		.analysis-grid {
			gap: 0.6rem;
		}

		.analysis-tile {
			gap: 0.3rem;
			padding: 0.8rem 0.9rem;
		}

		.analysis-primary-insight {
			padding: 0.95rem 1rem;
		}

		.analysis-tile-conclusion {
			font-size: 0.98rem;
		}
	}

	@media (min-width: 720px) {
		.analysis-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	/* Kortet ska läsas som en del av landskapet, inte som en informationsruta. */
	.support-card {
		gap: 1rem;
	}

	.support-suggestions {
		display: grid;
		gap: 0.65rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.support-suggestion {
		display: grid;
		gap: 0.4rem;
		max-width: 46rem;
		padding: 1rem 1.1rem;
		border: 1px solid color-mix(in srgb, var(--theme-accent, #557c68) 22%, transparent);
		border-radius: 0.9rem;
		background: hsl(var(--muted) / 0.2);
		line-height: 1.55;
	}

	.support-suggestion strong {
		color: hsl(var(--foreground));
		font-size: 1rem;
		font-weight: 600;
	}

	.support-suggestion span {
		color: hsl(var(--muted-foreground));
		font-size: 0.94rem;
	}

	.support-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.25rem;
	}

	.support-action {
		padding: 0.42rem 0.85rem;
		border: 1px solid var(--color-dashboard-border);
		border-radius: 999px;
		background: transparent;
		color: hsl(var(--foreground));
		font-size: 0.86rem;
		cursor: pointer;
		transition: background 160ms ease, border-color 160ms ease;
	}

	.support-action:hover,
	.support-action:focus-visible {
		border-color: color-mix(in srgb, var(--theme-accent, #557c68) 52%, transparent);
		background: hsl(var(--muted) / 0.4);
	}

	.support-receipt {
		margin: 0.25rem 0 0;
		color: hsl(var(--muted-foreground));
		font-size: 0.85rem;
	}

	.support-link {
		justify-self: start;
		padding: 0;
		border: 0;
		background: none;
		color: hsl(var(--muted-foreground));
		font-size: 0.88rem;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.support-link:hover,
	.support-link:focus-visible {
		color: hsl(var(--foreground));
	}

	.support-topics {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.support-chip {
		padding: 0.34rem 0.8rem;
		border: 1px solid var(--color-dashboard-border);
		border-radius: 999px;
		background: transparent;
		color: hsl(var(--muted-foreground));
		font-size: 0.85rem;
		cursor: pointer;
		transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
	}

	.support-chip[aria-pressed='true'] {
		border-color: color-mix(in srgb, var(--theme-accent, #557c68) 52%, transparent);
		background: hsl(var(--muted) / 0.42);
		color: hsl(var(--foreground));
	}

	.support-examples span {
		font-style: italic;
	}


	.loading-state, .error-state { text-align: center; padding: 2rem 1rem; font-size: 1.05rem; }
	.loading-state { color: hsl(var(--muted-foreground)); }
	.error-state small { display: block; margin-top: 0.5rem; opacity: 0.9; font-size: 0.9rem; }

	/* Cards base */
	.card,
	.progress-tab-panel :global(.personal-reflection-card),
	.progress-tab-panel :global(.lighter-days) {
		background: hsl(var(--surface));
		border-radius: var(--radius-card);
		padding: 2.5rem;
		margin: 0;
		border: 1px solid var(--color-dashboard-border);
		box-shadow: 0 2px 8px rgba(0,0,0,0.04);
		transition: border-color 160ms ease, box-shadow 160ms ease;
	}
	.card:hover { box-shadow: 0 4px 12px rgba(0,0,0,0.08); border-color: color-mix(in srgb, var(--color-dashboard-border) 76%, var(--primary) 24%); }
	.card-header { display: flex; align-items: center; gap: 1rem; margin-bottom: 1.3rem; }
	.card-header h2 { font-size: 1.45rem; margin: 0; color: hsl(var(--foreground)); }
	.icon-badge { width: 3.2rem; height: 3.2rem; border-radius: 0.75rem; display: flex; align-items: center; justify-content: center; color: white; flex-shrink: 0; }

	/* ── Din senaste tid ── */
	.recent-card { min-width: 0; }

	.recent-intro {
		max-width: 42rem;
		margin: 0 0 1.4rem;
		color: hsl(var(--muted-foreground));
		font-size: 0.95rem;
		line-height: 1.6;
	}

	.recent-summary {
		max-width: 46rem;
		margin: 1.4rem 0 0;
		color: hsl(var(--foreground));
		font-size: 1.05rem;
		line-height: 1.6;
	}



	/* Badge colors */
	.icon-badge.milestone-leaf { background: linear-gradient(135deg, #7ea47c, #557c68); }
	.icon-badge.heat { background: linear-gradient(135deg, #6bcf7f, #4caf50); }
	.icon-badge.insight { background: linear-gradient(135deg, #667eea, #764ba2); }

	/* Empty state */
	.empty-state { text-align: center; padding: 3rem 2rem; background: var(--theme-bg, hsl(var(--surface-soft))); border: 1px dashed var(--color-dashboard-border); }
	.empty-state h2 { margin-top: 0; color: hsl(var(--foreground)); }
	.empty-state p { color: hsl(var(--muted-foreground)); margin: 1rem 0 1.5rem 0; line-height: 1.6; }
	.empty-state .auth-button { margin-top: 0.25rem; }

	@media (max-width: 640px) {
		.framsteg-page {
			padding: 16px 14px 18px;
		}

		.framsteg-shell + .framsteg-shell {
			margin-top: 20px;
		}

		.card,
		.progress-tab-panel :global(.personal-reflection-card),
		.progress-tab-panel :global(.lighter-days) { padding: 1.5rem; }
		#progress-panel-insights :global(.lighter-days) { padding: min(1.5rem, 5vw); }
		.card-header { flex-direction: column; align-items: flex-start; }
		.icon-badge { width: 2.3rem; height: 2.3rem; }
	}
</style>
