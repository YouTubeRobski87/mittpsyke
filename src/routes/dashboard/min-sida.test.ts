import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { PAGE_NAMES, pageHref } from '$lib/navigation/page-names';
import MinSida from './+page.svelte';
import AkutHjalpPanel from '$lib/components/AkutHjalpPanel.svelte';
import { CRISIS_CONTACTS } from '$lib/crisis-contacts';

// Min sida och Akut hjälp enligt produktspecifikation 2027, avsnitt 4–6 och 9.

const rendered = render(MinSida);
// Svelte lägger till en scopad klass (svelte-xxxx); den tas bort före jämförelsen.
const strip = (html: string) => html.replace(/ class="svelte-[a-z0-9]+"/g, '').replace(/ svelte-[a-z0-9]+"/g, '"');
const body = strip(rendered.body);
const head = rendered.head;
const source = readFileSync(join(process.cwd(), 'src/routes/dashboard/+page.svelte'), 'utf8');

describe('Min sida', () => {
	it('har den beslutade rubriken och underrubriken', () => {
		expect(body).toContain('<h1 id="min-sida-title">En plats för dina tankar.</h1>');
		expect(body).toContain('Skriv, reflektera och hitta stöd i din egen takt.');
		expect(head).toContain('<title>Min sida | MittPsyke</title>');
	});

	it('har exakt fem kort till befintliga funktioner, i beslutad ordning', () => {
		const cards = [...body.matchAll(/<a class="min-sida__card" href="([^"]+)">[\s\S]*?<span class="min-sida__card-title">([^<]+)<\/span>\s*<span class="min-sida__card-text">([^<]+)<\/span>/g)].map(
			([, href, title, text]) => ({ href, title, text })
		);
		expect(cards).toEqual([
			{ href: '/dagbok/checkin', title: 'Min dagbok', text: 'Sätt ord på dina tankar.' },
			{ href: '/chat', title: 'Samtalsstöd med AI', text: 'Samtala med AI.' },
			{ href: '/framsteg', title: 'Återblick', text: 'Reflektion och insikter.' },
			{ href: '/guider', title: 'Hitta stöd', text: 'Guider och mänskligt stöd.' }
		]);
		// Artiklar (beslut 2026-12-26): femte kortet, radbrett, till artikelöversikten.
		expect(body).toMatch(/<a class="min-sida__card min-sida__card--wide" href="\/blogg">[\s\S]*?<span class="min-sida__card-title">Artiklar<\/span>\s*<span class="min-sida__card-text">Läs och lär dig mer om psykisk hälsa\.<\/span>/);
		expect(source).toMatch(/\.min-sida__wide \{\s*grid-column: 1 \/ -1;/);
		expect(source).toContain('Newspaper');
	});

	it('använder bok med bokmärke för Återblick, inte ett stapeldiagram', () => {
		expect(source).toContain("title: PAGE_NAMES.aterblick, text: 'Reflektion och insikter.', icon: BookMarked");
		expect(source).not.toMatch(/BarChart|ChartColumn|TrendingUp/);
	});

	it('lägger Integritet och trygghet längst ner och har inget kugghjul', () => {
		expect(body.lastIndexOf('href="/integritet"')).toBeGreaterThan(body.lastIndexOf('min-sida__card'));
		expect(body).toContain('Integritet och trygghet');
		expect(source).not.toMatch(/Settings|Cog|installningar/);
	});

	it('har ingen Balder, inga landskapsbilder och inga dubblerade val', () => {
		expect(source).not.toMatch(/CompanionAvatar|<img/);
		expect(body).not.toContain('Balder');
		for (const removed of ['Mina reflektioner', 'Inställningar', 'Framsteg', 'Översikt', 'Mitt MittPsyke']) {
			expect(body).not.toContain(removed);
		}
	});

	it('behåller utkastkontinuiteten efter inloggning', () => {
		expect(source).toContain('<DraftContinuityCard />');
	});

	it('lägger korten i två kolumner från 640 px och en kolumn under', () => {
		expect(source).toMatch(/\.min-sida__entries ul \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\);/);
		expect(source).toMatch(/@media \(min-width: 640px\) \{\s*\.min-sida__entries ul \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
	});

	it('är fortsatt skyddad och inte indexerbar', () => {
		const server = readFileSync(join(process.cwd(), 'src/routes/dashboard/+page.server.ts'), 'utf8');
		expect(server).toContain("redirect(303, '/login?redirect=/dashboard')");
		expect(head).toContain('<meta name="robots" content="noindex, nofollow"/>');
	});
});

describe('Akut hjälp', () => {
	const panel = strip(render(AkutHjalpPanel).body);

	// Utan JavaScript leder länken till den statiska reservsidan /akut.
	it('visar en länk med synlig text som öppnar en dialog och fungerar utan JavaScript', () => {
		expect(panel).toMatch(/<a[^>]*href="\/akut"[^>]*class="akut-button"[^>]*aria-haspopup="dialog"[^>]*>[\s\S]*?<span>Akut hjälp<\/span>/);
		expect(panel).toMatch(/<dialog[^>]*id="akut-hjalp-panel"[^>]*aria-labelledby="akut-hjalp-title"/);
		expect(panel).toContain('<h2 id="akut-hjalp-title">Akut hjälp</h2>');
	});

	it('innehåller 112, Mind Självmordslinjen, Bris, 1177 och Stödlinjer.se som statiska länkar', () => {
		expect(CRISIS_CONTACTS.map((contact) => contact.href)).toEqual([
			'tel:112',
			'tel:90101',
			'tel:116111',
			'tel:1177',
			'https://stodlinjer.se'
		]);
		for (const contact of CRISIS_CONTACTS) {
			expect(panel).toContain(`href="${contact.href}"`);
		}
		expect(panel).toContain('Mind Självmordslinjen 90101');
	});

	it('kan stängas med en synlig knapp och använder den inbyggda dialogen för Escape och fokus', () => {
		const component = readFileSync(join(process.cwd(), 'src/lib/components/AkutHjalpPanel.svelte'), 'utf8');
		expect(panel).toContain('aria-label="Stäng akut hjälp"');
		expect(component).toContain('dialogRef.showModal()');
		expect(component).toContain('event.preventDefault()');
	});

	it('hämtar inget, kräver ingen inloggning och spårar inga öppningar', () => {
		const component = readFileSync(join(process.cwd(), 'src/lib/components/AkutHjalpPanel.svelte'), 'utf8');
		const contacts = readFileSync(join(process.cwd(), 'src/lib/crisis-contacts.ts'), 'utf8');
		for (const text of [component, contacts]) {
			expect(text).not.toMatch(/fetch\(|supabase|analytics|track|gtag|session/i);
		}
	});

	it('har tryckytor på minst 44 px', () => {
		const component = readFileSync(join(process.cwd(), 'src/lib/components/AkutHjalpPanel.svelte'), 'utf8');
		expect(component).toMatch(/\.akut-button \{[\s\S]*?min-height: 44px;/);
		expect(component).toMatch(/\.akut-panel__close \{[\s\S]*?width: 44px;\s*height: 44px;/);
	});
});

describe('Hitta stöd', () => {
	const guides = readFileSync(join(process.cwd(), 'src/routes/guider/+page.svelte'), 'utf8');

	it('leder till /guider, som har en tydlig sektion för mänskligt stöd', () => {
		expect(source).toContain('href: pageHref(PAGE_NAMES.hittaStod), title: PAGE_NAMES.hittaStod');
		expect(pageHref(PAGE_NAMES.hittaStod)).toBe('/guider');
		expect(PAGE_NAMES.hittaStod).toBe('Hitta stöd');
		expect(guides).toMatch(/<section id="manskligt-stod"[^>]*aria-labelledby="manskligt-stod-title">/);
		expect(guides).toContain('<h2 id="manskligt-stod-title">Prata med en människa</h2>');
	});

	it('återanvänder de verifierade kontaktvägarna och skapar ingen ny tjänst', () => {
		const section = guides.slice(guides.indexOf('id="manskligt-stod"'), guides.indexOf('</section>', guides.indexOf('id="manskligt-stod"')));
		expect(section).toContain('href="https://stodlinjer.se"');
		expect(section).toContain('href="https://www.1177.se"');
		expect(section).toContain('ring 112');
		expect(section).toContain('90101');
		expect(section).not.toMatch(/fetch\(|href="\/chat|\bAI\b/);
	});
});

describe('Humörspårning (publik sida)', () => {
	const mood = readFileSync(join(process.cwd(), 'src/routes/humorsparning/+page.svelte'), 'utf8');

	it('har ingen streak, räknare eller avtrycksmärke', () => {
		expect(mood).not.toMatch(/dagar med avtryck|streak-badge|streak-number/);
		expect(mood).not.toContain('heatmap');
	});

	it('visar ett påhittat exempel som motsvarar Återblicks diagram, med textalternativ', () => {
		expect(mood).toContain('role="img"');
		expect(mood).toMatch(/aria-label="Påhittat exempel: humörvärden/);
		expect(mood.replace(/\r\n/g, '\n')).toContain('30 dagar,\n\t\t\t\t3 månader eller 6 månader');
		expect(mood).not.toMatch(/>Se (mitt )?framsteg</);
	});
});
