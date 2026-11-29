import { describe, expect, it } from 'vitest';
import { chunk, ExportPaginationError, readAllPages, type PageResult } from './export-pagination';

/** Simulerar PostgREST: högst maxRows rader per svar, exakt antal i count. */
function server(rows: number[], maxRows: number, mutate?: (call: number, rows: number[]) => void) {
	let calls = 0;
	const ranges: [number, number][] = [];
	const fetchPage = async (from: number, to: number): Promise<PageResult<number>> => {
		calls += 1;
		mutate?.(calls, rows);
		ranges.push([from, to]);
		return { data: rows.slice(from, Math.min(to + 1, from + maxRows)), error: null, count: rows.length };
	};
	return { fetchPage, ranges, calls: () => calls };
}

describe('readAllPages', () => {
	it('läser alla rader i flera sidor', async () => {
		const rows = Array.from({ length: 1234 }, (_, i) => i);
		const s = server(rows, 1000);
		expect(await readAllPages(s.fetchPage, 500)).toEqual(rows);
		expect(s.ranges).toEqual([[0, 499], [500, 999], [1000, 1499]]);
	});

	it('fortsätter där servern slutade när radgränsen är lägre än sidstorleken', async () => {
		const rows = Array.from({ length: 25 }, (_, i) => i);
		const s = server(rows, 10);
		expect(await readAllPages(s.fetchPage, 500)).toEqual(rows);
		expect(s.calls()).toBe(3);
	});

	it('en tom tabell ger en tom lista efter en fråga', async () => {
		const s = server([], 1000);
		expect(await readAllPages(s.fetchPage)).toEqual([]);
		expect(s.calls()).toBe(1);
	});

	it('kastar när radantalet saknas', async () => {
		await expect(readAllPages(async () => ({ data: [1], error: null, count: null }))).rejects.toMatchObject({ code: 'count_missing' });
	});

	it('kastar när en sida kommer tom innan alla rader lästs', async () => {
		await expect(readAllPages(async (from) => ({ data: from === 0 ? [1, 2] : [], error: null, count: 5 }), 2)).rejects.toBeInstanceOf(ExportPaginationError);
	});

	it('kastar när antalet ändras under läsningen', async () => {
		const rows = Array.from({ length: 30 }, (_, i) => i);
		const s = server(rows, 10, (call, list) => {
			if (call === 2) list.push(99);
		});
		await expect(readAllPages(s.fetchPage, 10)).rejects.toMatchObject({ code: 'count_changed' });
	});

	it('kastar när servern lämnar fler rader än antalet', async () => {
		await expect(readAllPages(async () => ({ data: [1, 2, 3], error: null, count: 2 }))).rejects.toMatchObject({ code: 'row_count_mismatch' });
	});

	it('vidarebefordrar databasfel', async () => {
		const error = { code: '42501', message: 'nekad' };
		await expect(readAllPages(async () => ({ data: null, error, count: null }))).rejects.toBe(error);
	});
});

describe('chunk', () => {
	it('delar upp i bitar om högst 100', () => {
		const parts = chunk(Array.from({ length: 250 }, (_, i) => i));
		expect(parts.map((p) => p.length)).toEqual([100, 100, 50]);
	});
});
