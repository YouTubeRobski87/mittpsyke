import type { PageServerLoad } from './$types';
import { loadHelpfulReminders } from '$lib/server/progress-helpful-reminders';
import { THEMES } from '$lib/theme';
import { getProgressInitialSceneSpot } from '$lib/progressCompanionPlacement';
import { getProgressSceneBand } from '$lib/progressScene';
import { getCompanionRelationshipStageForUser } from '$lib/server/companion-presence';
import { loadCompanionDailyState } from '$lib/server/companion-daily-question';
import { loadDiaryEntryCountResult } from '$lib/server/diary-entry-count';
import { loadDiaryActivityDays } from '$lib/server/diary-activity-days';
import { loadEveningPatternRows } from '$lib/server/evening-checkin';
import { syncWorldProgress } from '$lib/server/world-progress';
import { buildWorldPresence } from '$lib/world/worldStage';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	const {
		data: { user }
	} = await locals.supabase.auth.getUser();

	// Balders startplats väljs på servern och följer med till klienten. Den är
	// tidsberoende, och hydreringen kräver att server och klient är överens -
	// se getProgressInitialSceneSpot.
	const sceneStartedAt = Date.now();
	const sceneDate = new Date(sceneStartedAt);
	const initialSceneSpotId = getProgressInitialSceneSpot(sceneDate).id;

	// Samma sak för scenens dygnsband, och av exakt samma skäl: bandet avgör
	// vilken scenbild som renderas, och Svelte skriver aldrig om en bilds
	// src/srcset under hydrering. Räknade server och klient bandet var för sig
	// kunde de hamna på varsin sida om en fasgräns - då stod data-time och
	// etiketten på klientens band medan bilden satt kvar på serverns, utan att
	// något någonsin rättade det. Klienten startar därför från det här värdet
	// och låter sedan sin minutuppdatering ta över.
	const initialSceneBand = getProgressSceneBand(sceneDate);

	if (!user || user.is_anonymous) {
		return {
			isAnonymous: true,
			entriesStatus: 'ready' as const,
			initialSceneSpotId,
			initialSceneBand,
			sceneStartedAt,
			accountCreatedAt: null,
			streak: { currentStreak: 0, longestStreak: 0, lastEntryDate: null, lastEntryDaysAgo: 0 },
			milestones: { achieved: [], sections: [], nextMilestone: null, totalEntries: 0 },
			weeklyEntries: 0,
			entryCount: 0,
			activeDays: 0,
			growthScore: 0,
			growthLevel: 0,
			heatmapData: {},
			heatmapError: '',
			profileTheme: null,
			companionRelationshipStage: 0,
			diaryActivityDays: {},
			worldProgress: null,
			eveningPatternRows: [],
			eveningPatternStatus: 'complete'
		};
	}

	setHeaders({ 'cache-control': 'private, no-store' });
	const userMetadata = (user.user_metadata ?? {}) as Record<string, unknown>;
	const [entryCountResult, companionDaily, diaryActivityDays, eveningResult, reminders] = await Promise.all([
		// Status följer med så att sidan kan skilja ett läsfel från noll inlägg.
		loadDiaryEntryCountResult(locals.supabase, user.id),
		loadCompanionDailyState(locals.supabase, user.id),
		// Världens aktiva dagar: dagar med minst ett sparat inlägg, humör krävs inte.
		loadDiaryActivityDays(locals.supabase, user.id),
		// "Kvällar över tid". Egen dataväg, aldrig sammanblandad med dagbokens
		// humörvärden, och utan kvällens fritext.
		loadEveningPatternRows(locals.supabase, user.id),
		loadHelpfulReminders(locals.supabase, user.id).catch(() => null)
	]);

	const entryCount = entryCountResult.count;

	// Världens beständiga progression: det som redan vuxit fram låses aldrig
	// igen, och stadiet sjunker aldrig. Samma underlag som sidan räknar på.
	const reflectionCount = companionDaily?.answeredDayCount ?? 0;
	const worldProgress = await syncWorldProgress({
		supabase: locals.supabase,
		user,
		presence: buildWorldPresence({
			activityDays: diaryActivityDays,
			entryCount,
			reflectionCount,
			accountCreatedAt: user.created_at ?? null
		}),
		entryCount,
		reflectionCount
	});

	return {
		isAnonymous: false,
		helpfulReminderAccount: {
			id: user.id,
			reminders
		},
		// 'error' när antalet inlägg inte kunde läsas. Då visar sidan en felruta
		// i stället för tomt läge ("Din utveckling börjar här").
		entriesStatus: entryCountResult.status,
		initialSceneSpotId,
		initialSceneBand,
		sceneStartedAt,
		// Kontots ålder är en av världens tidssignaler. Den läses här i stället
		// för via ett extra anrop; user finns redan.
		accountCreatedAt: user.created_at ?? null,
		streak: { currentStreak: 0, longestStreak: 0, lastEntryDate: null, lastEntryDaysAgo: 0 },
		milestones: { achieved: [], sections: [], nextMilestone: null, totalEntries: 0 },
		weeklyEntries: 0,
		entryCount,
		activeDays: 0,
		growthScore: 0,
		growthLevel: 0,
		heatmapData: {},
		heatmapError: '',
		profileTheme:
			typeof userMetadata.profile_theme === 'string' && userMetadata.profile_theme in THEMES
				? userMetadata.profile_theme
				: null,
		companionRelationshipStage: await getCompanionRelationshipStageForUser(locals.supabase, user.id),
		companionDaily,
		diaryActivityDays,
		worldProgress,
		eveningPatternRows: eveningResult.rows,
		eveningPatternStatus: eveningResult.status
	};
};
