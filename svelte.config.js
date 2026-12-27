import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter(),
		// SvelteKit sätter en nonce på sina egna inbäddade skript (hydreringen).
		// Hela policyn byggs i src/hooks.server.ts, som tar nonce härifrån, så att
		// script-src klarar sig utan 'unsafe-inline'.
		csp: {
			mode: 'nonce',
			// Svelte 5 renderar onerror/onload="this.__e=event" på <img> för att
			// inte tappa händelser före hydreringen. 'unsafe-hashes' med exakt den
			// strängens hash tillåter bara den hanteraren, ingen annan inline-kod.
			directives: {
				'script-src': ['self', 'unsafe-hashes', 'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I=']
			}
		}
	}
};

export default config;
