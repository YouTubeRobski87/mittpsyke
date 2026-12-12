import type { HelpfulReminder } from './progress-helpful-reminders';

/** Endast sammanräknade värden, aldrig text eller id från en anteckning. */
export type ProgressWindow = {
	start: string;
	end: string;
	mean: number | null;
	range: { min: number; max: number } | null;
	days: number;
	samples: number;
	entries: number;
	helpful: { item: HelpfulReminder; count: number }[];
	themes: { label: string; count: number }[];
};
