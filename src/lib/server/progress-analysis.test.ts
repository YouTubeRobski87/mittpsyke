import { describe, expect, it } from 'vitest';
import { buildProgressAnalysis, getProgressPeriodBounds } from './progress-analysis';
import type { DiaryInsightRow } from './diary-insight-analysis';

const NOW = new Date('2026-08-15T12:00:00.000Z');

function row(date: string, mood: number | null, text = ''): DiaryInsightRow {
	return { created_at: `${date}T12:00:00.000Z`, mood, text };
}

function days(start: string, values: number[], textForIndex: (index: number) => string = () => ''): DiaryInsightRow[] {
	const startDate = new Date(`${start}T12:00:00.000Z`);
	return values.map((mood, index) => {
		const date = new Date(startDate);
		date.setUTCDate(date.getUTCDate() + index * 3);
		return row(date.toISOString().slice(0, 10), mood, textForIndex(index));
	});
}

describe('Återblickens tidsintervall', () => {
	it.each([30, 90, 180] as const)('täcker alla %i dagar en gång', period => {
		const { start, end } = getProgressPeriodBounds(period, NOW);
		const windows = buildProgressAnalysis([row(start, 1), row(end, 10)], period, NOW).windows;
		expect(windows).toHaveLength(period === 180 ? 6 : 3);
		expect(windows[0]).toMatchObject({ start, mean: 1 });
		expect(windows.at(-1)).toMatchObject({ end, mean: 10 });
		for (const [index, part] of windows.entries()) {
			expect(Date.parse(part.end) - Date.parse(part.start)).toBe((period / windows.length - 1) * 86400000);
			if (index) expect(Date.parse(part.start) - Date.parse(windows[index - 1].end)).toBe(86400000);
		}
	});

	it('skiljer dagar från svar och lämnar luckor utan medelvärde', () => {
		const rows = [row('2026-07-17', 3), row('2026-07-17', 7), row('2026-07-30', null, 'Privat rad')];
		const { windows } = buildProgressAnalysis(rows, 30, NOW);
		expect(windows[0]).toMatchObject({ mean: 5, range: { min: 3, max: 7 }, days: 1, samples: 2, entries: 0 });
		expect(windows[1]).toMatchObject({ mean: null, days: 0, entries: 1 });
		expect(JSON.stringify(windows)).not.toContain('Privat rad');
		expect(buildProgressAnalysis(rows, 30, NOW, { truncated: true }).windows).toEqual([]);
	});

	it('räknar endast uttryckliga val en gång per inlägg och inom perioden', () => {
		const rows = [
			{ ...row('2026-07-16', 8), tags: ['mp:helpful:v1:rest'] },
			{ ...row('2026-07-17', null), tags: ['mp:helpful:v1:music', 'mp:helpful:v1:music'] },
			{ ...row('2026-07-28', 9, 'Musik och vila'), tags: ['Musik', 'rest', 'mp:helpful:v1:unknown'] },
			{ ...row('2026-08-15', 2, 'En rad'), tags: ['mp:helpful:v1:music', 'mp:helpful:v1:walk'] }
		];
		expect(buildProgressAnalysis(rows, 30, NOW).windows.map(part => part.helpful)).toEqual([
			[{ item: 'music', count: 1 }], [], [{ item: 'walk', count: 1 }, { item: 'music', count: 1 }]
		]);
		expect(buildProgressAnalysis(rows, 90, NOW).windows[1].helpful).toEqual([{ item: 'rest', count: 1 }]);
	});

	it('räknar återkommande teman först efter användarens korrigeringar', () => {
		const rows = ['2026-07-21', '2026-07-29', '2026-08-06'].map(date => row(date, null, 'Har sovit dåligt i natt.'));
		expect(buildProgressAnalysis(rows, 30, NOW).windows.map(part => part.themes[0]?.count)).toEqual([1, 1, 1]);
		const hidden = buildProgressAnalysis(rows, 30, NOW, { themeOverrides: { Sömn: { hidden: true } } });
		expect(hidden.windows.flatMap(part => part.themes)).toEqual([]);
	});
});

