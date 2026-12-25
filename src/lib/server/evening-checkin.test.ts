import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
	EVENING_PATTERN_ROW_LIMIT,
	getEveningCheckinDate,
	loadEveningPatternRows
} from './evening-checkin';

// Skrivvägen är borttagen (renodling 2027 fas 2); kvar är läsningen av
// sparade kvällsincheckningar för Framstegs historikvy.
describe('getEveningCheckinDate', () => {
	it('räknar datum i Stockholm, inte UTC', () => {
		expect(getEveningCheckinDate(new Date('2026-07-14T22:30:00.000Z'))).toBe('2026-07-15');
	});
});

describe('loadEveningPatternRows', () => {
	/** Fångar exakt vad frågan begär, så kolumnlistan och fönstret går att granska. */
	function fakeClient(result: { data?: unknown; error?: { message: string } | null } = {}) {
		const query: Record<string, unknown> = {};
		const builder = {
			select: (columns: string) => {
				query.columns = columns;
				return builder;
			},
			eq: (column: string, value: unknown) => {
				query[column] = value;
				return builder;
			},
			gte: (column: string, value: unknown) => {
				query.gteColumn = column;
				query.gteValue = value;
				return builder;
			},
			order: () => builder,
			limit: (value: number) => {
				query.limit = value;
				return Promise.resolve({ data: result.data ?? [], error: result.error ?? null });
			}
		};
		const client = {
			from: (table: string) => {
				query.table = table;
				return builder;
			}
		} as unknown as SupabaseClient;
		return { client, query };
	}

	it('hämtar bara de tre strukturfälten, aldrig fritexten', async () => {
		const { client, query } = fakeClient();

		await loadEveningPatternRows(client, 'user-1', new Date('2026-09-19T20:00:00.000Z'));

		expect(query.table).toBe('evening_checkins');
		expect(query.columns).toBe('theme_id, parking_bucket, checkin_date');
		expect(String(query.columns)).not.toContain('thought');
		expect(query.user_id).toBe('user-1');
	});

	it('begränsar läsningen till det fönster sektionen kan använda', async () => {
		const { client, query } = fakeClient();

		await loadEveningPatternRows(client, 'user-1', new Date('2026-09-19T20:00:00.000Z'));

		// Svensk kalenderdag minus EVENING_PATTERN_WINDOW_DAYS.
		expect(query.gteColumn).toBe('checkin_date');
		expect(query.gteValue).toBe('2025-09-19');
		expect(query.limit).toBe(EVENING_PATTERN_ROW_LIMIT);
	});

	it('ger en tom lista utan användare, utan att fråga databasen', async () => {
		const { client, query } = fakeClient();

		expect(await loadEveningPatternRows(client, null)).toEqual({ rows: [], status: 'complete' });
		expect(query.table).toBeUndefined();
	});

	it('stoppar jämförelser när täckning saknas', async () => {
		const { client } = fakeClient({ data: [{ checkin_date: '2026-09-10' }] });
		expect(await loadEveningPatternRows(client, 'user-1')).toEqual({ rows: [], status: 'limited' });
	});

	it('skiljer läsfel från tom historik', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { client } = fakeClient({ data: null, error: { message: 'nere' } });

		expect(await loadEveningPatternRows(client, 'user-1')).toEqual({ rows: [], status: 'error' });
	});
});
