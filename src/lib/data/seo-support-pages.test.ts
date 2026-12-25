import { describe, expect, it } from 'vitest';
import { dataflowCopy } from '$lib/dataflow-copy';
import { seoSupportPages } from './seo-support-pages';

const LANDING_KEY = 'chatta-anonymt';

// Fälten som driver landningsvarianten. Om någon av dem läcker ut till en
// annan stödsida ändras den sidans layout, vilket V1 uttryckligen inte ska göra.
const LANDING_ONLY_FIELDS = [
	'variant',
	'eyebrow',
	'trustPoints',
	'ctaNote',
	'howItWorksTitle',
	'howItWorks',
	'safetyNote',
	'resourceLayout'
] as const;

describe('landningsvarianten för /chatta-anonymt', () => {
	const config = seoSupportPages[LANDING_KEY];

	it('är den enda sidan som väljer in landningslayouten', () => {
		for (const [key, page] of Object.entries(seoSupportPages)) {
			if (key === LANDING_KEY) continue;

			for (const field of LANDING_ONLY_FIELDS) {
				expect(
					page[field],
					`${key} ska rendera oförändrat och får därför inte sätta "${field}"`
				).toBeUndefined();
			}
		}
	});

	it('leder besökaren till chatten', () => {
		expect(config.primaryCta.href).toBe('/chat');
		// Länktexten berättar att destinationen är AI-chatten.
		expect(config.primaryCta.label).toBe('Chatta med AI');
	});

	it('hämtar AI- och lagringsstegen ur den verifierade dataflödescopyn', () => {
		const bodies = (config.howItWorks ?? []).map((step) => step.body);

		// Steg 2 och 3 får aldrig skrivas om för hand. De speglar gästflödet i
		// api/chat/+server.ts och ska ändras först när dataflödet ändras.
		expect(bodies).toContain(dataflowCopy.guestChat.aiTransfer);
		expect(bodies).toContain(dataflowCopy.guestChat.retention);
	});

	it('nämner att meddelandet skickas vidare för att skapa svaret', () => {
		const bodies = (config.howItWorks ?? []).map((step) => step.body).join(' ');

		expect(bodies).toContain('OpenAI');
	});

	it('formulerar lagringspåståenden med MittPsyke som subjekt', () => {
		const claims = [
			...(config.trustPoints ?? []).flatMap((point) => [point.label, point.body]),
			...(config.howItWorks ?? []).map((step) => step.body),
			config.lead
		];

		for (const claim of claims) {
			// "Inget sparas" och liknande vore en överdrift: meddelandet skickas
			// till OpenAI för att svaret ska kunna skapas.
			expect(claim).not.toMatch(/inget sparas/i);
			expect(claim).not.toMatch(/ingen (kan )?(ser|läser)/i);
			expect(claim).not.toMatch(/helt privat|aldrig lämnar|stannar hos oss/i);
		}

		const storageClaim = (config.trustPoints ?? []).find((point) =>
			/sparar inte/i.test(point.label)
		);

		expect(storageClaim?.label).toBe('MittPsyke sparar inte gästchatten');
	});

	it('lovar inte vård, terapi eller mänsklig kontakt', () => {
		const surface = [
			config.h1,
			config.lead,
			config.eyebrow ?? '',
			config.ctaNote ?? '',
			...(config.trustPoints ?? []).flatMap((point) => [point.label, point.body])
		].join(' ');

		expect(surface).not.toMatch(/terapeut|behandling|psykolog|vi finns alltid/i);
	});

	it('behåller de interna länkmålen från SEO-baselinen', () => {
		const targets = [
			config.primaryCta.href,
			...config.resourceListItems.map((item) => item.href),
			...config.nextStepLinks.map((link) => link.href)
		];

		for (const expected of [
			'/chat',
			'/prata-anonymt-online',
			'/anonymt-samtalstod-online',
			'/chatta-anonymt-med-nagon',
			'/blogg/chatta-anonymt-utan-konto',
			'/anonym-dagbok-online',
			'/dagbok',
			'/dagbok?action=new',
			'/om-mittpsyke'
		]) {
			expect(targets).toContain(expected);
		}
	});

	it('behåller metadata och FAQ-schemat från baselinen', () => {
		expect(config.title).toBe('Chatta anonymt utan konto – AI-chatt direkt | MittPsyke');
		expect(config.canonical).toBe('https://mittpsyke.se/chatta-anonymt');
		expect(config.faqSchema).toBe(true);
		expect(config.faq).toHaveLength(4);
		expect(config.faq[0].question).toBe('Kan jag chatta anonymt utan konto?');
		// Frågan om chattfunktionen bär sökordet "anonym chattfunktion".
		expect(config.faq[1].question).toBe('Hur fungerar den anonyma chattfunktionen?');
	});
});

