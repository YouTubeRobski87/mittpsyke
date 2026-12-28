import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';
import { dataflowCopy } from '$lib/dataflow-copy';

const source = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');
const guest = render(Page, { props: { data: { authenticatedUser: null } as never } })
	.body.replace(/\s?svelte-[a-z0-9]+/g, '');
const heroStart = guest.indexOf('<section class="home-hero home-hero--guest"');
const hero = guest.slice(heroStart, guest.indexOf('</section>', heroStart) + '</section>'.length);
const demo = guest.slice(guest.indexOf('id="upptack-mittpsyke"'), guest.indexOf('id="retro-title"'));

describe('Startsidan 2.1 för besökare utan konto', () => {
	it('har dagboken i fokus med den beslutade texten', () => {
		expect(hero).toContain('Ditt personliga utrymme för reflektion');
		expect(hero).toContain('Dina tankar. Din plats. Din takt.');
		expect(hero).toContain('Skriv av dig, reflektera över din vardag och upptäck vad som återkommer över tid. Utan krav på prestation eller att ha alla svar.');
		expect(hero).toContain('Svensk plattform');
		expect(hero).toContain('Börja utan konto');
	});

	it('gör skrivandet primärt och leder upptäcktsknappen till produktdemonstrationen', () => {
		expect(source).toContain("const ANONYMOUS_WRITE_DESTINATION = '/dagbok?action=new';");
		expect(hero).toMatch(/class="hero-button hero-button-primary" href="\/dagbok\?action=new"/);
		expect(hero).toMatch(/class="hero-button hero-button-secondary" href="#upptack-mittpsyke"/);
		expect(guest).toContain('id="upptack-mittpsyke"');
		expect(hero).not.toContain('href="/chat"');
		expect(hero).not.toContain('Chatta med AI');
	});

	it('visar de fyra produktvärdena direkt efter heron', () => {
		const valuesStart = guest.indexOf('<section class="home-values"');
		const bandStart = guest.indexOf('<div class="home-band"');
		expect(valuesStart).toBeGreaterThan(heroStart);
		expect(valuesStart).toBeLessThan(bandStart);
		const values = guest.slice(valuesStart, bandStart);
		for (const value of ['Din personliga dagbok', 'Upptäck dina teman', 'Helt kravlöst', 'Frivilligt AI-stöd']) {
			expect(values).toContain(value);
		}
		expect(values.match(/<li\b/g)).toHaveLength(4);
	});

	it('ger korrekt lagringsinformation nära skrivknappen', () => {
		expect(hero).toContain('När lokal lagring är tillgänglig sparas ditt utkast i den här webbläsaren.');
		expect(hero).not.toContain('gästchatten sparas inte');
	});

	it('har kvar chatt och full AI-information vid chattingången längre ned', () => {
		expect(demo).toContain('href="/chat"');
		expect(demo).toContain('Du chattar med en AI, inte en människa.');
		expect(demo).toContain('Svaren skapas av AI och kan bli fel.');
		expect(demo).toContain(dataflowCopy.guestChat.aiTransfer);
		expect(demo).toContain('MittPsyke sparar ingen gästchatthistorik.');
		expect(demo.indexOf(dataflowCopy.guestChat.aiTransfer)).toBeLessThan(demo.indexOf('Chatta med AI'));
		expect(demo).toContain('href="/integritet"');
	});

	it('märker dagboksexemplet som fiktivt och behåller den befintliga typografin', () => {
		expect(hero).toContain('Fiktivt exempel');
		expect(hero).toContain('Min dagbok');
		expect(source).toContain('font-family: var(--font-heading)');
		expect(source).not.toContain('CabinProof');
	});
});
