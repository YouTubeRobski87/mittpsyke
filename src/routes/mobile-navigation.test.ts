import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAGE_NAMES, pageHref } from '$lib/navigation/page-names';

// Navigationen ska spegla kärnprodukten: Skriv/Dagbok och Återblick kommer
// först, chatten finns kvar men dominerar inte. Testerna läser layoutens
// källkod, som övriga layouttester.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const layout = read('./+layout.svelte');
const authPageHeader = read('../lib/components/AuthPageHeader.svelte');

type NavEntry = { href: string; label: string };

const constants = new Map<string, NavEntry>();
for (const match of layout.matchAll(/const (\w+): NavItem = \{ href: '([^']+)', label: '([^']+)' \};/g)) {
	constants.set(match[1], { href: match[2], label: match[3] });
}

function navList(name: string): NavEntry[] {
	const header = `const ${name}: NavItem[] = [`;
	const start = layout.indexOf(header);
	expect(start, name).toBeGreaterThan(-1);
	const body = layout.slice(start + header.length, layout.indexOf('];', start));
	return [...body.matchAll(/\{ href: '([^']+)', label: '([^']+)' \}|\b([A-Z_]+_NAV_ITEM)\b|navItem\(PAGE_NAMES\.(\w+)\)/g)].map((match) => {
		if (match[4]) {
			// Menyposter från den centrala route-mappningen.
			const label = PAGE_NAMES[match[4] as keyof typeof PAGE_NAMES];
			expect(label, match[4]).toBeDefined();
			return { href: pageHref(label), label };
		}
		if (!match[3]) return { href: match[1], label: match[2] };
		const constant = constants.get(match[3]);
		expect(constant, match[3]).toBeDefined();
		return constant as NavEntry;
	});
}

