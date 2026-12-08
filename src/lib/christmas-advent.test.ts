import { describe, expect, it } from 'vitest';
import { adventDoors, getAdventDay } from './christmas-advent';

describe('adventskalendern', () => {
	it.each([
		['2026-11-30T22:59:59Z', 0],
		['2026-11-30T23:00:00Z', 1],
		['2026-12-07T22:59:59Z', 7],
		['2026-12-07T23:00:00Z', 8],
		['2026-12-23T23:00:00Z', 24],
		['2026-12-24T23:00:00Z', 24],
		['2026-12-31T22:59:59Z', 24],
		['2026-12-31T23:00:00Z', 0],
		['2027-11-30T23:00:00Z', 1]
	])('följer Stockholms kalender vid %s', (instant, expected) => {
		expect(getAdventDay(new Date(instant))).toBe(expected);
	});

	it('läser alla färdiga luckor från innehållsfilen', () => {
		expect(adventDoors.map(({ day }) => day)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
		expect(adventDoors[0]).toMatchObject({ title: 'En stund av stillhet' });
		expect(adventDoors[7]).toMatchObject({ text: 'Vad kan du låta vänta till en annan dag?' });
		expect(adventDoors.every(({ title, text }) => title.length > 0 && text.length > 0)).toBe(true);
	});
});
