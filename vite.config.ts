import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	// SvelteKit 3: konfigurationen ligger i pluginet i stället för svelte.config.js.
	plugins: [tailwindcss(), sveltekit({ adapter: adapter(), preprocess: vitePreprocess(), alias: { '$lib': 'src/lib' } })],
	server: {
		watch: {
			// Arbetskopior får inte trigga HMR eller asset-requests i MittPsykes preview.
			ignored: ['**/.claude/worktrees/**', '**/node_modules/**', '**/.git/**']
		}
	},
	test: {
		// Bara det här projektets egna tester, inte de i .claude/worktrees
		// (fristående kopior med sin egen, obundna tsconfig).
		include: ['src/**/*.test.ts', 'tests/**/*.test.ts']
	}
});
