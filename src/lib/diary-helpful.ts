import { HELPFUL_REMINDER_OPTIONS, type HelpfulReminder } from './progress-helpful-reminders';

// En vanlig ämnestagg är aldrig ett påstående om vad som hjälpte.
const tag = (item: HelpfulReminder) => 'mp:helpful:v1:' + item;

export function helpfulTags(selected: HelpfulReminder[]) {
	return HELPFUL_REMINDER_OPTIONS.filter(item => selected.includes(item)).map(tag);
}

export function readHelpfulTags(tags: unknown): HelpfulReminder[] {
	return Array.isArray(tags) ? HELPFUL_REMINDER_OPTIONS.filter(item => tags.includes(tag(item))) : [];
}
