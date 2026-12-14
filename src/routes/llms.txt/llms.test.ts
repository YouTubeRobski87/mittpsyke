import { describe, expect, it } from 'vitest';
import { GET } from './+server';
import { positioningCopy } from '$lib/positioning-copy';

describe('llms.txt', () => {
	it('beskriver MittPsyke med samma ord och avgränsning som sajten', async () => {
		const text = await GET().text();
		expect(text).toContain(positioningCopy.core);
		expect(text).toContain(positioningCopy.boundary);
		expect(text).not.toMatch(/påminn/i);
	});

	it('länkar till nyckelsidorna på apex-domänen', async () => {
		const text = await GET().text();
		for (const path of ['/om-mittpsyke', '/sa-fungerar-mittpsyke', '/integritet', '/ansvarsfull-ai']) {
			expect(text).toContain(`https://mittpsyke.se${path}`);
		}
	});

	it('använder produktnamnet Återblick och inte Framsteg', async () => {
		const text = await GET().text();
		expect(text).toContain('Återblick');
		expect(text).not.toContain('Framsteg');
	});

	it('länkar bara till publika sidor på apex-domänen', async () => {
		const text = await GET().text();
		const urls = [...text.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((m) => m[1]);
		expect(urls.length).toBeGreaterThan(0);
		for (const url of urls) {
			expect(url).toMatch(/^https:\/\/mittpsyke\.se\/[a-z0-9-]+$/);
			expect(url).not.toMatch(/dashboard|login|register|admin|api|framsteg|chat\//);
		}
	});
});
