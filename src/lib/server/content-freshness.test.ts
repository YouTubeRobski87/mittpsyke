import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { getContentLastmod, getGitDate } from './content-freshness';

// Riktiga git-repon i tempkatalog: sitemapens lastmod ska följa faktiska
// innehållsändringar, inte deploy-datum, och saknas ett tillförlitligt datum
// ska det utelämnas (undefined) i stället för att gissas.
const roots: string[] = [];
afterAll(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

function run(cwd: string, args: string[], date?: string) {
	execFileSync('git', args, {
		cwd,
		stdio: 'ignore',
		env: {
			...process.env,
			GIT_AUTHOR_NAME: 't',
			GIT_AUTHOR_EMAIL: 't@example.com',
			GIT_COMMITTER_NAME: 't',
			GIT_COMMITTER_EMAIL: 't@example.com',
			...(date ? { GIT_AUTHOR_DATE: `${date}T12:00:00Z`, GIT_COMMITTER_DATE: `${date}T12:00:00Z` } : {})
		}
	});
}

function repo() {
	const root = mkdtempSync(join(tmpdir(), 'lastmod-'));
	roots.push(root);
	run(root, ['init', '-q', '-b', 'main']);
	run(root, ['config', 'commit.gpgsign', 'false']);
	mkdirSync(join(root, 'src'));
	return root;
}
function commit(root: string, files: Record<string, string>, date: string, message = 'c') {
	for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text);
	run(root, ['add', '-A']);
	run(root, ['commit', '-q', '-m', message, '--allow-empty'], date);
}
// Varje test använder egen katalog, så cachen i getContentLastmod blandar inte ihop dem.

describe('getContentLastmod', () => {
	it('ger datumet för den commit som senast ändrade filen', () => {
		const root = repo();
		commit(root, { 'src/a.svelte': 'A', 'src/b.svelte': 'B' }, '2026-03-01');
		commit(root, { 'src/b.svelte': 'B2' }, '2026-05-10');
		expect(getContentLastmod('src/a.svelte', root)).toBe('2026-03-01');
		expect(getContentLastmod('src/b.svelte', root)).toBe('2026-05-10');
	});

	it('ändras inte av en deploy utan innehållsändring', () => {
		const root = repo();
		commit(root, { 'src/a.svelte': 'A', 'src/other.ts': 'x' }, '2026-03-01');
		const before = getGitDate('src/a.svelte', root);
		// En ny commit som rör en annan fil, och en tom commit, motsvarar en deploy.
		commit(root, { 'src/other.ts': 'y' }, '2026-12-21');
		commit(root, {}, '2026-12-22', 'deploy');
		expect(getGitDate('src/a.svelte', root)).toBe(before);
		expect(before).toBe('2026-03-01');
	});

	it('följer en faktisk innehållsändring', () => {
		const root = repo();
		commit(root, { 'src/a.svelte': 'A' }, '2026-03-01');
		expect(getGitDate('src/a.svelte', root)).toBe('2026-03-01');
		commit(root, { 'src/a.svelte': 'A, ändrad' }, '2026-09-09');
		expect(getGitDate('src/a.svelte', root)).toBe('2026-09-09');
	});

	it('tar senaste datum bland flera filer som styr samma sida', () => {
		const root = repo();
		commit(root, { 'src/p.svelte': '1', 'src/p.server.ts': '1' }, '2026-02-02');
		commit(root, { 'src/p.server.ts': '2' }, '2026-06-06');
		expect(getContentLastmod(['src/p.svelte', 'src/p.server.ts'], root)).toBe('2026-06-06');
	});

	it('ger undefined i en grund klon i stället för deploy-datum', () => {
		const origin = repo();
		commit(origin, { 'src/a.svelte': 'A' }, '2026-03-01');
		commit(origin, { 'src/other.ts': 'x' }, '2026-12-21');
		const clone = mkdtempSync(join(tmpdir(), 'lastmod-shallow-'));
		roots.push(clone);
		execFileSync('git', ['clone', '-q', '--depth', '1', `file://${origin.replace(/\\/g, '/')}`, clone], { stdio: 'ignore' });
		expect(execFileSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: clone, encoding: 'utf-8' }).trim()).toBe('true');
		// Utan skyddet skulle git här svara 2026-12-21 för a.svelte.
		expect(getContentLastmod('src/a.svelte', clone)).toBeUndefined();
	});

	it('ger undefined utan git-historik', () => {
		const root = mkdtempSync(join(tmpdir(), 'lastmod-nogit-'));
		roots.push(root);
		mkdirSync(join(root, 'src'));
		writeFileSync(join(root, 'src/a.svelte'), 'A');
		expect(getContentLastmod('src/a.svelte', root)).toBeUndefined();
	});

	it('ger undefined för en fil som git inte känner till, och om någon av flera filer saknar datum', () => {
		const root = repo();
		commit(root, { 'src/a.svelte': 'A' }, '2026-03-01');
		writeFileSync(join(root, 'src/ny.svelte'), 'ny');
		expect(getContentLastmod('src/ny.svelte', root)).toBeUndefined();
		expect(getContentLastmod('src/finns-inte.svelte', root)).toBeUndefined();
		expect(getContentLastmod(['src/a.svelte', 'src/ny.svelte'], root)).toBeUndefined();
	});
});
