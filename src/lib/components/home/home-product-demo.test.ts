import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import HomeProductDemo from './HomeProductDemo.svelte';
import { dataflowCopy } from '$lib/dataflow-copy';
import { HOME_CHAT_DEMO } from '$lib/home-demo';

// "Så ser MittPsyke ut" på startsidan 2.0: växeln, märkningen och att exemplen
// säger samma sak som produkten (docs/planning/startsida-produktpresentation.md).
const props = { writeHref: '/dagbok?action=new', chatHref: '/chat', privacyHref: '/integritet' };
const clean = (html: string) => html.replace(/\s?svelte-[a-z0-9]+/g, '').replace(/ class=""/g, '').replace(/<!--[\s\S]*?-->/g, '');
const guest = clean(render(HomeProductDemo, { props }).body);
const signedIn = clean(render(HomeProductDemo, { props: { ...props, signedIn: true } }).body);
const source = readFileSync('src/lib/components/home/HomeProductDemo.svelte', 'utf8');

describe('växeln Dagbok | Chatt', () => {
	it('är två knappar i en grupp med synlig etikett och Dagbok förvald', () => {
		expect(guest).toMatch(/role="group" aria-labelledby="demo-toggle-label"/);
		expect(guest).toContain('<span id="demo-toggle-label" class="demo-toggle-label">Visa exempel:</span>');
		expect(guest).toMatch(/<button type="button" aria-pressed="true" aria-controls="demo-panel-diary">\s*Dagbok\s*<\/button>/);
		expect(guest).toMatch(/<button type="button" aria-pressed="false" aria-controls="demo-panel-chat">\s*Chatt\s*<\/button>/);
	});

	it('döljer chattexemplet på mobil tills det väljs, och visar båda från 900 px', () => {
		expect(guest).toMatch(/id="demo-panel-diary" class="demo-panel"/);
		expect(guest).toMatch(/id="demo-panel-chat" class="demo-panel is-inactive"/);
		expect(source).toMatch(/@media \(max-width: 899px\) \{\s*\.demo-panel\.is-inactive \{\s*display: none;/);
		expect(source).toMatch(/@media \(min-width: 900px\) \{\s*\.demo-toggle \{\s*display: none;/);
	});

	it('har synlig fokusring på knapparna och ingen animation', () => {
		expect(source).toMatch(/\.demo-toggle button:focus-visible \{\s*outline: 2px solid/);
		expect(source).not.toMatch(/animation|transition/);
	});
});

describe('exemplen', () => {
	it('märks som fiktiva och anger vem som talar i samtalet', () => {
		expect(guest).toContain('Fiktivt exempel');
		expect(guest).toContain('Fiktivt samtal');
		expect(guest.match(/Exempelperson:/g)).toHaveLength(HOME_CHAT_DEMO.filter((l) => l.speaker === 'person').length);
		expect(guest.match(/>AI:</g)).toHaveLength(1);
		expect(guest).toContain('Du chattar med en AI, inte en människa.');
	});

	it('använder gästens riktiga skrivyta och ingen funktion som gäster saknar', () => {
		expect(guest).toContain('Skriv av dig');
		expect(guest).toContain('Vill du ha hjälp att börja?');
		expect(guest).toContain(dataflowCopy.anonymousDiary.short);
		// Dagbokens fråga ("En fråga att skriva utifrån") finns bara för inloggade.
		expect(guest).not.toContain('En fråga att skriva utifrån');
		expect(guest).not.toMatch(/<button[^>]*>\s*Spara/);
	});

	it('beskriver OpenAI, fel i svar och samtycke vid chattexemplet', () => {
		expect(guest).toContain(dataflowCopy.guestChat.aiTransfer);
		expect(guest).toContain('Svaren skapas av AI och kan bli fel.');
		expect(guest).toContain('Innan du chattar ber vi om ditt samtycke.');
		expect(guest).toContain('MittPsyke sparar ingen gästchatthistorik.');
	});

	it('ger inloggade kontots lagring i stället för gästens', () => {
		expect(signedIn).not.toContain('sparar ingen gästchatthistorik');
		expect(signedIn).not.toContain(dataflowCopy.anonymousDiary.short);
		expect(signedIn).toContain(dataflowCopy.accountChat.storage);
		expect(signedIn).toContain(dataflowCopy.savedDiary.storage);
		expect(signedIn).toContain(dataflowCopy.guestChat.aiTransfer);
	});

	it('gör inga nätverksanrop och kör ingen AI eller analys', () => {
		for (const file of [source, readFileSync('src/lib/home-demo.ts', 'utf8')]) {
			expect(file).not.toMatch(/fetch\(|supabase|generateAIText|\/api\/|track[A-Z]/);
		}
	});
});
