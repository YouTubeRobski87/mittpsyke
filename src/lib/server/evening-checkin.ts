import type { SupabaseClient } from '@supabase/supabase-js';
import type { EveningPatternRow } from '$lib/evening-patterns';
import { shiftDateKey } from '$lib/stockholm-date';

// Läsning av sparade kvällsincheckningar för Framstegs "Kvällar över tid".
//
// Den skrivande ytan (api/evening-checkins) och checkin-ingångarna
// avvecklades i renodling 2027 fas 2. Tabellen evening_checkins,
// kontoexporten och kontoraderingen är orörda; den här modulen är bara
// den historiska läsningen som är kvar.

const TABLE = 'evening_checkins';
const STOCKHOLM_DATE_FORMATTER = new Intl.DateTimeFormat('sv-CA', {
	timeZone: 'Europe/Stockholm',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit'
});

export function getEveningCheckinDate(now = new Date()): string {
	return STOCKHOLM_DATE_FORMATTER.format(now);
}

/**
 * Så långt bakåt "Kvällar över tid" behöver läsa: längsta perioden (180 dagar)
 * plus dess jämförelseperiod, med marginal. Äldre kvällar kan inte påverka
 * någon av sektionens observationer.
 */
export const EVENING_PATTERN_WINDOW_DAYS = 365;

/** Taket på antal rader. Fler kvällar än så ryms inte i fönstret ovan ändå. */
export const EVENING_PATTERN_ROW_LIMIT = 500;

/**
 * Underlaget till "Kvällar över tid".
 *
 * Selekterar AVSIKTLIGT bara `theme_id`, `parking_bucket` och `checkin_date`.
 * Fritexten i `thought` lämnar aldrig databasen för den här vyn - den är
 * användarens egen och analyseras inte. Se evening-patterns.test.ts, som
 * slår fast att kolumnlistan inte innehåller `thought`.
 */
export async function loadEveningPatternRows(
	supabase: SupabaseClient,
	userId: string | null | undefined,
	now = new Date()
): Promise<{ rows: EveningPatternRow[]; status: 'complete' | 'limited' | 'error' }> {
	if (!userId) return { rows: [], status: 'complete' };
	try {
		const { data, error, count } = await supabase
			.from(TABLE)
			.select('theme_id, parking_bucket, checkin_date', { count: 'exact' })
			.eq('user_id', userId)
			.gte('checkin_date', shiftDateKey(getEveningCheckinDate(now), -EVENING_PATTERN_WINDOW_DAYS))
			.order('checkin_date', { ascending: false })
			.limit(EVENING_PATTERN_ROW_LIMIT);

		if (error || !data) return { rows: [], status: 'error' };
		if (count !== data.length) return { rows: [], status: 'limited' };
		return { rows: data as EveningPatternRow[], status: 'complete' };
	} catch {
		return { rows: [], status: 'error' };
	}
}

