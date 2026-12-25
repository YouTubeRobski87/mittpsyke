import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const route = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');

describe('Återblick laddar bara det sidan visar', () => {
	it('startar laddningen för inloggade besökare', () => {
		const start = route.indexOf('onMount(() => {');
		expect(route.slice(start, route.indexOf('\n\t});', start))).toContain('void loadProgressData();');
	});

	it('hämtar måendetidslinjen först efter samtycke', () => {
		const loader = route.slice(
			route.indexOf('async function loadProgressData()'),
			route.indexOf('function maybeLoadInsights()')
		);
		expect(loader).toMatch(/hasSensitiveDataConsent\s*\? await fetch\('\/api\/diary\/stats-timeline'/);
		expect(loader).toContain('applyMoodTimeline(moodTimeline);');
	});

	it('hämtar varken streak, milstolpar eller aktivitetskarta', () => {
		expect(route).not.toMatch(/\/api\/diary\/(streak|milestones|heatmap)/);
	});
});

describe('ordningen i Mina insikter', () => {
	it('börjar med egna ord och lägger siffrorna efter', () => {
		const panel = route.slice(route.indexOf('id="progress-panel-insights"'), route.indexOf('id="progress-panel-mood"'));
		const order = ['<RecurringThemesCard', '<PeriodSummaryCard', '<LighterDaysCard', '<PeriodObservations', 'data-testid="support-suggestions"', '{@render helpfulReminders()}'].map((part) => panel.indexOf(part));
		expect(order.every((index) => index > -1)).toBe(true);
		expect(order).toEqual([...order].sort((a, b) => a - b));
	});
});
