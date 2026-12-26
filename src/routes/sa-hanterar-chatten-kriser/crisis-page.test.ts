import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CRISIS_RESPONSE, THIRD_PARTY_RISK_RESPONSE } from '$lib/ai/crisis-responses';
import { CHAT_CONTEXT_LIMIT, getReusableChatMessages, sanitizeChatMessages } from '$lib/state/chat-memory';

// Sidan beskriver hur krisspärren fungerar i dag. Testerna binder de
// påståenden som lättast blir fel när koden ändras.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const page = read('./+page.svelte');
const chatServer = read('../api/chat/+server.ts');
const guard = read('../../lib/ai/crisis-guard.ts');
const chatWindow = read('../../lib/components/ChatWindow.svelte');

describe('/sa-hanterar-chatten-kriser', () => {
	it('visar akutnumren först', () => {
		const firstH2 = page.indexOf('<h2');
		expect(page.slice(firstH2, firstH2 + 200)).toContain('Om du är i fara just nu');
		for (const value of ['tel:112', 'tel:90101', 'tel:116111', 'tel:1177', 'https://stodlinjer.se']) {
			expect(page).toContain(value);
		}
	});

	it('hänvisar till samma nummer som säkerhetssvaren', () => {
		for (const value of ['112', '90101', '1177', 'Stödlinjer.se']) {
			expect(CRISIS_RESPONSE).toContain(value);
		}
		for (const value of ['112', '1177', 'Stödlinjer.se']) {
			expect(THIRD_PARTY_RISK_RESPONSE).toContain(value);
		}
	});

	it('förklarar att tidigare meddelanden kontrolleras var för sig', () => {
		expect(guard).toMatch(/resolveDeterministicRiskGuard\(message: string\)/);
		expect(page).toContain('även när tidigare meddelanden kontrolleras inför ett AI-svar');
	});

	it('stämmer med ordningen i chatten: spärren före lagring, rate limit och AI', () => {
		const guardAt = chatServer.indexOf('_resolveDeterministicChatGuard(message)');
		const rateLimitAt = chatServer.indexOf('// Rate limit');
		const insertAt = chatServer.indexOf(".from('messages').insert");
		expect(guardAt).toBeGreaterThan(0);
		expect(rateLimitAt).toBeGreaterThan(guardAt);
		expect(insertAt).toBeGreaterThan(guardAt);
	});

	it('skiljer synlig säkerhetsdialog från återupptagningshistorik', () => {
		const messages = [
			{ role: 'user', content: 'Syntetisk tillåten tur' },
			{ role: 'user', content: 'Syntetisk blockerad tur' },
			{ role: 'assistant', content: CRISIS_RESPONSE, crisis: true }
		];
		expect(sanitizeChatMessages(messages)).toHaveLength(3);
		expect(getReusableChatMessages(messages)).toEqual([messages[0]]);
		expect(chatWindow).toContain("messages.push({ role: 'user', content: text });");
		expect(chatWindow).toContain("messages[messages.length - 1].crisis = true;");
		expect(chatWindow).toMatch(/if \(!data\?\.crisis[^\n]+session\.access_token\)/);
		expect(chatWindow).toContain("const cleared = await historyRequest('DELETE', userId);");
		expect(page).toContain('Båda visas i den öppna chatten.');
		expect(page).toContain('Rensa historik tar bort den lokala kopian');
		expect(page).toContain('Om synken misslyckas kan den lokala kopian finnas kvar');
		expect(page).toContain('Som gäst sparas chatten inte i någon beständig historik');
	});

	it('beskriver att servern utesluter den blockerade turen från senare AI-underlag', () => {
		expect(CHAT_CONTEXT_LIMIT).toBe(10);
		expect(chatWindow).toContain('getChatContextMessages(messages, CHAT_CONTEXT_LIMIT)');
		expect(chatServer).toContain('getChatContextMessages(body.contextMessages, CHAT_CONTEXT_LIMIT)');
		expect(page).toContain('Det blockerade meddelandet och säkerhetssvaret utesluts även från senare AI-underlag');
		expect(page).not.toContain('krismeddelandet och säkerhetssvaret följa med till AI-modellen');
	});

	it('loggar inte meddelandets text när spärren slår till', () => {
		const logBlock = chatServer.slice(
			chatServer.indexOf("'[chat] deterministic risk guard matched'"),
			chatServer.indexOf('return json({', chatServer.indexOf("'[chat] deterministic risk guard matched'"))
		);
		expect(logBlock).toContain('messageLength: message.length');
		expect(logBlock).not.toMatch(/message[,\s}]|content/);
		expect(page).toContain('Texten i meddelandet loggas inte.');
	});

	it('länkas från Ansvarsfull AI och finns i sitemapen', () => {
		expect(read('../ansvarsfull-ai/+page.svelte')).toContain('href="/sa-hanterar-chatten-kriser"');
		expect(read('../sitemap.xml/+server.ts')).toContain("path: '/sa-hanterar-chatten-kriser'");
	});
});
