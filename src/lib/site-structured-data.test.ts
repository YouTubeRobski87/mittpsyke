import { describe, expect, it } from 'vitest';
import {
	buildSiteJsonLd,
	ORGANIZATION_ID,
	serializeJsonLd,
	WEBAPP_ID,
	WEBSITE_ID
} from './site-structured-data';
import { positioningCopy } from './positioning-copy';

const EMAIL = 'kontakt@example.test';

function nodes(includeWebSite: boolean) {
	return buildSiteJsonLd({ includeWebSite, contactEmail: EMAIL })['@graph'];
}

function byType(type: string, includeWebSite = true) {
	return nodes(includeWebSite).filter((node) => node['@type'] === type);
}

describe('sajtens strukturerade data (@graph)', () => {
	it('använder de beslutade identifierarna', () => {
		expect(WEBSITE_ID).toBe('https://mittpsyke.se/#website');
		expect(ORGANIZATION_ID).toBe('https://mittpsyke.se/#organization');
		expect(WEBAPP_ID).toBe('https://mittpsyke.se/#webapp');
	});

	it('har exakt en WebSite-nod på startsidan och ingen på övriga sidor', () => {
		expect(byType('WebSite', true)).toHaveLength(1);
		expect(byType('WebSite', false)).toHaveLength(0);
		expect(byType('Organization', false)).toHaveLength(1);
		expect(byType('WebApplication', false)).toHaveLength(1);
	});

	it('WebSite innehåller bara de godkända fälten', () => {
		expect(byType('WebSite')[0]).toEqual({
			'@type': 'WebSite',
			'@id': 'https://mittpsyke.se/#website',
			name: 'MittPsyke',
			url: 'https://mittpsyke.se/',
			inLanguage: 'sv',
			publisher: { '@id': 'https://mittpsyke.se/#organization' }
		});
	});

	it('saknar SearchAction, potentialAction och alternateName', () => {
		const json = JSON.stringify(buildSiteJsonLd({ includeWebSite: true, contactEmail: EMAIL }));
		expect(json).not.toMatch(/SearchAction|potentialAction|alternateName/);
	});

	it('Organization har canonical-url och bevarade fält', () => {
		expect(byType('Organization')[0]).toEqual({
			'@type': 'Organization',
			'@id': 'https://mittpsyke.se/#organization',
			name: 'MittPsyke',
			url: 'https://mittpsyke.se/',
			email: EMAIL,
			description: positioningCopy.structuredData,
			logo: 'https://mittpsyke.se/logo.png',
			founder: { '@type': 'Person', name: 'Robert Claesson' },
			areaServed: { '@type': 'Country', name: 'Sverige' }
		});
	});

	it('WebApplication behåller sina fält och får publisher och priceCurrency', () => {
		expect(byType('WebApplication')[0]).toEqual({
			'@type': 'WebApplication',
			'@id': 'https://mittpsyke.se/#webapp',
			name: 'MittPsyke',
			url: 'https://mittpsyke.se',
			description: positioningCopy.structuredData,
			applicationCategory: 'HealthApplication',
			inLanguage: 'sv',
			publisher: { '@id': 'https://mittpsyke.se/#organization' },
			offers: { '@type': 'Offer', price: '0', priceCurrency: 'SEK' }
		});
	});

	it('alla @id-referenser pekar på noder i samma graf', () => {
		const graph = nodes(true);
		const ids = new Set(graph.map((node) => node['@id']));
		const refs = [...JSON.stringify(graph).matchAll(/\{"@id":"([^"]+)"\}/g)].map((m) => m[1]);
		expect(refs.length).toBeGreaterThan(0);
		for (const ref of refs) expect(ids.has(ref)).toBe(true);
	});

	it('serialiseringen kan inte stänga script-taggen', () => {
		expect(serializeJsonLd({ text: '</script>' })).not.toContain('</');
	});
});
