// Isolerad SvelteKit-utvecklingsserver för webbläsartester.
//
// Webbläsartesterna körs parallellt. En server som använder repots
// vite.config.ts kör `svelte-kit sync` mot den delade mappen .svelte-kit och
// delar Vite-cachen i node_modules/.vite. När en annan testserver startar
// skrivs .svelte-kit/generated om, och en server med HMR påslaget laddar då om
// sidan mitt i ett test (se docs/audits/ci-instabila-chattester-2026-12-14.md).
//
// Varje server här får därför en egen tillfällig mapp för SvelteKits genererade
// filer (outDir) och för Vite-cachen, ingen HMR och ingen konfigurationsfil.
// Samma lösning som progress-health-withdrawal.browser.test.ts använder.
import { join } from 'node:path';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { createServer, type PluginOption, type ViteDevServer } from 'vite';
import svelteConfig from '../../../svelte.config.js';

export type IsolatedKitServer = { server: ViteDevServer; base: string };

export async function createIsolatedKitServer(options: {
	/** Testets egen tillfälliga mapp. Allt som servern skriver hamnar här. */
	tempDir: string;
	/** Testets egna fejkar (laddas före appens moduler). */
	plugins: PluginOption[];
	/** Sidor vars beroenden ska förbehandlas innan första sidladdningen. */
	optimizeEntries: string[];
}): Promise<IsolatedKitServer> {
	const server = await createServer({
		configFile: false,
		root: process.cwd(),
		cacheDir: join(options.tempDir, 'vite-cache'),
		envDir: options.tempDir,
		logLevel: 'error',
		server: {
			host: '127.0.0.1',
			port: 0,
			// Ingen HMR: en ändrad fil får aldrig ladda om en sida under ett test
			hmr: false,
			// Repots .svelte-kit används inte av den här servern. Om en annan
			// process skriver om den (till exempel .svelte-kit/tsconfig.json, som
			// tsconfig.json ärver från) ska Vite inte tömma sina cacher mitt i testet.
			watch: { ignored: ['**/.svelte-kit/**', '**/node_modules/**', '**/.git/**', '**/.claude/worktrees/**'] }
		},
		optimizeDeps: { entries: options.optimizeEntries },
		plugins: [
			tailwindcss(),
			// Samma CSP-inställning som produktionen (nonce på SvelteKits egna skript).
			await sveltekit({ outDir: join(options.tempDir, 'kit'), preprocess: vitePreprocess(), csp: svelteConfig.kit?.csp }),
			...options.plugins
		]
	});
	await server.listen();
	const address = server.httpServer?.address();
	if (!address || typeof address === 'string') {
		await server.close();
		throw new Error('Local Vite server unavailable');
	}
	return { server, base: `http://127.0.0.1:${address.port}` };
}

/**
 * Förvärmning från Node, utan webbläsare: hämtar sidorna och därefter alla
 * moduler som deras webbläsarkod importerar (statiskt och dynamiskt), tills
 * inga nya återstår. Då har Vite kompilerat sidorna och förbehandlat deras
 * beroenden innan första testet öppnar en flik. Klart när alla nåbara moduler
 * är hämtade, inte efter en fast tid.
 *
 * SvelteKits app.js importerar alla routes dynamiskt. Där följs bara noderna
 * för de förvärmda sidorna (node_ids i sidans HTML).
 */
export async function warmRoutes(base: string, paths: string[], headers: Record<string, string> = {}) {
	const seen = new Set<string>();
	const pending: string[] = [];
	const add = (url: string) => {
		if (!url.startsWith('/') || url.startsWith('//') || seen.has(url)) return;
		seen.add(url);
		pending.push(url);
	};
	const isApp = (url: string) => /\/generated\/client\/app\.js$/.test(url);
	for (const path of paths) {
		const html = await (await fetch(base + path, { headers })).text();
		const imports = [...html.matchAll(/import\("([^"]+)"\)/g)].map((match) => match[1]);
		imports.forEach(add);
		const app = imports.find(isApp);
		const ids = html.match(/node_ids:\s*\[([^\]]*)\]/)?.[1] ?? '';
		for (const id of ids.split(',').map((value) => value.trim()).filter(Boolean)) {
			if (app) add(app.replace(/app\.js$/, `nodes/${id}.js`));
		}
	}
	while (pending.length > 0) {
		const batch = pending.splice(0, 8);
		await Promise.all(batch.map(async (url) => {
			// 504 betyder att Vite har optimerat om beroendena. Webbläsaren får då nya adresser.
			const response = await fetch(base + url, { headers }).catch(() => null);
			if (!response?.ok || !(response.headers.get('content-type') ?? '').includes('javascript')) return;
			const code = await response.text();
			for (const match of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)) {
				if (isApp(url) && /\/nodes\/\d+\.js$/.test(match[1])) continue;
				add(match[1]);
			}
		}));
	}
	return seen.size;
}
