import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAGE_NAMES, pageHref } from '$lib/navigation/page-names';
import { resolveChatCategory, resolveChatSlug } from '$lib/data/chat-slugs';
import { getChatTopic, sanitizeChatMessages } from '$lib/state/chat-memory';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const entry = read('./+page.svelte');
const categoryRoute = read('./[category]/+page.svelte');
const chatPage = read('../../lib/components/ChatPage.svelte');
const chatWindow = read('../../lib/components/ChatWindow.svelte');
const consentGate = read('../../lib/components/ConsentGate.svelte');
const layout = read('../+layout.svelte');

describe('direkt ingång till den befintliga chatten', () => {
	it('renderar samma chattsida direkt på /chat och kategorirutterna', () => {
		for (const route of [entry, categoryRoute]) {
			expect(route).toContain("import ChatPage from '$lib/components/ChatPage.svelte'");
			expect(route).toContain('<ChatPage />');
			expect(route).not.toMatch(/goto\(|redirect\(|<form|<textarea|planChatStart/);
		}
		expect(chatPage.match(/<ChatWindow\b/g)).toHaveLength(1);
	});

	it('tar bort hela startsteget, även introduktionskortet före chatten', () => {
		for (const source of [entry, categoryRoute, chatPage, chatWindow]) {
			expect(source).not.toMatch(/Vad vill du prata om idag|Börja samtalet|Så går det till|chat-starter/);
		}
	});

	it('öppnar neutralt utan förhandsinmatning eller syntetiska meddelanden', () => {
		expect(chatPage).toContain("page.params.category ?? 'samtal'");
		expect(getChatTopic(resolveChatCategory('samtal'))).toBe('allmant');
		expect(chatPage).toContain('$state<ChatMessage[]>([])');
		expect(chatPage).not.toMatch(/planChatStart|hero_quick_start|\.send\(|\.push\(/);
		expect(sanitizeChatMessages([])).toEqual([]);
		expect(sanitizeChatMessages([{ role: 'user', content: '  ' }])).toEqual([]);
	});

	it('låter huvudnavigationen och produktlänkar öppna /chat med chattlayout', () => {
		// Gästens desktop- och mobilmeny har Chatta med AI. Inloggade når chatten
		// som Samtalsstöd med AI i menyn och på Min sida.
		expect(layout.match(/\{ href: '\/chat', label: 'Chatta med AI' \}/g)).toHaveLength(2);
		// Inloggad meny: namn och länk från den centrala route-mappningen.
		expect(layout.match(/navItem\(PAGE_NAMES\.chat\)/g)).toHaveLength(1);
		expect(pageHref(PAGE_NAMES.chat)).toBe('/chat');
		expect(PAGE_NAMES.chat).toBe('Samtalsstöd med AI');
		expect(layout).toContain("page.url.pathname === '/chat' || page.url.pathname.startsWith('/chat/')");
		expect(read('../ai-samtalsstod-online/+page.svelte')).toContain('href="/chat"');
		expect(read('../dashboard/+page.svelte')).toContain('href: pageHref(PAGE_NAMES.chat), title: PAGE_NAMES.chat');
	});

	it('bevarar historikval och kontrollerar ägare innan explicit historik läses', () => {
		expect(chatWindow).toContain('<RecentConversations />');
		expect(chatPage).toContain("page.url.searchParams.get('id')");
		expect(chatPage).toContain(".eq('user_id', session.user.id)");
		expect(chatPage.indexOf("if (!conversation) return")).toBeLessThan(chatPage.indexOf(".from('messages')"));
		expect(chatPage).toContain('initialMessages={initialMessages}');
		expect(chatPage).toContain('initialConversationId={initialConversationId}');
	});

	it('behåller samtyckesgrinden och mikrofonens autosändning', () => {
		expect(chatWindow).toContain('<ConsentGate');
		expect(chatWindow).toContain("payload.status === 'granted'");
		expect(chatWindow).toContain('<VoiceInput');
		expect(chatWindow).toContain('autoSend={autoSendVoice}');
		expect(chatWindow).toContain('if (!hasSensitiveDataConsent)');
	});

	it('ger den diskreta vägen till mänskligt stöd en fullstor tryckyta', () => {
		expect(chatWindow).toMatch(/\.human-support-button \{[\s\S]*?min-height: 2\.75rem;/);
		expect(chatWindow).toMatch(/\.human-support-button \{[\s\S]*?display: inline-flex;/);
	});

	it('har exakt ett samtyckesbeslut, och det är det serververifierade', () => {
		// Helskärmsrutan framför chatten är borta. Kvar finns ConsentGate inne i
		// ChatWindow, och den enda vägen till hasSensitiveDataConsent = true går
		// via ett OK-svar från servern.
		expect(chatPage).not.toContain('HealthConsent');
		expect(chatPage).not.toContain('hasConsent');
		expect(chatWindow.match(/<ConsentGate\b/g)).toHaveLength(1);

		for (const match of chatWindow.matchAll(/hasSensitiveDataConsent = (.+);/g)) {
			expect(['$state(false)', 'false', 'true', "payload.status === 'granted'"]).toContain(
				match[1]
			);
		}
		// Upplåsningen kräver ett serverbeviljat scope och, för konton, sparat hälsosamtycke.
		expect(chatWindow.match(/hasSensitiveDataConsent = true;/g)).toHaveLength(1);
		const grantScope = chatWindow.indexOf('await requestChatAiConsent(fetch, session?.access_token ?? null);');
		const saveHealthConsent = chatWindow.indexOf('if (session) await persistUserConsent(createHealthConsentRecord());');
		const unlock = chatWindow.indexOf('hasSensitiveDataConsent = true;');
		expect(grantScope).toBeGreaterThan(-1);
		expect(saveHealthConsent).toBeGreaterThan(grantScope);
		expect(unlock).toBeGreaterThan(saveHealthConsent);
	});

	it('kräver fortfarande en aktiv kryssruta innan samtycket kan lämnas', () => {
		expect(chatWindow).toContain('requireExplicitConfirmation');
		expect(chatWindow).toContain('Jag samtycker uttryckligen till att MittPsyke och OpenAI behandlar');
		expect(consentGate).toContain('bind:checked={confirmed}');
		expect(consentGate).toContain('disabled={submitting || !canAccept}');
		// Utan flaggan beter sig grinden som förut för de andra ytorna.
		expect(consentGate).toContain('requireExplicitConfirmation = false');
		expect(consentGate).toContain('if (submitting || !canAccept) return;');
	});

	it('ger samtyckesrutan plats på små skärmar och håller handlingen synlig', () => {
		// Kryssrutan och knappen ska vara nåbara även på 320px. Mekanismen var
		// tidigare ett eget, högre höjdtak för samtyckesläget
		// (.chat-input-area--consent). Taket räknades i dvh mot HELA skärmhöjden
		// och blev därför fel så fort tangentbordet var uppe, så det är borta.
		//
		// I stället får inmatningsytan krympa (flex: 0 1 auto) och extras-rutan
		// skrolla när innehållet omöjligt får plats. Det som håller handlingen
		// synlig är att ConsentGate klistrar fast kryssrutan och knappen längst
		// ned - de kan alltså inte hamna under vecket oavsett hur högt
		// samtyckesblocket är.
		expect(chatWindow).toMatch(/\.chat-input-area\s*\{[^}]*flex:\s*0 1 auto/);
		expect(chatWindow).toMatch(/\.chat-input-extras\s*\{[^}]*overflow-y:\s*auto/);
		expect(consentGate).toContain('.consent-actions {');
		expect(consentGate).toContain('position: sticky;');
		// Kryssruta och knapp måste ligga i samma fastklistrade block.
		const actions = consentGate.slice(
			consentGate.indexOf('<div class="consent-actions">'),
			consentGate.indexOf('<style>')
		);
		expect(actions).toContain('type="checkbox"');
		expect(actions).toContain('<button');
	});

	it('skriver den lokala samtyckesposten för både gäst och inloggad, men bara efter serverns ja', () => {
		const accept = chatWindow.slice(
			chatWindow.indexOf('async function acceptSensitiveConsent()'),
			chatWindow.indexOf('function requireConsentAgain()')
		);

		// En gemensam väg för gäst och inloggad: begäran kastar vid allt annat än
		// serverns ja (se consent-client.test.ts), så raderna efter den nås bara
		// när samtycket beviljats.
		const request = accept.indexOf('await requestChatAiConsent(fetch, session?.access_token ?? null);');
		expect(request).toBeGreaterThan(-1);
		expect(accept).not.toContain('fetch(');
		expect(accept.match(/grantSensitiveConsent\(\)/g)).toHaveLength(1);
		// Varken den lokala posten eller upplåsningen får ligga före begäran.
		expect(accept.indexOf('grantSensitiveConsent()')).toBeGreaterThan(request);
		expect(accept.indexOf('hasSensitiveDataConsent = true')).toBeGreaterThan(request);
		expect(accept).not.toMatch(/catch|hasSensitiveDataConsent = response/);
	});

	it('läser ingen hero-handoff och kan inte autoskicka något åt användaren', () => {
		// Hero-fältet på startsidan finns inte längre, så överlämningen var
		// enkelriktad: den lästes men skrevs aldrig. Med den borta försvinner
		// också pendingHeroSend, som skickade texten så snart samtycket var klart.
		expect(chatWindow).not.toMatch(/consumeHeroChatHandoff|storeHeroChatHandoff|chat-handoff/);
		expect(chatWindow).not.toContain('mittpsyke_hero_quick_start');
		expect(chatWindow).not.toContain('pendingHeroSend');

		// Enda kvarvarande send()-anropet är Enter-tangenten. Ingen effekt, ingen
		// timer och inget samtyckesflöde får skicka något åt användaren.
		const sendCalls = chatWindow.match(/(?:void|await) send\(\)/g) ?? [];
		expect(sendCalls).toHaveLength(1);
		const keydown = chatWindow.slice(
			chatWindow.indexOf('function handleKeydown('),
			chatWindow.indexOf('function useStarterSuggestion(')
		);
		expect(keydown).toContain('void send();');
	});

	it('behåller /skriv-överlämningen: fyller fältet men skickar inte', () => {
		const carry = chatWindow.slice(
			chatWindow.indexOf('const tempEntry ='),
			chatWindow.indexOf("writeStorageValue('mittpsyke:last-chat-category'")
		);

		// Texten hamnar i inmatningsfältet och nyckeln töms, så den inte dupliceras
		// vid nästa besök. Ingen send, ingen URL, ingen historikskrivning.
		expect(carry).toContain('input = tempEntry;');
		expect(carry).toContain('removeStorageValue(tempEntryStorageKey)');
		expect(carry).not.toMatch(/send\(|goto\(|searchParams|messages\.push/);
		expect(chatWindow).toContain("const tempEntryStorageKey = 'mittpsyke_temp_entry'");
	});

	it('har inga döda topic-hint-nycklar kvar i klienten', () => {
		// Servern stödjer fortfarande topicHint i /api/chat; det som togs bort är
		// den klientläsning vars nyckel ingen längre skrev.
		expect(chatWindow).not.toContain('mittpsyke_chat_topic_hint');
		expect(chatWindow).not.toContain('getTopicHint');
	});

	it('låter portalkortens CTA gå direkt till beskrivande chattrutter', () => {
		expect(read('../../lib/components/PortalCard.svelte')).toContain(
			'href="/chat/{resolveChatSlug(portal.key)}"'
		);
		expect(resolveChatSlug('a')).toBe('angest');
	});

	it('skickar gamla /portal-länkar direkt till samma spår utan genomgångssida', async () => {
		const { load } = await import('../portal/[slug]/+page.server');
		const cases: Array<[string, string, string]> = [
			['a', '', '/chat/angest'],
			['b', '', '/chat/nedstamdhet'],
			['e', '?utm_source=x', '/chat/trauma?utm_source=x'],
			['okand', '', '/chat']
		];

		for (const [slug, search, expected] of cases) {
			let thrown: unknown;
			try {
				await load({ params: { slug }, url: new URL(`https://mittpsyke.se/portal/${slug}${search}`) } as never);
			} catch (error) {
				thrown = error;
			}
			expect(thrown).toMatchObject({ status: 301, location: expected });
		}

		expect(() => read('../portal/[slug]/+page.svelte')).toThrow();
	});

	it('visar inte samtyckesrutan förrän servern svarat, men låser inte heller upp chatten', () => {
		// Den som redan samtyckt ska inte mötas av samtyckestexten under tiden
		// statusen hämtas. Grinden visas bara när statusen är känd och saknas.
		// Enda undantaget: servern vet redan att samtycke saknas (gäst utan
		// samtyckescookie, se chat-consent-hint.test.ts). Då är statusen känd
		// från start och rutan finns i serverrenderad HTML, utan layoutskifte.
		expect(chatWindow).toContain('let consentStatusKnown = $state(untrack(() => initialConsentMissing));');
		expect(chatWindow).toContain('initialConsentMissing = false');
		expect(chatPage).toContain("initialConsentMissing={page.data.chatConsentHint === 'missing'}");
		expect(chatWindow).not.toMatch(/hasSensitiveDataConsent = \$state\((?!false\))/);
		expect(chatWindow).toContain('{#if !hasSensitiveDataConsent && !consentStatusKnown}');
		expect(chatWindow).toMatch(/\{:else if !hasSensitiveDataConsent\}\s*<div class="mb-3">\s*<ConsentGate/);

		// Statusen blir känd först efter serverns svar (eller reservtiden), och
		// skrivfältet kräver fortfarande det serververifierade samtycket.
		const sync = chatWindow.slice(
			chatWindow.indexOf('async function syncSensitiveConsent('),
			chatWindow.indexOf('async function acceptSensitiveConsent()')
		);
		expect(sync.indexOf('consentStatusKnown = true')).toBeGreaterThan(sync.indexOf('await fetch('));
		expect(chatWindow).toMatch(/window\.setTimeout\(\(\) => \{\s*consentStatusKnown = true;/);
		expect(chatWindow).toMatch(/\{#if hasSensitiveDataConsent\}\s*<div class="composer-row/);
		expect(chatWindow).not.toMatch(/hasSensitiveDataConsent = consentStatusKnown/);
	});

	it('behåller chatten i menyn för både gäst och inloggad, men inte som snabblänk', () => {
		// Mobilens direktingång är Skriv (se mobile-navigation.test.ts). Chatten
		// ska fortfarande gå att nå med två tryck: meny, sedan Chatta.
		const quickNav = layout.slice(
			layout.indexOf('<nav class="mobile-quick-nav"'),
			layout.indexOf('</nav>', layout.indexOf('<nav class="mobile-quick-nav"'))
		);
		expect(quickNav).not.toContain('/chat');

		const guestStart = layout.indexOf('const mobileGuestPrimaryNavItems: NavItem[] = [');
		expect(layout.slice(guestStart, layout.indexOf('];', guestStart))).toContain("{ href: '/chat', label: 'Chatta med AI' }");
		const signedInStart = layout.indexOf('const signedInMenuItems: NavItem[] = [');
		expect(layout.slice(signedInStart, layout.indexOf('];', signedInStart))).toContain('navItem(PAGE_NAMES.chat)');
	});

	it('låter ämnessidornas chatt-CTA öppna ämnets eget spår', () => {
		expect(read('../trauma/+page.svelte')).toContain('href="/chat/trauma"');
		expect(read('../nedstamdhet/+page.svelte')).toContain('href="/chat/nedstamdhet"');
		const traumaSupport = read('../samtalsstod-utan-vantetid/samtalsstod-vid-trauma/+page.svelte');
		expect(traumaSupport).toContain('href="/chat/trauma"');
		expect(traumaSupport).not.toContain('href="/chat/angest"');
	});
});
