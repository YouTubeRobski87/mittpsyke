import { positioningCopy } from '$lib/positioning-copy';
import { canonicalUrl, PUBLIC_SITE_ORIGIN } from '$lib/seo';

// Sajtens gemensamma strukturerade data (Organization, WebApplication och, på
// startsidan, WebSite) i ett enda @graph med stabila @id. Noderna pekar på
// varandra i stället för att stå som fristående block.
//
// Medvetet utelämnat: SearchAction/potentialAction (Google visar inte längre
// sökrutan i sitelinks) och alternateName (inget bekräftat alternativt namn).

export const SITE_HOME_URL = canonicalUrl('/');
export const WEBSITE_ID = `${SITE_HOME_URL}#website`;
export const ORGANIZATION_ID = `${SITE_HOME_URL}#organization`;
export const WEBAPP_ID = `${SITE_HOME_URL}#webapp`;

type JsonLdNode = Record<string, unknown> & { '@type': string; '@id': string };

export type SiteJsonLd = {
	'@context': 'https://schema.org';
	'@graph': JsonLdNode[];
};

export function buildSiteJsonLd(options: {
	/** WebSite-noden hör hemma på startsidan, och bara där. */
	includeWebSite: boolean;
	contactEmail: string;
}): SiteJsonLd {
	const organization: JsonLdNode = {
		'@type': 'Organization',
		'@id': ORGANIZATION_ID,
		name: 'MittPsyke',
		// Samma adress som startsidans canonical, med avslutande snedstreck.
		url: SITE_HOME_URL,
		email: options.contactEmail,
		description: positioningCopy.structuredData,
		logo: canonicalUrl('/logo.png'),
		founder: {
			'@type': 'Person',
			name: 'Robert Claesson'
		},
		areaServed: { '@type': 'Country', name: 'Sverige' }
	};

	const webApplication: JsonLdNode = {
		'@type': 'WebApplication',
		'@id': WEBAPP_ID,
		name: 'MittPsyke',
		url: PUBLIC_SITE_ORIGIN,
		description: positioningCopy.structuredData,
		// HealthApplication behålls tills vidare; kategorin är ett produktbeslut
		// eftersom beskrivningen samtidigt säger "Inte vård".
		applicationCategory: 'HealthApplication',
		inLanguage: 'sv',
		publisher: { '@id': ORGANIZATION_ID },
		offers: {
			'@type': 'Offer',
			price: '0',
			priceCurrency: 'SEK'
		}
	};

	const graph: JsonLdNode[] = [];

	if (options.includeWebSite) {
		graph.push({
			'@type': 'WebSite',
			'@id': WEBSITE_ID,
			name: 'MittPsyke',
			url: SITE_HOME_URL,
			inLanguage: 'sv',
			publisher: { '@id': ORGANIZATION_ID }
		});
	}

	graph.push(organization, webApplication);

	return { '@context': 'https://schema.org', '@graph': graph };
}

/** Serialiserar för en <script type="application/ld+json">, utan att "</" kan stänga taggen. */
export function serializeJsonLd(value: unknown): string {
	return JSON.stringify(value).replace(/</g, '\\u003c');
}
