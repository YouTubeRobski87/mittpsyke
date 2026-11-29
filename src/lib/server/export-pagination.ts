// Sidvis läsning för dataexporten.
//
// PostgREST (Supabase) lämnar högst ett visst antal rader per fråga (max rows,
// standard 1000) och svarar då utan fel. En export som läser allt i en fråga
// kan därför tyst tappa de nyaste raderna och ändå se fullständig ut.
//
// Här läses varje del sida för sida, och det exakta radantalet hämtas med
// första sidan. Nästa sida börjar där föregående slutade, oavsett hur många
// rader servern faktiskt lämnade, så en lägre serverinställning än PAGE_SIZE
// fungerar också. Stämmer antalet inte (en sida kommer tom, antalet ändras
// under läsningen eller servern lämnar inget antal) kastas ett fel. Anroparen
// markerar då delen som ofullständig. En avkortad del får aldrig se
// fullständig ut.

/** Sidstorlek. Under Supabases standardgräns på 1000 rader. */
export const EXPORT_PAGE_SIZE = 500;

/** Antal samtals-id per fråga när meddelanden läses, så att adressen inte blir för lång. */
export const EXPORT_ID_CHUNK_SIZE = 100;

/** Felkoden anger varför läsningen inte gick att verifiera. Inget innehåll. */
export class ExportPaginationError extends Error {
	constructor(public readonly code: 'count_missing' | 'count_changed' | 'short_read' | 'row_count_mismatch') {
		super(`Exporten kunde inte verifiera radantalet (${code})`);
		this.name = 'ExportPaginationError';
	}
}

export type PageResult<T> = {
	data: T[] | null;
	error: unknown;
	count: number | null;
};

/**
 * Läser alla rader via fetchPage(from, to), där from/to är radindex inklusive
 * (som PostgREST:s range). fetchPage ska be om exakt antal (count: 'exact')
 * och sortera stabilt, med en unik kolumn sist.
 */
export async function readAllPages<T>(
	fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
	pageSize = EXPORT_PAGE_SIZE
): Promise<T[]> {
	const rows: T[] = [];
	let expected: number | null = null;

	do {
		const from = rows.length;
		const { data, error, count } = await fetchPage(from, from + pageSize - 1);
		if (error) throw error;
		if (typeof count !== 'number') throw new ExportPaginationError('count_missing');
		if (expected === null) expected = count;
		else if (count !== expected) throw new ExportPaginationError('count_changed');

		const page = data ?? [];
		if (page.length === 0 && rows.length < expected) throw new ExportPaginationError('short_read');
		rows.push(...page);
	} while (rows.length < expected);

	if (rows.length !== expected) throw new ExportPaginationError('row_count_mismatch');
	return rows;
}

/** Delar en lista i bitar om högst size element. */
export function chunk<T>(values: readonly T[], size = EXPORT_ID_CHUNK_SIZE): T[][] {
	const chunks: T[][] = [];
	for (let i = 0; i < values.length; i += size) chunks.push(values.slice(i, i + size));
	return chunks;
}
