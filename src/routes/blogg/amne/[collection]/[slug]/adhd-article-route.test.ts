import { describe, expect, it } from 'vitest';
import { load } from './+page.server';

describe('/blogg/amne/medicin-och-halsa/adhd-lakemedel-och-dodlighet', () => {
	it('laddar den publicerade artikeln med rätt ämne, metadata och bild', () => {
		const result = load({
			params: {
				collection: 'medicin-och-halsa',
				slug: 'adhd-lakemedel-och-dodlighet'
			}
		} as Parameters<typeof load>[0]) as ReturnType<typeof load> & {
			article: {
				title: string;
				image: string;
				imageAlt: string;
				dateLabel: string;
				updatedLabel: string | null;
				content: string;
				author: string;
				references: Array<{ label: string; url: string }>;
				relatedArticles: Array<{ title: string; url: string }>;
			};
			topic: { slug: string; label: string; icon: string };
		};

		expect(result.topic).toMatchObject({
			slug: 'medicin-och-halsa',
			label: 'Medicin och hälsa',
			icon: 'heart-pulse'
		});
		expect(result.article).toMatchObject({
			title: 'ADHD-läkemedel kopplas till lägre risk för tidig död i stor studie',
			image: '/uploads/ADHD-lakemedel-och-minskad-dodlighet.png',
			imageAlt: 'Illustration om ADHD-läkemedel och forskning kring dödlighet',
			dateLabel: '20 oktober 2026',
			updatedLabel: '4 december 2026'
		});
		expect(result.article.content).not.toContain('<h2>ADHD-läkemedel kopplas');
		// Texten bygger på en ScienceAlert-artikel: redaktionen står som avsändare
		// och originalet anges tydligt, utan spårningsparametrar i länken.
		expect(result.article.author).toBe('MittPsyke-redaktionen');
		expect(result.article.content).toContain('bygger på Jess Cockerills artikel i ScienceAlert');
		expect(result.article.content).not.toContain('<strong>Av Jess Cockerill</strong>');
		expect(result.article.content).not.toContain('fbclid');
		expect(result.article.references).toEqual([
			expect.objectContaining({
				url: 'https://www.sciencealert.com/adhd-drugs-may-reduce-the-risk-of-early-death-major-study-finds'
			}),
			expect.objectContaining({
				label: expect.stringContaining('10.1001/jamanetworkopen.2026.39448'),
				url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13681224/'
			}),
			expect.objectContaining({
				label: expect.stringContaining('10.1001/jamapediatrics.2021.6401'),
				url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8845021/'
			})
		]);
		// Läs vidare-länken saknade tidigare adress och försvann tyst.
		expect(result.article.relatedArticles.map((related) => related.url)).toEqual([
			'/blogg/amne/medicin-och-halsa/adhd-somn-dygnsrytm-mittpsyke',
			'/blogg/amne/oro-och-stress/varfor-blir-man-overstimulerad',
			'/blogg/amne/Psykvården/samsjuklighetsreformen-vad-innebar-den-for-dig'
		]);
		expect(result.article.content).toContain('15 920 970 deltagare');
		expect(result.article.content).toContain('<strong>tre studier</strong>');
		expect(result.article.content).toContain('HR 0,75, 95 % KI 0,64–0,87');
		expect(result.article.content).toContain('går det inte att avgöra om läkemedlen orsakade skillnaden');
		expect(result.article).toMatchObject({ reviewStatus: 'unverified' });
		expect(result.article.content).not.toContain('<pre>');
		expect(result.article.content).not.toMatch(/\+\+|\*\*###/);
		expect(result.article.content.match(/<h2>/g)).toHaveLength(2);
	});
});
