import { describe, expect, it } from 'vitest';
import {
	EVENING_CALM_PARKING_BUCKETS,
	EVENING_PARKING_BUCKETS,
	EVENING_THEMES
} from './evening-checkin';

// Incheckningsflödet är borttaget (renodling 2027 fas 2), men sparade
// kvällsincheckningar finns kvar i historikvyn och kontoexporten. Värdena
// nedan är därför ett historiskt kontrakt: id:n får aldrig döpas om eller
// tas bort, för då ändras betydelsen av redan sparade rader.
describe('Sparade kvällsincheckningars värden', () => {
	it('behåller de avsedda, kontrollerade tema- och parkeringsvärdena', () => {
		expect(EVENING_THEMES.map((theme) => theme.id)).toEqual([
			'racing_thoughts',
			'body_anxiety',
			'loneliness',
			'tomorrow',
			'feeling_okay',
			'other'
		]);
		expect(EVENING_PARKING_BUCKETS.map((bucket) => bucket.id)).toEqual([
			'tomorrow',
			'small_step',
			'not_tonight'
		]);
		expect(EVENING_CALM_PARKING_BUCKETS.map((bucket) => bucket.id)).toEqual([
			'let_it_be',
			'carry_it',
			'take_it_easy'
		]);
	});

	it('har en läsbar etikett för varje historiskt värde', () => {
		for (const value of [
			...EVENING_THEMES,
			...EVENING_PARKING_BUCKETS,
			...EVENING_CALM_PARKING_BUCKETS
		]) {
			expect(value.label.trim().length, value.id).toBeGreaterThan(0);
		}
	});
});
