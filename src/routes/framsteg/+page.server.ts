import type { PageServerLoad } from './$types';
import { loadHelpfulReminders } from '$lib/server/progress-helpful-reminders';
import { THEMES } from '$lib/theme';
import { loadDiaryEntryCountResult } from '$lib/server/diary-entry-count';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	const {
		data: { user }
	} = await locals.supabase.auth.getUser();

	if (!user || user.is_anonymous) {
		return {
			isAnonymous: true,
			entriesStatus: 'ready' as const,
			entryCount: 0,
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
		// i stället för tomt läge ("Din första återblick").
		entriesStatus: entryCountResult.status,
		entryCount: entryCountResult.count,
		profileTheme:
			typeof userMetadata.profile_theme === 'string' && userMetadata.profile_theme in THEMES
				? userMetadata.profile_theme
				: null
	};
};
