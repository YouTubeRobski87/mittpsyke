import type { PageServerLoad } from './$types';
import { loadHelpfulReminders } from '$lib/server/progress-helpful-reminders';
import { loadDiaryEntryCountResult } from '$lib/server/diary-entry-count';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	const {
		data: { user }
	} = await locals.supabase.auth.getUser();

	if (!user || user.is_anonymous) {
		return {
			isAnonymous: true,
			entriesStatus: 'ready' as const,
			entryCount: 0
		};
	}

	setHeaders({ 'cache-control': 'private, no-store' });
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
		entryCount: entryCountResult.count
	};
};
