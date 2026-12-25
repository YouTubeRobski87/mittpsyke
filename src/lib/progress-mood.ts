import { shiftDateKey } from './stockholm-date';
import type { MoodSample } from './progress-recent-period';

export const MIN_MOOD_DAYS = 3;
export const MIN_MOOD_SAMPLES = 4;

/** Stockholm dates are already normalized. Missing days contribute no value. */
export function dailyMeans(samples: readonly MoodSample[]) {
	const days = new Map<string, { sum: number; count: number }>();
	for (const { date, mood } of samples) {
		const day = days.get(date) ?? { sum: 0, count: 0 };
		day.sum += mood;
		day.count++;
		days.set(date, day);
	}
	return Array.from(days, ([date, day]) => ({ date, mood: day.sum / day.count, count: day.count }));
}

export function dailyAverage(samples: readonly MoodSample[]): number | null {
	const days = dailyMeans(samples);
	return days.length ? days.reduce((sum, day) => sum + day.mood, 0) / days.length : null;
}

export function sufficientMood(samples: readonly MoodSample[], minimum = MIN_MOOD_SAMPLES) {
	return samples.length >= minimum && new Set(samples.map(sample => sample.date)).size >= MIN_MOOD_DAYS;
}

export type PeriodComparison = {
	firstLabel: string;
	lastLabel: string;
	firstAverage: number;
	lastAverage: number;
	difference: number;
	direction: 'higher' | 'lower' | 'level';
};

export const MOOD_CHANGE_THRESHOLD = 0.75;

/** Fixed calendar edges, independent of how frequently someone writes. */
export function moodSegments(samples: readonly MoodSample[], start: string, end: string, period: 7 | 30 | 90 | 180) {
	const length = period === 7 ? 3 : period === 30 ? 14 : period / 3;
	const firstEnd = shiftDateKey(start, length - 1);
	const lastStart = shiftDateKey(end, 1 - length);
	const first = samples.filter(item => item.date >= start && item.date <= firstEnd);
	const last = samples.filter(item => item.date >= lastStart && item.date <= end);
	const minimum = period === 7 ? MIN_MOOD_DAYS : MIN_MOOD_SAMPLES;
	return {
		first, last, firstEnd, lastStart,
		comparable: sufficientMood(first, minimum) && sufficientMood(last, minimum),
		firstDays: dailyMeans(first),
		lastDays: dailyMeans(last)
	};
}