// Den som söker "anonym chatt" eller "chatta med någon" letar ofta efter en
// människa. Chatt- och stödsidorna ska därför säga redan i sökresultatet att
// det är en AI som svarar.
describe('chatt- och stödsidorna säger att chatten är en AI', () => {
	const CHAT_PAGE_KEYS = [
		'chatta-anonymt',
		'chatta-anonymt-med-nagon',
		'anonymt-samtalstod-online',
		'chattstod-psykisk-ohalsa',
		'samtalsstod-utan-vantetid',
		'prata-anonymt-online',
		'psykiskt-stod-online'
	];

	it.each(CHAT_PAGE_KEYS)('%s nämner AI i title eller description', (key) => {
		const config = seoSupportPages[key];

		expect(config, `${key} saknas`).toBeDefined();
		expect(`${config.title} ${config.description}`).toMatch(/\bAI\b/);
	});

	it('/chatta-anonymt-med-nagon lovar inte en människa i rubriken', () => {
		const config = seoSupportPages['chatta-anonymt-med-nagon'];

		expect(config.h1).toMatch(/\bAI\b/);
		expect(config.h1).not.toMatch(/med någon/i);
		expect(config.lead).toMatch(/inte med en människa/);
	});

	it('/chatta-anonymt svarar inte bara "Ja" på frågan om att chatta med någon', () => {
		const answer = seoSupportPages['chatta-anonymt'].faq.find((item) =>
			/chatta med någon/i.test(item.question)
		)?.answer;

		expect(answer).toMatch(/AI/);
		expect(answer).toMatch(/inte med en människa/);
	});

	it('märker direkta länkar till AI-chatten redan före klick', () => {
		for (const [key, page] of Object.entries(seoSupportPages)) {
			const links = [page.primaryCta, ...page.resourceListItems, ...page.nextStepLinks];
			for (const link of links) {
				if (/^\/chat(?:\/|$)/.test(link.href)) {
					expect(link.label, key).toMatch(/\bAI\b/);
				}
			}
		}
	});

	it('länkar inte till chattsidan med texten "med någon"', () => {
		for (const [key, page] of Object.entries(seoSupportPages)) {
			const labels = [
				...page.resourceListItems.map((item) => item.label),
				...page.nextStepLinks.map((link) => link.label)
			];

			for (const label of labels) {
				expect(label, `${key}: "${label}"`).not.toMatch(/chatta anonymt med någon/i);
			}
		}
	});
});

it('skiljer information om väntan på vård från direktlänken till AI-chatten', () => {
	const items = seoSupportPages['psykiskt-stod-online'].resourceListItems;
	expect(items).toContainEqual(expect.objectContaining({ href: '/chat' }));
	expect(items).toContainEqual(expect.objectContaining({
		href: '/samtalsstod-utan-vantetid',
		label: expect.stringMatching(/AI.*väntar på vård/),
		description: expect.stringContaining('MittPsyke erbjuder inte vård och ersätter inte stöd från en människa.')
	}));
});
