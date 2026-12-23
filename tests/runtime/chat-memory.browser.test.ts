import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build } from 'vite';
import { expect, it } from 'vitest';

it('requires confirmation, handles lost responses and supports keyboard navigation on narrow and wide screens', async () => {
	const bundle = await build({
		configFile: false, logLevel: 'error',
		plugins: [svelte(), {
			name: 'synthetic-memory',
			enforce: 'pre',
			resolveId(id) {
				if (id === 'memory-entry' || id === '$lib/supabase') return id;
				if (id === 'memory-control') return resolve('src/lib/components/ChatMemoryControl.svelte');
			},
			load(id) {
				if (id === 'memory-entry') return `
					import { mount } from 'svelte';
					import Control from 'memory-control';
					mount(Control, { target: document.body, props: { ownerId: 'owner' } });
				`;
				if (id === '$lib/supabase') return `
					window.calls = [];
					export const supabase = {
						auth: {getSession: async () => ({data:{session:{user:{id:'owner'}}}})},
						async rpc(name, args) {
							if (name === 'chat_memory_stopped') return {data: false};
							window.calls.push([name, args]);
							if (window.calls.length === 1) throw Error('synthetic');
							return {data: true};
						}
					};
				`;
			}
		}],
		build: { write: false, rollupOptions: { input: 'memory-entry', output: { format: 'iife' } } }
	});
	if (!('output' in bundle)) throw Error('Missing build output');
	const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN ?? (process.platform === 'win32'
		? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome') });
	try {
		for (const width of [320, 390, 1280]) {
			const page = await browser.newPage({ viewport: { width, height: 720 } });
			await page.setContent('<html lang="sv"><body></body></html>');
			for (const item of bundle.output) {
				if (item.type === 'asset' && item.fileName.endsWith('.css')) await page.addStyleTag({ content: String(item.source) });
				if (item.type === 'chunk') await page.addScriptTag({ content: item.code });
			}
			const calls = () => page.evaluate('window.calls');
			await page.getByRole('button', { name: 'Radera AI-minnet' }).waitFor();
			expect(await page.getByText('Ett AI-anrop som redan skickats kan fortfarande slutföras.', { exact: false }).isVisible()).toBe(true);
			expect(await page.getByText('Din chatthistorik, dagbok, dina reflektioner och övriga uppgifter finns kvar', { exact: false }).isVisible()).toBe(true);
			await page.keyboard.press('Tab');
			expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).toBe('solid');
			await page.keyboard.press('Enter');
			expect(await page.locator(':focus').innerText()).toBe('Avbryt');
			expect(await page.getByRole('group').ariaSnapshot()).toContain('Det går inte att ångra');
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
			await page.keyboard.press('Escape');
			expect(await page.locator(':focus').innerText()).toBe('Radera AI-minnet');
			expect(await calls()).toEqual([]);
			await page.keyboard.press('Enter');
			await page.keyboard.press('Tab');
			await page.keyboard.press('Enter');
			await page.getByRole('alert').waitFor();
			expect(await page.locator(':focus').innerText()).toBe('Avbryt');
			await page.getByRole('button', { name: 'Ja, radera och stäng av' }).click();
			expect(await page.getByRole('status').innerText()).toContain('tomt');
			expect(await page.getByRole('button').count()).toBe(0);
			expect(await calls()).toEqual(Array(2).fill(['forget_chat_memory', { expected_owner: 'owner' }]));
			await page.close();
		}
	} finally { await browser.close(); }
}, 60000);
