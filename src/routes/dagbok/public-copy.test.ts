import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { writable } from 'svelte/store';
import Page from './+page.svelte';
import { dataflowCopy } from '$lib/dataflow-copy';

vi.mock('$app/stores', () => ({
	page: writable({ url: new URL('https://mittpsyke.se/dagbok?action=new') })
}));

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const plainText = (html: string) =>
	html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replace(/\s+([.,])/g, '$1');

describe('publik dagbok: utkast, kontosparande och integritet', () => {
	it('beskriver datumlistan utan att lova den borttagna kalendern', () => {
		const body = plainText(render(Page).body);
		expect(body).toContain('Se när du skrev');
		expect(body).toContain('Sparade inlägg visas med datum, från nyaste till äldre.');
		expect(body).not.toContain('Hitta med kalendern');
		expect(body).not.toContain('Använd kalendern');
		const diary = source('checkin/+page.svelte');
		expect(diary).toContain('Senaste och äldre inlägg');
		expect(diary).toContain('formatDate(entry.created_at)');
	});

	it('visar skrivytan utan konto och förklarar lokal lagring och dess begränsningar', () => {
		const { body } = render(Page);
		expect(body).toContain('<textarea');
		expect(body).toContain(dataflowCopy.anonymousDiary.transfer);
		expect(plainText(body)).toMatch(/lokalt utkast/);
		expect(plainText(body)).toMatch(/laddar om sidan.*stänger webbläsaren/);
		expect(plainText(body)).toContain('privat läge');
	});

	it('skiljer registrering från att aktivt spara ett kontoinlägg', () => {
		const text = plainText(render(Page).body);
		expect(text).toContain('Spara det du skrivit och se vad som återkommer.');
		expect(text).toContain('Skapa konto och fortsätt');
		expect(text).toMatch(/Utkastet stannar lokalt tills du själv sparar det i dagboken/);
		expect(text).not.toContain('Med ett konto sparas det du skriver');
		const guest = source('../../lib/components/GuestQuickEntry.svelte');
		expect(guest).toMatch(/aria-live="polite">Lokalt utkast<\/span>/);
		expect(guest).not.toMatch(/aria-live="polite">(?:Sparat|Utkast sparat lokalt)<\/span>/);
		const register = source('../register/+page.svelte');
		expect(register).toContain('Utkastet stannar i den här webbläsaren');
		expect(register).toContain('väljer att spara i dagboken');
		expect(register).toContain('Skapa konto och se ditt mående över tid');
		expect(register).toContain('Kontot är frivilligt.');
	});

	it('ger samma korrekta FAQ-svar i sidan och dess strukturerade data', () => {
		const { body, head } = render(Page);
		const json = head.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
		expect(json).toBeDefined();
		const schema = JSON.parse(json!) as {
			mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
		};
		const account = schema.mainEntity.find((item) => item.name === 'Behöver jag skapa ett konto?');
		expect(account?.acceptedAnswer.text).toMatch(/skriva ett lokalt utkast utan konto/);
		expect(account?.acceptedAnswer.text).toMatch(/spara dagboksinlägg.*konto/);
		for (const item of schema.mainEntity) {
			expect(plainText(body)).toContain(item.acceptedAnswer.text);
		}
		expect(body).not.toContain('Du kan läsa om funktionen utan att logga in');
	});

	it('beskriver dagboksinlägg utan absoluta åtkomstlöften och länkar till policyn', () => {
		const body = render(Page).body;
		expect(plainText(body)).toContain(
			'Dina dagboksinlägg är inte offentliga. Hur uppgifterna lagras och behandlas beskriver vi i integritetspolicyn.'
		);
		expect(body).toContain('href="/integritet"');
		expect(body).not.toContain('MittPsykes system och Supabase');
		// Kontrollerade tidigare även /blogg/kvallasangest. Den sidan är borttagen
		// och redirectar till kvällsguiden, så bara dagbokssidan är kvar att vakta.
		expect(body).not.toMatch(/ingen annan kan läsa|ingen kan se|endast du|ingen tredje part|skickas aldrig|helt anonym|Nej\. Dina dagboksinlägg är privata för dig/i);
	});

	it('för skrivfältet i bild och behåller minst 44 px på skrivkontrollerna', () => {
		const guest = source('../../lib/components/GuestQuickEntry.svelte');
		expect(guest).toContain('textareaEl?.focus({ preventScroll: true });');
		expect(guest).toContain("textareaEl?.scrollIntoView({ block: 'center', behavior: 'instant' });");
		expect(guest).toMatch(/\.starter-chip \{[\s\S]*?min-height: 2\.75rem;/);
		expect(guest).toMatch(/\.prompt-primary-action,[\s\S]*?min-height: 2\.75rem;/);
		expect(guest).toMatch(/\.clear-entry-link \{[\s\S]*?min-height: 2\.75rem;/);
	});
});