describe('Framstegsanalysens skala och riktning', () => {
	it('tolkar högre värde som högre registrerat mående', () => {
		const analysis = buildProgressAnalysis([
			...days('2026-02-18', [2, 3, 3, 4, 2, 3, 4, 3]),
			...days('2026-06-17', [7, 8, 8, 9, 7, 8, 9, 8])
		], 180, NOW);
		expect(analysis.trend.direction).toBe('clearly-higher');
		expect(analysis.insights.some((item) => item.title.includes('högre'))).toBe(true);
	});

	it('identifierar en tydlig lägre riktning', () => {
		const analysis = buildProgressAnalysis([
			...days('2026-02-18', [9, 8, 8, 7, 9, 8, 7, 8]),
			...days('2026-06-17', [4, 3, 3, 2, 4, 3, 2, 3])
		], 180, NOW);
		expect(analysis.trend.direction).toBe('clearly-lower');
	});

	it('säger ungefär oförändrat när värden varierar runt samma nivå', () => {
		const analysis = buildProgressAnalysis([
			...days('2026-02-18', [5, 6, 5, 6, 6, 5, 6, 5]),
			...days('2026-06-17', [5, 6, 5, 6, 6, 5, 6, 5])
		], 180, NOW);
		expect(analysis.trend.direction).toBe('unchanged');
		expect(analysis.insights[0]?.title).toBe('Ingen tydlig långsiktig riktning');
	});

	it('skiljer ökad variation från en försämring', () => {
		const analysis = buildProgressAnalysis([
			...days('2026-02-18', [6, 6, 6, 6, 6, 6, 6, 6]),
			...days('2026-06-17', [3, 9, 3, 9, 3, 9, 3, 9])
		], 180, NOW);
		expect(analysis.variability.direction).toBe('more-varied');
		expect(analysis.insights.some((item) => item.id === 'variability')).toBe(true);
	});
});

describe('Framstegsanalysens temaunderlag', () => {
	it('sprider inte generiska ord till teman eller humörsamband', () => {
		const generic = ['Det är mycket på bordet.', 'Jag vill läsa en bok.', 'Jag var ute en stund.', 'Okej.'];
		const rows = days('2026-07-18', [8, 8, 8, 8, 4, 4, 4, 4], (index) => generic[index % generic.length]);
		const analysis = buildProgressAnalysis(rows, 30, NOW);

		expect(analysis.themes).toEqual([]);
		expect(analysis.themeMoodAssociations).toEqual([]);
	});

	it('identifierar en robust tema × mående-association utan kausal formulering', () => {
		const rows: DiaryInsightRow[] = [
			...days('2026-07-18', [3, 3, 3, 3, 3, 3], () => 'Stress och press tar mycket plats i dag.'),
			...days('2026-08-05', [8, 8, 8, 8, 8, 8], () => 'En lugn promenad i naturen i dag.')
		];
		const analysis = buildProgressAnalysis(rows, 90, new Date('2026-08-22T12:00:00.000Z'));
		const stress = analysis.themeMoodAssociations.find((item) => item.theme === 'Stress');
		expect(stress).toMatchObject({ direction: 'lower' });
		expect(analysis.insights.find((item) => item.id === 'association:Stress')?.evidence).toContain('samband, inte vad som orsakar');
	});

	it('filtrerar bort en falsk association med bara två temadagar', () => {
		const rows: DiaryInsightRow[] = [
			row('2026-07-20', 2, 'Stress i dag.'), row('2026-07-22', 2, 'Stress igen.'),
			...days('2026-07-24', [7, 7, 7, 7, 7, 7], () => 'Jag skrev några rader.')
		];
		const analysis = buildProgressAnalysis(rows, 30, NOW);
		expect(analysis.themeMoodAssociations.find((item) => item.theme === 'Stress')).toBeUndefined();
	});
});

