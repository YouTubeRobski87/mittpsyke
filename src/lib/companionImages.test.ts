import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { companionPortraitSizes, companionSrcset } from './companionImages';
import { COMPANION_PORTRAIT_IMAGE } from './progressCompanion';

describe('Balders porträtt i flera storlekar', () => {
	it('behåller format, proportioner och transparens i varje variant', async () => {
		const list = companionSrcset(COMPANION_PORTRAIT_IMAGE);
		expect(list).toBeDefined();
		const original = await sharp('static' + COMPANION_PORTRAIT_IMAGE).metadata();
		const entries = list!.split(', ');
		expect(entries).toHaveLength(4);
		expect(entries.at(-1)).toBe(`${COMPANION_PORTRAIT_IMAGE} ${original.width}w`);
		for (const entry of entries.slice(0, -1)) {
			const [path, descriptor] = entry.split(' ');
			const meta = await sharp('static' + path).metadata();
			expect(meta.format).toBe('png');
			expect(descriptor).toBe(`${meta.width}w`);
			expect(meta.hasAlpha).toBe(true);
			expect(meta.height).toBe(Math.round((original.height! * meta.width!) / original.width!));
		}
	});

	it('ger ingen srcset för andra bilder', () => {
		expect(companionSrcset('/images/avatars/presets/bear-sitting.png')).toBeUndefined();
		expect(companionSrcset('/images/avatars/presets/fox.png')).toBeUndefined();
	});

	it('räcker för största visade bredd även på skärmar med hög pixeltäthet', () => {
		// xl visas som störst i 6.35rem (≈ 102 px); DPR 3 behöver ≈ 305 px, 576 räcker.
		expect(companionPortraitSizes('xl')).toBe('6.5rem');
		expect(companionPortraitSizes('lg')).toBe('3.5rem');
	});

	it('används av CompanionAvatar med tom alt-text bakom wrapperns etikett', () => {
		const avatar = readFileSync(join(process.cwd(), 'src/lib/components/CompanionAvatar.svelte'), 'utf8');
		expect(avatar).toContain('srcset={companionSrcset(COMPANION_PORTRAIT_IMAGE)}');
		expect(avatar).toContain('sizes={companionPortraitSizes(size)}');
		expect(avatar).toMatch(/<img[\s\S]*?alt=""/);
	});
});
