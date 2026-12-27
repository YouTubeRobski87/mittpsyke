import { describe, expect, it } from 'vitest';
import { PAGE_NAMES, currentPageName, pageHref } from './page-names';

describe('central route-mappning för sidnamn', () => {
	it.each([
		['/', 'Startsidan'],
		['/dashboard', 'Min sida'],
		['/dagbok', 'Min dagbok'],
		['/dagbok/checkin', 'Min dagbok'],
		['/journalforing', 'Min dagbok'],
		['/chat', 'Samtalsstöd med AI'],
		['/chat/A', 'Samtalsstöd med AI'],
		['/framsteg', 'Återblick'],
		['/guider', 'Hitta stöd'],
		['/guider/angest/vaknar-med-angest', 'Hitta stöd'],
		['/blogg', 'Artiklar'],
		['/blogg/amne/oro-och-stress/varfor-blir-man-overstimulerad', 'Artiklar'],
		['/dashboard/installningar', 'Inställningar'],
		['/installningar', 'Inställningar'],
		['/blogg/', 'Artiklar']
	])('%s → %s', (path, name) => {
		expect(currentPageName(path)).toBe(name);
	});

	it('ger inget namn för sidor utanför navigationen', () => {
		for (const path of ['/akut', '/login', '/dashboard/reflektioner', '/dagboken', '/chattstod-psykisk-ohalsa', '/guider-seo']) {
			expect(currentPageName(path)).toBeNull();
		}
	});

	it('pekar menyns och Min sidas länkar till samma ställen', () => {
		expect(pageHref(PAGE_NAMES.minSida)).toBe('/dashboard');
		expect(pageHref(PAGE_NAMES.dagbok)).toBe('/dagbok/checkin');
		expect(pageHref(PAGE_NAMES.artiklar)).toBe('/blogg');
	});
});
