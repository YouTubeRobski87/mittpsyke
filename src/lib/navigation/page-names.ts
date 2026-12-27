// Central mappning mellan route och sidnamn för den inloggade navigationen.
// Samma namn används i sidhuvudets sidindikator, i menyn och på Min sida, så att
// en sida aldrig heter olika saker på olika ställen (beslut 2026-12-27).

export const PAGE_NAMES = {
	start: 'Startsidan',
	minSida: 'Min sida',
	dagbok: 'Min dagbok',
	chat: 'Samtalsstöd med AI',
	aterblick: 'Återblick',
	hittaStod: 'Hitta stöd',
	artiklar: 'Artiklar',
	installningar: 'Inställningar'
} as const;

export type PageName = (typeof PAGE_NAMES)[keyof typeof PAGE_NAMES];

type Section = {
	name: PageName;
	/** Länken som används i menyn och på Min sida. */
	href: string;
	matches: (path: string) => boolean;
};

const exact = (target: string) => (path: string) => path === target;
const withSubpages = (target: string) => (path: string) => path === target || path.startsWith(target + '/');

// Ordningen avgör vilken träff som gäller. Inställningar ligger under /dashboard
// och måste därför prövas före Min sida.
const SECTIONS: readonly Section[] = [
	{ name: PAGE_NAMES.start, href: '/', matches: exact('/') },
	{ name: PAGE_NAMES.installningar, href: '/dashboard/installningar', matches: (path) => withSubpages('/dashboard/installningar')(path) || withSubpages('/installningar')(path) },
	{ name: PAGE_NAMES.minSida, href: '/dashboard', matches: exact('/dashboard') },
	{ name: PAGE_NAMES.dagbok, href: '/dagbok/checkin', matches: (path) => withSubpages('/dagbok')(path) || path === '/journalforing' },
	{ name: PAGE_NAMES.chat, href: '/chat', matches: withSubpages('/chat') },
	{ name: PAGE_NAMES.aterblick, href: '/framsteg', matches: withSubpages('/framsteg') },
	{ name: PAGE_NAMES.hittaStod, href: '/guider', matches: withSubpages('/guider') },
	{ name: PAGE_NAMES.artiklar, href: '/blogg', matches: withSubpages('/blogg') }
];

/** Länken för ett sidnamn, så att menyn och Min sida pekar på samma ställe. */
export function pageHref(name: PageName): string {
	const section = SECTIONS.find((item) => item.name === name);
	if (!section) throw new Error(`Okänt sidnamn: ${name}`);
	return section.href;
}

/** Sidnamnet för den aktuella routen, eller null när sidan saknar ett eget namn i navigationen. */
export function currentPageName(pathname: string): PageName | null {
	const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
	return SECTIONS.find((section) => section.matches(path))?.name ?? null;
}