const labels = (items: NavEntry[]) => items.map((item) => item.label);
const quickNav = layout.slice(
	layout.indexOf('<nav class="mobile-quick-nav"'),
	layout.indexOf('</nav>', layout.indexOf('<nav class="mobile-quick-nav"'))
);
// aria-controls får bara peka på en panel som faktiskt finns i DOM:en. Mobilmenyn
// och profilpanelen renderas bara när de är öppna.
describe('ARIA-referenser och knappar i layouten', () => {
	// Booleska påståenden: ett fel ska inte skriva ut hela layoutkällan i loggen.
	const has = (text: string) => layout.includes(text);

	it('sätter aria-controls för mobilmeny och profilpanel endast när panelen är öppen', () => {
		expect(has("aria-controls={mobileMenuOpen ? 'mobile-menu' : undefined}"), 'villkorad aria-controls för mobilmenyn').toBe(true);
		expect(has("aria-controls={profilePanelOpen ? 'header-profile-panel' : undefined}"), 'villkorad aria-controls för profilpanelen').toBe(true);
		expect(/\{#if mobileMenuOpen\}\s*<div id="mobile-menu"/.test(layout), 'mobilmenyn renderas villkorat').toBe(true);
		expect(/\{#if profilePanelOpen\}\s*<div\s+id="header-profile-panel"/.test(layout), 'profilpanelen renderas villkorat').toBe(true);
		expect(has('aria-controls="mobile-menu"'), 'ovillkorad aria-controls för mobilmenyn').toBe(false);
		expect(has('aria-controls="header-profile-panel"'), 'ovillkorad aria-controls för profilpanelen').toBe(false);
	});

	it('ger cookieinställningsknappen type="button"', () => {
		const cookieButton = /<button type="button" onclick=\{\(\) => cookieBannerOpen\.set\(true\)\}[^>]*>Cookieinställningar<\/button>/;
		expect(cookieButton.test(layout), 'cookieknappen har type="button"').toBe(true);
	});
});

const mobileMenu = layout.slice(layout.indexOf('<div id="mobile-menu"'), layout.indexOf('Vid akut fara: ring 112'));

describe('mobilmenyn för utloggade', () => {
	it('prioriterar Skriv, Återblick och därefter den sekundära chatten', () => {
		expect(labels(navList('mobileGuestPrimaryNavItems'))).toEqual([
			'Skriv',
			'Återblick',
			'Chatta med AI',
			'Läs',
			'Så fungerar det'
		]);
	});

	it('skickar Skriv direkt till en ny text och visar produktnyttan utan en mellanväg', () => {
		const [write, progress, chat, , how] = navList('mobileGuestPrimaryNavItems');
		expect(write.href).toBe('/dagbok?action=new');
		expect(progress.href).toBe('/framsteg');
		expect(chat.href).toBe('/chat');
		expect(how.href).toBe('/sa-fungerar-mittpsyke');
	});

	it('avslutar med Sök och Logga in; akut hjälp ligger i headern', () => {
		expect(mobileMenu.indexOf('href="/sok"')).toBeLessThan(mobileMenu.indexOf('>Logga in</a>'));
		expect(mobileMenu).not.toContain('>Kontakt</a>');
		// Akut hjälp öppnas från headern och dubbleras inte som menylänk.
		expect(layout).not.toContain('guestSecondaryNavItems');
	});
});

describe('menyn för inloggade', () => {
	// Produktspecifikation 2027, avsnitt 6, med beslutet 2026-12-27: menyn börjar
	// med Startsidan och Min sida och har sedan de fem huvudingångarna.
	it('innehåller Startsidan, Min sida och de fem huvudingångarna i den ordningen', () => {
		const items = navList('signedInMenuItems');
		expect(labels(items)).toEqual(['Startsidan', 'Min sida', 'Min dagbok', 'Samtalsstöd med AI', 'Återblick', 'Hitta stöd', 'Artiklar']);
		expect(items.map((item) => item.href)).toEqual(['/', '/dashboard', '/dagbok/checkin', '/chat', '/framsteg', '/guider', '/blogg']);
	});

	it('renderar bara de fem ingångarna för inloggade', () => {
		const signedIn = mobileMenu.slice(mobileMenu.indexOf('{#if currentUser}'), mobileMenu.indexOf('{:else}'));
		expect(signedIn).toMatch(/\{#each signedInMenuItems as item\}\s*\{@render mobileMenuLink\(item, ''\)\}\s*\{\/each\}/);
		expect(signedIn).not.toContain('href="/sok"');
		expect(signedIn).not.toContain('logout');
	});

	it('visar menyknappen för inloggade även på desktop', () => {
		expect(layout).toContain("class=\"mobile-menu-anchor {currentUser ? '' : 'lg:hidden'}\"");
	});

	it('öppnas som en flytande panel under knappen utan att flytta innehållet', () => {
		const anchor = layout.slice(layout.indexOf('<div class="mobile-menu-anchor'));
		// Panelen ligger direkt efter knappen, i samma förankring.
		expect(anchor.indexOf('class="mobile-menu-button')).toBeLessThan(anchor.indexOf('<div id="mobile-menu"'));
		const css = layout.slice(layout.indexOf('.mobile-menu-panel {'));
		expect(css.slice(0, css.indexOf('}'))).toMatch(/position: absolute;[\s\S]*right: 0;/);
		expect(layout).toMatch(/\.mobile-menu-anchor \{\s*position: relative;/);
	});

	it('visar ett kryss och etiketten Stäng meny när menyn är öppen', () => {
		expect(layout).toContain("aria-label={mobileMenuOpen ? 'Stäng meny' : 'Öppna meny'}");
		expect(layout).toMatch(/\{#if mobileMenuOpen\}\s*<X class="mobile-menu-icon"/);
	});

	it('stängs vid klick utanför menyn och knappen', () => {
		expect(layout).toMatch(/mobileMenuRef\?\.contains\(target\) \|\| mobileMenuButtonRef\?\.contains\(target\)/);
		expect(layout).toContain("document.addEventListener('pointerdown', onPointerDown);");
	});

	it('har inga dubbla mål', () => {
		const hrefs = navList('signedInMenuItems').map((item) => item.href);
		expect(new Set(hrefs).size).toBe(hrefs.length);
		// Kvällstugans gränssnitt är borttaget (renodling fas 2) och ska
		// inte finnas kvar som navigationspunkt någonstans i layouten.
		expect(layout).not.toContain('/dashboard/kvallsstugan');
	});
});

describe('inloggad header', () => {
	it('har logotyp till startsidan, sidindikator, Akut hjälp, menyn och profilmenyn', () => {
		// Beslut 2026-12-27: logotypen leder alltid till den publika startsidan, och
		// texten bredvid är en sidindikator (ingen länk) från den centrala mappningen.
		expect(layout).toMatch(/<a\s+href="\/"\s+class="brand-link/);
		expect(layout).toContain('const currentPageLabel = $derived(currentPageName(page.url.pathname));');
		const indicator = layout.slice(layout.indexOf('<p class="page-indicator'), layout.indexOf('</p>', layout.indexOf('<p class="page-indicator')));
		expect(indicator).toContain('<ChevronRight class="page-indicator-chevron"');
		expect(indicator).toContain('{currentPageLabel}');
		expect(indicator).not.toContain('<a ');
		expect(layout).toContain('<AkutHjalpPanel />');
		expect(layout).toContain('aria-label="Öppna profilmeny"');
	});

	it('visar Akut hjälp utanför alla menyer och oberoende av inloggning', () => {
		const akut = layout.indexOf('<AkutHjalpPanel />');
		const before = layout.slice(0, akut);
		// Inte inuti mobilmenyn, profilpanelen eller ett {#if currentUser}-block.
		expect(akut).toBeLessThan(layout.indexOf('<div id="mobile-menu"'));
		expect(before.lastIndexOf('{#if !currentUser}')).toBeLessThan(before.lastIndexOf('{/if}'));
	});

	it('döljer sidindikatorn vid 320–375 px men behåller logotypen', () => {
		expect(layout).toMatch(/@media \(max-width: 389px\) \{\s*\.page-indicator \{\s*display: none;/);
	});

	it('har bara inställningar och konto i profilmenyn', () => {
		const panel = layout.slice(layout.indexOf('<div class="profile-panel-links"'), layout.indexOf('</div>', layout.indexOf('<div class="profile-panel-links"')));
		expect(panel).toContain('href="/dashboard/installningar"');
		expect(panel).toContain('Logga ut');
		for (const href of ['/dagbok/checkin', '/chat', '/dashboard/reflektioner']) {
			expect(panel).not.toContain(`href="${href}"`);
		}
	});
});

describe('inga dubbla vägar och få toppnivålänkar', () => {
	it('har varje mål bara en gång i menyn (gäst)', () => {
		const hrefs = ['mobileGuestPrimaryNavItems', 'mobileReadSubNavItems'].flatMap((list) => navList(list).map((item) => item.href));
		expect(new Set(hrefs).size).toBe(hrefs.length);
	});

	it('har högst fem huvudvägar och lägger det övriga läsbara indraget under Läs', () => {
		expect(navList('mobileGuestPrimaryNavItems')).toHaveLength(5);
		expect(navList('signedInMenuItems')).toHaveLength(7);
		expect(labels(navList('mobileReadSubNavItems'))).toEqual(['Artiklar', 'Berättelser', 'Övningar']);
		expect(mobileMenu).toMatch(/\{#if item === MOBILE_READ_NAV_ITEM\}\s*\{#each mobileReadSubNavItems as subItem\}\s*\{@render mobileMenuLink\(subItem, 'mobile-menu-sub-link'\)\}/);
		expect(layout).not.toContain('signedInPortalNavItems');
	});
});

describe('snabblänken i mobilens sidhuvud', () => {
	it('är bara Skriv för gäster och ger inte upplevelselagret samma visuella vikt', () => {
		expect(quickNav).toContain('class="mobile-quick-link mobile-quick-link-write"');
		expect(quickNav).toContain('href={mobileWriteNavItem.href}');
		expect(quickNav).toContain('<PenLine size={15} aria-hidden="true" />');
		expect(quickNav).not.toContain('/dashboard/kvallsstugan');
		expect(quickNav).not.toContain('/chat');
		expect(layout).toContain('const mobileWriteNavItem = GUEST_WRITE_NAV_ITEM;');
		// Inloggade har ingen snabblänk; headern har bara de beslutade delarna.
		expect(layout).toMatch(/\{#if !currentUser\}\s*<nav class="mobile-quick-nav"/);
	});

	it('låter Skriv stå kvar även på de smalaste skärmarna', () => {
		expect(layout).not.toContain('mobile-quick-link-home');
		expect(layout).not.toMatch(/\.mobile-quick-link-write[^{]*\{\s*display: none/);
	});

	it('har touchytor på minst 44 px', () => {
		expect(layout).toMatch(/\.mobile-quick-link \{[\s\S]*?min-height: 2\.75rem;/);
	});
});

describe('menyns beteende', () => {
	it('stängs med Escape och lämnar fokus på menyknappen', () => {
		expect(layout).toMatch(/if \(event\.key !== 'Escape'\) return;\s*mobileMenuOpen = false;\s*mobileMenuButtonRef\?\.focus\(\);/);
		expect(layout).toContain('bind:this={mobileMenuButtonRef}');
	});

	it('stängs när en länk väljs', () => {
		expect(mobileMenu).toMatch(/\{#snippet mobileMenuLink[\s\S]*?onclick=\{\(\) => \(mobileMenuOpen = false\)\}/);
	});

	it('hamnar inte bakom cookiebannern', () => {
		expect(layout).toContain('max-height: calc(100svh - 4rem - var(--cookie-banner-space, 0px));');
	});

	it('ger varje menyrad en tryckyta på minst 44 px', () => {
		expect(layout).toMatch(/\.mobile-menu-link \{[\s\S]*?min-height: 2\.75rem;/);
		expect(layout).toMatch(/\.mobile-menu-link \{[\s\S]*?align-items: center;/);
	});
});

describe('desktopnavigeringen', () => {
	it('börjar med kärnnyttan publikt och samlar läsinnehåll', () => {
		expect(layout).toContain('{#each primaryNavItems as item}');
		expect(labels(navList('primaryNavItems'))).toEqual([
			'Dagbok',
			'Återblick',
			'Chatta med AI',
			'Läs',
			'Så fungerar det'
		]);
	});
});

describe('inloggade undersidor', () => {
	// Beslut 2026-12-26: portalraden är borttagen. Headern och menyn är det enda
	// navigationssystemet; undersidorna har bara sin rubrik.
	it('har ingen egen navigationsrad', () => {
		expect(authPageHeader).not.toMatch(/<nav|<a /);
		expect(authPageHeader).toContain('<h1>{title}</h1>');
		for (const page of [
			'dagbok/checkin/+page.svelte',
			'dashboard/reflektioner/+page.svelte',
			'dashboard/installningar/+page.svelte',
			'dashboard/gemenskap/+page.svelte',
			'spegelvattnet/+page.svelte'
		]) {
			const source = read(`./${page}`);
			expect(source, page).not.toContain('PortalSubnav');
			expect(source, page).not.toContain('auth-subnav');
		}
	});

	it('når Min sida, dagbok, Återblick, Mina reflektioner och inställningar från headern', () => {
		// Menyn: Min sida, dagbok och Återblick. Återblick: Mina reflektioner.
		// Profilmenyn: inställningar.
		const menu = navList('signedInMenuItems').map((item) => item.href);
		expect(menu).toEqual(expect.arrayContaining(['/dashboard', '/dagbok/checkin', '/framsteg']));
		expect(read('./framsteg/+page.svelte')).toContain('href="/dashboard/reflektioner">Mina reflektioner</a>');
		expect(layout).toContain('href="/dashboard/installningar" class="profile-panel-link"');
	});
});

describe('sidfoten', () => {
	it('börjar med Dagbok och länken till återblicken och lyfter inte frysta sidospår', () => {
		const serviceStart = layout.indexOf('<p class="footer-col-heading">Tjänsten</p>');
		const serviceEnd = layout.indexOf('</div>', serviceStart);
		const service = layout.slice(serviceStart, serviceEnd);
		expect(service.indexOf('>Dagbok</a>')).toBeLessThan(service.indexOf('>Återblick</a>'));
		expect(service.indexOf('>Återblick</a>')).toBeLessThan(service.indexOf('>Chatta anonymt med AI</a>'));
		expect(service).not.toContain('Humörspårning');
		expect(service).not.toContain('Premium');
	});
});

describe('den förenklade sidfoten', () => {
	const footer = layout.slice(layout.indexOf('<footer class="site-footer'), layout.indexOf('</footer>'));

	it('behåller kärnfunktioner, integritet, tillgänglighet och akutstöd', () => {
		for (const href of [
			'/dagbok',
			'/chat',
			'/guider',
			'/blogg',
			'/om-mittpsyke',
			'/kontakt-och-villkor',
			'/integritet',
			'/cookies-och-leverantorer',
			'/tillganglighet',
			'tel:112',
			'tel:90101',
			'https://www.1177.se',
			'https://stodlinjer.se'
		]) {
			expect(footer).toContain(`href="${href}"`);
		}
		expect(footer).toContain('Cookieinställningar');
	});

	it('flyttar inte bort sidor som saknar annan väg in', () => {
		const about = readFileSync(new URL('./om-mittpsyke/+page.svelte', import.meta.url), 'utf8');
		for (const href of ['/om-skaparen', '/redaktionell-metod', '/ansvar', '/feedback', '/for-organisationer']) {
			expect(about).toContain(`href="${href}"`);
		}
		expect(footer).toContain('href="/manadens-ord"');
	});
});
