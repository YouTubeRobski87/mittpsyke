import { describe, expect, it, vi } from 'vitest';
import { load } from './+page.server';

describe('/sok', () => {
	it('visar lokala artikeladresser och ber sökmotorer att inte indexera sökresultat', () => {
		const remote = vi.fn();
		const result = load({ fetch: remote, setHeaders: vi.fn() } as unknown as Parameters<typeof load>[0]);
		expect(result).toMatchObject({
			noindex: true,
			articles: expect.arrayContaining([expect.objectContaining({ url: '/blogg/anonym-dagbok-online' })])
		});
		expect(remote).not.toHaveBeenCalled();
	});
});
