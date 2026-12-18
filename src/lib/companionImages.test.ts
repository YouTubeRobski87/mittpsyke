import { expect, it } from 'vitest';
import sharp from 'sharp';
import { companionSrcset } from './companionImages';
import { COMPANION_PORTRAIT_IMAGE } from './progressCompanion';
import { BEAR_COMPANION_POSES } from './companionPoseManifest';

const sources = [COMPANION_PORTRAIT_IMAGE, ...BEAR_COMPANION_POSES.flatMap(
	(pose) => pose.frames.map((frame) => frame.src)
)];

it.each(sources)('behåller format, proportioner och transparens för %s', async (src) => {
	const list = companionSrcset(src);
	if (!src.endsWith('.png')) {
		expect(list).toBeUndefined();
		return;
	}
	const original = await sharp('static' + src).metadata();
	const entries = list!.split(', ');
	expect(entries).toHaveLength(4);
	expect(entries.at(-1)).toBe(`${src} ${original.width}w`);
	for (const entry of entries.slice(0, -1)) {
		const [path, descriptor] = entry.split(' ');
		const meta = await sharp('static' + path).metadata();
		expect(descriptor).toBe(`${meta.width}w`);
		expect(meta.hasAlpha).toBe(true);
		expect(meta.height).toBe(Math.round(original.height * meta.width / original.width));
	}
});
