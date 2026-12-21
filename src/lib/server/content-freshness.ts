import { execFileSync } from 'node:child_process';

const lastmodCache = new Map<string, string | null>();

function git(args: string[], cwd: string): string | null {
	try {
		return execFileSync('git', args, {
			cwd,
			encoding: 'utf-8',
			timeout: 2000,
			stdio: ['ignore', 'pipe', 'ignore']
		}).trim();
	} catch {
		return null;
	}
}

/**
 * Datum då filen senast ändrades i git, eller null om det inte går att veta.
 *
 * I en grund klon (shallow, t.ex. `--depth 1`) ser git alla filer som
 * införda av den enda commit som finns, så `git log -- fil` ger då dagens
 * deploy-datum för varje fil. Det är fel, så en grund klon, saknad
 * git-historik eller en fil som git inte känner till ger null i stället för
 * ett gissat datum.
 */
export function getGitDate(relativePath: string, cwd: string = process.cwd()): string | null {
	if (git(['rev-parse', '--is-shallow-repository'], cwd) !== 'false') return null;
	// Okänd (ospårad) fil har ingen historik.
	if (git(['ls-files', '--error-unmatch', '--', relativePath], cwd) === null) return null;
	const output = git(['log', '-1', '--format=%cs', '--', relativePath], cwd);
	return output && /^\d{4}-\d{2}-\d{2}$/.test(output) ? output : null;
}

// Ger senaste faktiska ändringsdatum (från git-historiken) för filerna som
// styr en sidas innehåll. Saknas ett tillförlitligt datum returneras
// undefined och sitemapen utelämnar <lastmod> för sidan: det är bättre än ett
// felaktigt datum, eftersom sökmotorer slutar lita på lastmod om det inte
// speglar verkliga ändringar.
export function getContentLastmod(paths: string | string[], cwd: string = process.cwd()): string | undefined {
	const pathList = Array.isArray(paths) ? paths : [paths];
	const cacheKey = `${cwd}\0${pathList.join('|')}`;
	if (lastmodCache.has(cacheKey)) return lastmodCache.get(cacheKey) ?? undefined;

	const dates = pathList.map((path) => getGitDate(path, cwd));
	// Om någon av filerna saknar tillförlitligt datum vet vi inte vilken som
	// ändrades senast, så hela sidan får ingen lastmod.
	const result = dates.every((date): date is string => date !== null) ? dates.sort().at(-1)! : null;
	lastmodCache.set(cacheKey, result);
	return result ?? undefined;
}
