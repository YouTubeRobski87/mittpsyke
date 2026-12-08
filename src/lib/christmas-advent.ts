import content from '../../docs/plans/advent-calendar-content.md?raw';
import { stockholmTodayKey } from '$lib/stockholm-date';

export function getAdventDay(date: Date): number {
	const [, month, day] = stockholmTodayKey(date).split('-');
	return month === '12' ? Math.min(Number(day), 24) : 0;
}

export const adventDoors = content.split(/\r?\n/).flatMap((line) => {
	const match = /^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/.exec(line);
	return match ? [{ day: Number(match[1]), title: match[2], text: match[3] }] : [];
});

if (adventDoors.length !== 24 || adventDoors.some(({ day }, index) => day !== index + 1)) {
	throw new Error('Adventskalendern ska innehålla luckorna 1–24 i ordning.');
}
