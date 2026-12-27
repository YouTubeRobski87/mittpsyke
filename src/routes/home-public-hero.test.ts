import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const publicHome = page.slice(page.indexOf('<div class="home">'), page.lastIndexOf('</div>', page.indexOf('<style')));
const hero = publicHome.slice(0, publicHome.indexOf('<!-- 2.'));

describe('Den publika startsidans hero', () => {
	it('förklarar skrivande, kontinuitet och mönster direkt i den publika grenen', () => {
		const intro = hero.slice(0, hero.indexOf('class="hero-actions"'));
		expect(intro).toContain('Skriv av dig i din egen takt.');
		expect(intro).toContain('Skriv i dagboken eller chatta med AI utan konto.');
		expect(intro).toContain('Med konto kan du spara dagboksinlägg och se vilka teman som återkommer över tid.');
		expect(publicHome).toContain('Skriv → spara det du vill → se vad som återkommer');
	});

	// Eyebrown sa samma sak som H1 och låg raden ovanför. Hero-copy ska börja
	// direkt med nyttan, utan en extra etikett som skjuter ner huvudbudskapet.
	// Två rader, ett budskap, på den skärm där raderna är dyrast.
	it('upprepar inte H1 i en eyebrow ovanför den', () => {
		expect(hero).not.toContain('Skriv, reflektera och se mönster över tid');
		expect(hero).not.toContain('class="eyebrow"');
	});

	it('låter den första CTA:n börja skriva utan konto', () => {
		// Beslut 2026-12-27: Börja skriva och Chatta med AI har samma knappstil.
		expect(hero).toMatch(
			/class="cta-secondary hero-card-button"\s+href=\{ANONYMOUS_WRITE_DESTINATION\}\s+onclick=\{\(\) => trackHomeCta\('hero', 'skriv_utan_konto', ANONYMOUS_WRITE_DESTINATION\)\}/
		);
		expect(hero).toContain('Börja skriva');
		expect(page).toContain("const ANONYMOUS_WRITE_DESTINATION = '/dagbok?action=new';");
	});

	it('låter den andra direkta vägen öppna den riktiga chatten utan mellanvy', () => {
		expect(page).toContain("const ANONYMOUS_CHAT_DESTINATION = '/chat';");
		expect(hero).toMatch(
			/class="cta-secondary hero-card-button"\s+href=\{ANONYMOUS_CHAT_DESTINATION\}\s+aria-describedby="hero-chat-info"\s+onclick=\{\(\) => trackHomeCta\('hero', 'chatta', ANONYMOUS_CHAT_DESTINATION\)\}/
		);
		expect(hero).toContain('Chatta med AI');
		expect(hero).not.toContain('Se hur platsen lever');
		expect(hero).not.toContain('/register');
	});

	// Registreringen hör hemma i avslutande CTA, efter att sidan förklarat vad
	// kontot ger - aldrig i heron, där den konkurrerade med den primära CTA:n.
	it('erbjuder konto först efter att produktvärdet förklarats, aldrig i heron', () => {
		expect(hero).not.toContain('/register');
		expect(hero).not.toContain('REGISTER_DESTINATION');
		expect(publicHome.match(/href=\{REGISTER_DESTINATION\}/g)).toHaveLength(2);
		const accountStart = publicHome.indexOf('aria-labelledby="account-title"');
		const account = publicHome.slice(accountStart, publicHome.indexOf('</section>', accountStart));
		expect(account).toContain('href={REGISTER_DESTINATION}>Skapa konto</a>');
		const closing = publicHome.slice(publicHome.indexOf('aria-labelledby="closing-title"'));
		expect(closing).toContain('href={REGISTER_DESTINATION}');
		expect(closing).toContain('Skapa konto och följ över tid');
		expect(closing).toContain(
			'Med konto kan du samla det du väljer att spara och se vad som återkommer eller förändras.'
		);
		expect(publicHome).not.toContain('Skapa en plats för att spara det du skriver');
	});

	// Formuleringen är kontrollerad mot diary-draft.ts: anonyma utkast skrivs
	// bara till localStorage och skickas aldrig till servern.
	it('förklarar diskret skillnaden mellan dagboksutkast och gästchatt', () => {
		expect(hero).toContain('Skriv utan konto. När lokal lagring är tillgänglig sparas ditt utkast i den här webbläsaren.');
		// Gästchatten lämnar webbläsaren. Överföring och sparad historik beskrivs separat.
		expect(hero).toContain('dataflowCopy.guestChat.aiTransfer');
		expect(hero).toContain('MittPsyke sparar ingen gästchatthistorik.');
		expect(hero).toContain('href={PRIVACY_DESTINATION}>Läs mer</a>');
		expect(hero).not.toContain('gästchatten sparas inte.');
		// Markup, inte fritext: rubrikens namn nämns i kommentaren som
		// dokumenterar varför sektionen togs bort.
		expect(publicHome).not.toContain('id="anonymous-title"');
		expect(publicHome).not.toContain('Skriv utan konto <span aria-hidden="true">→</span>');
	});

	// Beslut 2026-12-26: stugbilden med Balder vid lägerelden är borttagen.
	// Heron är en lugn textkolumn utan dekorativ landskapsbild.
	it('har ingen stugbild eller annan stor dekorativ bild i heron', () => {
		expect(publicHome).not.toContain('CabinProof');
		expect(hero).not.toMatch(/<img|<picture|scene/i);
	});
});
