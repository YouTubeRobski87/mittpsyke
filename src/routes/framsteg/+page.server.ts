import type { PageServerLoad } from './$types';
import { loadHelpfulReminders } from '$lib/server/progress-helpful-reminders';
import { THEMES } from '$lib/theme';
import { loadDiaryEntryCountResult } from '$lib/server/diary-entry-count';

// Återblick är en reflektionsyta. Laddaren hämtar bara det sidan visar: antalet
// sparade anteckningar, påminnelserna och temat. Inga scener, inga världsstadier
// och inga relationsnivåer - de ytorna finns inte längre.

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	const {
		data: { user }
	} = await locals.supabase.auth.getUser();

	if (!user || user.is_anonymous) {
		return {
			isAnonymous: true,
			entriesStatus: 'ready' as const,
			streak: { currentStreak: 0, longestStreak: 0, lastEntryDate: null, lastEntryDaysAgo: 0 },
			milestones: { achieved: [], sections: [], nextMilestone: null, totalEntries: 0 },
			weeklyEntries: 0,
			entryCount: 0,
			heatmapData: {},
			heatmapError: '',
			profileTheme: null
		};
	}

	setHeaders({ 'cache-control': 'private, no-store' });
	const userMetadata = (user.user_metadata ?? {}) as Record<string, unknown>;
	const [entryCountResult, reminders] = await Promise.all([
		// Status följer med så att sidan kan skilja ett läsfel från noll inlägg.
		loadDiaryEntryCountResult(locals.supabase, user.id),
		loadHelpfulReminders(locals.supabase, user.id).catch(() => null)
	]);

	return {
		isAnonymous: false,
		helpfulReminderAccount: {
			id: user.id,
			reminders
		},
		// 'error' när antalet inlägg inte kunde läsas. Då visar sidan en felruta
		// i stället för tomt läge ("Din utveckling börjar här").
		entriesStatus: entryCountResult.status,
		streak: { currentStreak: 0, longestStreak: 0, lastEntryDate: null, lastEntryDaysAgo: 0 },
		milestones: { achieved: [], sections: [], nextMilestone: null, totalEntries: 0 },
		weeklyEntries: 0,
		entryCount: entryCountResult.count,
		heatmapData: {},
		heatmapError: '',
		profileTheme:
			typeof userMetadata.profile_theme === 'string' && userMetadata.profile_theme in THEMES
				? userMetadata.profile_theme
				: null
	};
};
