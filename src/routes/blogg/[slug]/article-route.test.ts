import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import manifest from '../../../../docs/audits/soro-migration-manifest-2026-12-04.json';
import { load } from './+page.server';
import { load as loadTopicArticle } from '../amne/[collection]/[slug]/+page.server';

const published = manifest.records.filter((row) => row.outcome === 'published');
const redirects = manifest.records.filter((row) => row.outcome === 'existing-redirect');
function event(slug: string, remote = vi.fn()) {
	return { params: { slug }, fetch: remote, setHeaders: vi.fn() } as unknown as Parameters<typeof load>[0];
}

describe('/blogg/[slug]', () => {
	it('redovisar alla 94 källposter utan att två publicerade poster delar URL', () => {
		expect(new Set(manifest.records.map((row) => row.record)).size).toBe(94);
		expect(published).toHaveLength(72);
		expect(new Set(published.map((row) => row.canonical)).size).toBe(72);
		expect(redirects).toHaveLength(21);
		expect(manifest.records.filter((row) => row.outcome === 'archive-only').map((row) => row.record)).toEqual([93]);
	});
	it.each(published)('visar $canonical från den lokala katalogen utan externa anrop', (row) => {
		const remote = vi.fn();
		const result = load(event(decodeURIComponent(row.canonical!.slice('/blogg/'.length)), remote));
		expect(remote).not.toHaveBeenCalled();
		expect(result.canonical).toBe('https://mittpsyke.se' + row.canonical);
		expect(Date.parse(result.article.isoDate!)).toBe(Date.parse(row.publishedAt));
		expect(result.article.date).toBe(row.publishedDateLabel);
		expect(result.article.content).toMatch(/<(p|h2)>/);
		expect(result.article.content).not.toMatch(/<script|<h1[> ]/i);
		expect(result.article.image).toMatch(/^\/uploads\//);
		const imageFile = readFileSync(join('static', result.article.image!));
		expect(createHash('sha256').update(imageFile).digest('hex')).toBe(row.archiveImageSha256);
	});
	it.each(redirects)('behåller den befintliga omdirigeringen $sourcePath', (row) => {
		const remote = vi.fn();
		expect(() => load(event(decodeURIComponent(row.sourcePath.slice('/blogg/'.length)), remote)))
			.toThrow(expect.objectContaining({ status: 301, location: row.destination }));
		expect(remote).not.toHaveBeenCalled();
	});
	it('ger 404 utan nätanrop för gamla adresser som saknar ett publicerat original', () => {
		const remote = vi.fn();
		expect(() => load(event('ta-forsta-hjalpsamma-steget-i-lugn-takt', remote)))
			.toThrow(expect.objectContaining({ status: 404 }));
		expect(remote).not.toHaveBeenCalled();
	});
	it('publicerar ingen dubblett av dagboksartikeln under ämnesadressen', () => {
		expect(() => loadTopicArticle({ params: { collection: 'dagbok-och-reflektion', slug: 'anonym-dagbok-online' } } as
			Parameters<typeof loadTopicArticle>[0])).toThrow(expect.objectContaining({ status: 404 }));
	});
});
