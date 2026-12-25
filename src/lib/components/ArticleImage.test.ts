import { statSync } from 'node:fs';
import sharp from 'sharp';
import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import ArticleImage from './ArticleImage.svelte';

const original = '/uploads/ADHD-lakemedel-och-minskad-dodlighet.png';

it('publishes valid same-origin WebP candidates and preserves the original and alt text', async () => {
	const { body } = render(ArticleImage, {
		props: { src: original, alt: 'Illustration', class: 'article-img', sizes: '350px', loading: 'lazy' }
	});
	expect(body).toContain('type="image/webp"');
	expect(body).toContain('sizes="auto, 350px"');
	expect(body).toContain(`src="${original}"`);
	expect(body).toContain('alt="Illustration"');
	expect(body).toContain('loading="lazy" decoding="async" width="1672" height="941"');

	const originalFile = 'static' + original;
	const originalBytes = statSync(originalFile).size;
	const originalMetadata = await sharp(originalFile).metadata();
	const candidates = body.match(/srcset="([^"]+)"/)?.[1].split(', ') ?? [];
	expect(candidates).toHaveLength(7);
	for (const candidate of candidates) {
		const [url, width] = candidate.split(' ');
		expect(url).toMatch(/^\/uploads\/article-variants\/[^/]+\.webp$/);
		const path = 'static' + url;
		const size = Number.parseInt(width, 10);
		const metadata = await sharp(path).metadata();
		expect(metadata).toMatchObject({
			format: 'webp',
			width: size,
			height: Math.round(size * originalMetadata.height / originalMetadata.width),
			hasAlpha: originalMetadata.hasAlpha
		});
		expect(statSync(path).size).toBeLessThan(originalBytes * 0.3);
	}
});

it.each([
	'/uploads/soro-import/30-och-40-arsaldern.webp',
	'/uploads/ny-cms-artikel.jpg'
])('preserves the original and eager default without variants for %s', (src) => {
	const { body } = render(ArticleImage, {
		props: { src, alt: '', class: 'featured-image', sizes: '775px' }
	});
	expect(body).toContain(`src="${src}"`);
	expect(body).toContain('alt=""');
	expect(body).toContain('loading="eager"');
	expect(body).not.toContain('srcset=');
});