describe('Framstegsanalysens täckning', () => {
	it('jämför kalenderblock, inte första och sista fjärdedelen av datapunkter', () => {
		const rows = [
			...days('2026-02-18', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]),
			...days('2026-06-17', [8, 8, 8, 8])
		];
		const analysis = buildProgressAnalysis(rows, 180, NOW);
		expect(analysis.trend.direction).toBe('clearly-higher');
		expect(analysis.insights.find((item) => item.id === 'trend')?.evidence).toContain('17 februari');
		expect(analysis.insights.find((item) => item.id === 'trend')?.evidence).toContain('17 juni');
	});

	it('avstår från trend när ett kalenderblock saknar tillräckligt underlag', () => {
		const analysis = buildProgressAnalysis([
			...days('2026-02-18', [2, 2, 2, 2, 2, 2]),
			...days('2026-06-17', [8, 8])
		], 180, NOW);
		expect(analysis.trend.direction).toBe('insufficient');
		expect(analysis.insights.some((item) => item.id === 'trend')).toBe(false);
	});

	it('drar ingen slutsats mellan början och slutet när äldre rader har fallit bort', () => {
		const rows = [
			...days('2026-03-18', [2, 2, 2, 2, 2]),
			...days('2026-04-03', [2, 2, 2, 2, 2]),
			...days('2026-06-20', [5, 9, 5, 9, 5], () => 'Stress och press i dag.'),
			...days('2026-07-10', [5, 9, 5, 9, 5], () => 'Stress och press i dag.')
		];
		rows[0].text = 'Stress och press i dag.';
		rows[1].text = 'Stress och press i dag.';
		const complete = buildProgressAnalysis(rows, 180, NOW);
		const truncated = buildProgressAnalysis(rows, 180, NOW, { truncated: true });

		expect(complete.trend.direction).toBe('clearly-higher');
		expect(complete.variability.direction).toBe('more-varied');

		expect(truncated.trend.direction).toBe('insufficient');
		expect(truncated.variability.direction).toBe('insufficient');
		expect(truncated.longPeriodSummary).toContain('någon tydlig riktning går inte att se');
		const comparisons = ['trend', 'variability'];
		for (const items of [truncated.insights, truncated.halfYearSummary]) {
			expect(items.some((item) => comparisons.includes(item.id))).toBe(false);
		}
		expect(truncated.moodSummary).toEqual(complete.moodSummary);
		expect(truncated.monthly).toEqual(complete.monthly);

		const textOnly = rows.map((row) => ({ ...row, mood: null, text: row.text || 'Jag skrev några rader.' }));
		const fullTextAnalysis = buildProgressAnalysis(textOnly, 180, NOW);
		const partialTextAnalysis = buildProgressAnalysis(textOnly, 180, NOW, { truncated: true });
		expect(fullTextAnalysis.insights.map((item) => item.id)).toContain('theme-change:Stress');
		expect(partialTextAnalysis.insights.map((item) => item.id)).not.toContain('theme-change:Stress');
		expect(partialTextAnalysis.themes).toEqual(fullTextAnalysis.themes);
	});

	it('skapar månadstäckning för hela sexmånadersperioden', () => {
		const rows = [
			...days('2026-02-18', [5, 5, 5, 5]),
			...days('2026-03-03', [5, 5, 5, 5]),
			...days('2026-04-03', [5, 5, 5, 5]),
			...days('2026-05-03', [5, 5, 5, 5]),
			...days('2026-06-03', [5, 5, 5, 5]),
			...days('2026-07-03', [5, 5, 5, 5])
		];
		const analysis = buildProgressAnalysis(rows, 180, NOW);
		expect(analysis.monthly.map(month => month.month)).toEqual([
			'2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08'
		]);
		expect(analysis.monthly.reduce((total, month) => total + month.entryCount, 0)).toBe(rows.length);
		expect(analysis.coverage.periodStart).toBe('2026-02-17');
		expect(analysis.coverage.periodEnd).toBe('2026-08-15');
	});

	it('identifierar tema som tar mer plats senare först med tillräckligt textunderlag', () => {
		const rows = [
			...days('2026-02-18', [6, 6, 6, 6], (index) => index < 2 ? 'Sömnen nämns kort.' : 'En vanlig dag.'),
			...days('2026-06-17', [6, 6, 6, 6], () => 'Sömnen och natten tar plats i texten.')
		];
		const analysis = buildProgressAnalysis(rows, 180, NOW);
		expect(analysis.insights.some((item) => item.id === 'theme-change:Sömn')).toBe(true);
	});

	it('gör ingen temaförändringsslutsats när den ena perioden är för tunn', () => {
		const rows = [
			...days('2026-02-18', [6, 6, 6, 6], () => 'En vanlig dag.'),
			...days('2026-06-17', [6], () => 'Sömnen tar plats.')
		];
		const analysis = buildProgressAnalysis(rows, 180, NOW);
		expect(analysis.insights.some((item) => item.id === 'theme-change:Sömn')).toBe(false);
	});

	it('markerar ett query-cap som truncerat underlag utan att exponera råtext', () => {
		const privateText = 'Privat anteckning som aldrig får finnas i analysresultatet.';
		const analysis = buildProgressAnalysis(days('2026-07-20', [6, 6, 6, 6], () => privateText), 30, NOW, { truncated: true });
		expect(analysis.coverage.truncated).toBe(true);
		expect(JSON.stringify(analysis)).not.toContain(privateText);
	});

	it('ger stabila kalendergränser för endpointens periodfilter', () => {
		expect(getProgressPeriodBounds(30, NOW)).toEqual({ start: '2026-07-17', end: '2026-08-15' });
		expect(getProgressPeriodBounds(90, NOW)).toEqual({ start: '2026-05-18', end: '2026-08-15' });
	});

	it('hanterar tomt och mycket litet underlag utan NaN eller påhittad trend', () => {
		for (const rows of [[], [row('2026-08-14', 6)]]) {
			const analysis = buildProgressAnalysis(rows, 30, NOW);
			expect(analysis.trend.direction).toBe('insufficient');
			expect(JSON.stringify(analysis)).not.toContain('NaN');
			expect(JSON.stringify(analysis)).not.toContain('Infinity');
		}
	});

	it('räknar flera registreringar samma dag men bara en aktiv måendedag', () => {
		const analysis = buildProgressAnalysis([
			row('2026-08-10', 4), row('2026-08-10', 8), row('2026-08-11', 6)
		], 30, NOW);
		expect(analysis.moodSummary.entryCount).toBe(3);
		expect(analysis.moodSummary.activeDays).toBe(2);
	});

	it('markerar månader med för glest underlag utan att göra dem till ett måendeutfall', () => {
		const rows = [
			...days('2026-03-01', [4, 4, 4, 4]),
			row('2026-04-10', 10),
			...days('2026-05-01', [8, 8, 8, 8])
		];
		const analysis = buildProgressAnalysis(rows, 180, NOW);
		expect(analysis.monthly.find((month) => month.month === '2026-04')).toMatchObject({ status: 'thin', mean: null });
	});

	it('bygger en sexmånaderssammanfattning men inte samma djup för 30 dagar', () => {
		const rows = days('2026-02-20', [3, 3, 4, 4, 7, 7, 8, 8], () => 'Stress och sömn återkommer.');
		expect(buildProgressAnalysis(rows, 180, NOW).halfYearSummary.length).toBeGreaterThan(0);
		expect(buildProgressAnalysis(rows, 30, NOW).halfYearSummary).toEqual([]);
	});

	it('begränsar halvåret till högst fyra primära observationer', () => {
		const rows = [
			...days('2026-02-18', [2, 3, 2, 3, 2, 3, 2, 3], () => 'Stress och sömn tar plats.'),
			...days('2026-06-17', [8, 9, 8, 9, 8, 9, 8, 9], () => 'Sömn och promenad tar plats.')
		];
		const analysis = buildProgressAnalysis(rows, 180, NOW);

		expect(analysis.insights.length).toBeLessThanOrEqual(4);
		expect(analysis.halfYearSummary.length).toBeLessThanOrEqual(4);
	});

	it('hanterar en stor dagbok och luckor utan att göra råtext till klientdata', () => {
		const start = new Date('2026-02-17T12:00:00.000Z');
		const rows = Array.from({ length: 288 }, (_, index) => {
			const date = new Date(start);
			date.setUTCDate(date.getUTCDate() + Math.floor(index / 3) * 2);
			return row(date.toISOString().slice(0, 10), index % 5 === 0 ? 4 : 7, index % 4 === 0 ? 'Stress kring jobbet.' : 'En vanlig reflektion.');
		});
		const analysis = buildProgressAnalysis(rows, 180, NOW);
		expect(analysis.coverage.textEntryCount).toBeGreaterThan(100);
		expect(analysis.insights.length).toBeLessThanOrEqual(5);
		expect(JSON.stringify(analysis)).not.toContain('En vanlig reflektion');
	});

	it('håller konstant mående neutralt och klarar period över årsskifte', () => {
		const rows = [
			...days('2025-08-18', Array.from({ length: 8 }, () => 6)),
			...days('2025-12-15', Array.from({ length: 8 }, () => 6))
		];
		const analysis = buildProgressAnalysis(rows, 180, new Date('2026-02-10T12:00:00.000Z'));
		expect(analysis.trend.direction).toBe('unchanged');
		expect(analysis.moodSummary.standardDeviation).toBe(0);
	});

	it('skiljer texter utan mående från mående utan text', () => {
		const analysis = buildProgressAnalysis([
			row('2026-08-02', null, 'En text utan mående.'),
			row('2026-08-03', 6),
			row('2026-08-04', 7)
		], 30, NOW);
		expect(analysis.coverage.textEntryCount).toBe(1);
		expect(analysis.moodSummary.entryCount).toBe(2);
		expect(analysis.coverage.activeDays).toBe(3);
	});
});
