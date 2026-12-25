import { describe, expect, it } from 'vitest';
import {
	EVENING_CALM_PARKING_BUCKETS,
	EVENING_PARKING_BUCKETS,
	EVENING_THEMES
} from './evening-checkin';

// Checkin-ingångarna är avvecklade (renodling 2027 fas 2), men sparade
// kvällsincheckningar finns kvar i databasen, exporten och Framstegs
// historik. Etiketterna är därför ett historiskt kontrakt: id:n får aldrig
// döpas om eller tas bort, för då slutar sparade rader att gå att läsa.
describe('Historiska kvällsvärden', () => {
	it('har de avsedda, kontrollerade tema- och parkeringsvärdena', () => {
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

	it('har en läsbar etikett för varje sparat värde', () => {
		for (const value of [
			...EVENING_THEMES,
			...EVENING_PARKING_BUCKETS,
			...EVENING_CALM_PARKING_BUCKETS
		]) {
			expect(value.label.trim().length).toBeGreaterThan(0);
		}
	});
});
