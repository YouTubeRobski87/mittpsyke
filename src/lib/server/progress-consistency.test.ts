import { describe, expect, it } from 'vitest';
import { buildProgressAnalysis, getProgressPeriodBounds } from './progress-analysis';
import { buildDiaryProgressView } from '../diary-progress';
import { buildHalfYearView } from '../progress-half-year';
import { buildPeriodAnalysis, buildMoodTimelineView } from '../progress-reflection';
import { buildWeekSummary } from '../progress-week-summary';
import { shiftDateKey } from '../stockholm-date';

const now = new Date('2026-12-13T12:00Z');
const sample = (ago: number, mood: number) => ({ date: shiftDateKey('2026-12-13', -ago), mood });
const rows = (items: ReturnType<typeof sample>[]) =>
	items.map(({ date, mood }) => ({ created_at: date + 'T12:00Z', mood, text: '' }));

describe('Samma måendeunderlag i Återblick och dagboken', () => {
	it.each([30, 90, 180] as const)('avstår vid en eller två dagar under %i dagar', period => {
		const burst = Array.from({ length: 100 }, () => sample(0, 9));
		for (const samples of [burst, [...burst, ...Array.from({ length: 4 }, () => sample(period - 1, 2))]]) {
			const result = buildProgressAnalysis(rows(samples), period, now);
			expect(result.trend.direction).toBe('insufficient');
			expect(result.variability.direction).toBe('insufficient');
			expect(result.comparison).toBeNull();
			expect(result.insights).toEqual([]);
			expect(buildPeriodAnalysis(samples, period, now).insufficientData).toBe(true);
			expect(buildWeekSummary(samples, now).comparison).toBe('unknown');
			if (period !== 180) {
				expect(buildDiaryProgressView({ samples, period, now, heatmapData: null }).trend.direction).toBe('insufficient');
			}
		}
	});

	it('ger varje dag en röst, behåller svarens spann och räknar inte luckor', () => {
		const samples = [sample(29, 1), sample(29, 5), sample(28, 9), sample(27, 9),
			sample(2, 8), sample(1, 8), sample(0, 8), sample(0, 8)];
		const result = buildProgressAnalysis(rows(samples), 30, now);
		expect(result.windows[0]).toMatchObject({ mean: 7, samples: 4, days: 3, range: { min: 1, max: 9 } });
		expect(result.windows[1].mean).toBeNull();
		expect(result.moodSummary).toMatchObject({ mean: 7.5, activeDays: 6, entryCount: 8 });
		expect(result.comparison).toMatchObject({ firstAverage: 7, lastAverage: 8, direction: 'higher' });
		expect(buildDiaryProgressView({ samples, period: 30, now, heatmapData: null }).trend.direction).toBe('lighter');
		const repeated = [...samples, ...Array.from({ length: 80 }, () => sample(28, 9))];
		expect(buildProgressAnalysis(rows(repeated), 30, now).comparison).toEqual(result.comparison);
		expect(buildDiaryProgressView({ samples: repeated, period: 30, now, heatmapData: null }).trend.direction).toBe('lighter');
	});

	it.each([30, 90, 180] as const)('stoppar jämförelser vid avkortade %i dagar', period => {
		const data = rows(Array.from({ length: period }, (_, i) => sample(i, i < period / 2 ? 9 : 2)));
		expect(buildProgressAnalysis(data, period, now).comparison?.direction).toBe('higher');
		const result = buildProgressAnalysis(data, period, now, { truncated: true });
		if (period === 180) {
			const half = buildHalfYearView({ months: result.monthly, truncated: true, comparison: result.comparison });
			expect(half?.reflection.changes).toEqual([]);
			expect(half?.highest).toBeNull();
			expect(half?.hasDirection).toBe(false);
		}
		expect(result).toMatchObject({ comparison: null, windows: [], insights: [], halfYearSummary: [],
			periods: { best: null, worst: null }, recentComparison: { difference: null },
			themeMoodAssociations: [], weekdayPattern: null, recovery: { confidence: 'insufficient' } });
	});

	it.each(['2026-12-13', '2026-05-12'])('täcker alla 180 dygn över tidsomställning fram till %s', end => {
		const anchor = new Date(end + 'T12:00Z');
		const { start } = getProgressPeriodBounds(180, anchor);
		const data = Array.from({ length: 180 }, (_, i) => ({ date: shiftDateKey(start, i), mood: i < 90 ? 3 : 7 }));
		const result = buildProgressAnalysis(rows(data), 180, anchor);
		expect(result.monthly).toHaveLength(7);
		for (const month of result.monthly) {
			expect(month.activeDays).toBe(data.filter(day => day.date.startsWith(month.month)).length);
		}
		expect(result.windows.reduce((sum, w) => sum + w.days, 0)).toBe(180);
		expect(buildHalfYearView({ months: result.monthly, comparison: result.comparison })?.edges).toEqual(result.comparison);
		expect(buildMoodTimelineView(data, 180, anchor).sampleCount).toBe(180);
	});

	it('använder samma gräns vid tre respektive fyra svar per del', () => {
		const sparse = [sample(27, 4), sample(24, 4), sample(19, 4), sample(7, 6), sample(5, 6), sample(1, 6)];
		for (const samples of [sparse, [...sparse, sample(27, 4), sample(1, 6)]]) {
			const enough = samples.length === 8;
			const result = buildProgressAnalysis(rows(samples), 30, now);
			expect(Boolean(result.comparison)).toBe(enough);
			expect(buildDiaryProgressView({ samples, period: 30, now, heatmapData: null }).trend.direction)
				.toBe(enough ? 'lighter' : 'insufficient');
			expect(buildPeriodAnalysis(samples, 30, now).observations.some(text => text.includes('något högre'))).toBe(enough);
		}
	});

	it('väger veckans dagar lika även när en dag har många svar', () => {
		const samples = [...Array.from({ length: 60 }, () => sample(0, 1)), sample(1, 10), sample(2, 10),
			sample(7, 5), sample(8, 5), sample(9, 5)];
		expect(buildWeekSummary(samples, now)).toMatchObject({ comparison: 'higher', activeDays: 3, checkInCount: 62 });
		expect(buildMoodTimelineView(samples, 90, now).points.at(-1)).toMatchObject({ value: 7, count: 62 });
	});

	it('jämför textandelar även när antalet omnämnanden ökar', () => {
		const data = Array.from({ length: 30 }, (_, i) => ({
			created_at: sample(i < 6 ? 89 - i : i, 5).date + 'T12:00Z',
			mood: null, text: i < 4 || (i >= 6 && i < 12) ? 'Stress.' : 'En vanlig dag.'
		}));
		const change = buildProgressAnalysis(data, 90, now).insights.find(item => item.id === 'theme-change:Stress');
		expect(change?.evidence).toContain('6 av 24');
		expect(change?.evidence).toContain('4 av 6');
		expect(change?.title).toContain('mindre');
	});
});
