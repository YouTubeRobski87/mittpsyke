import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');
const publicHome = page.slice(page.indexOf('<div class="home">'), page.lastIndexOf('</div>', page.indexOf('<style')));

// Renodling 2027 fas 2: Kvällstugans gränssnitt och startsidans
// Kvällsincheckning-sektion/CTA är borttagna. Testerna vaktar att de inte
// kommer tillbaka, och att akutvägarna står kvar i trygghetssektionen.
describe('startsidan utan Kvällstugan', () => {
	it('har ingen Kvällsincheckning-sektion eller CTA till Kvällstugan', () => {
		expect(page).not.toContain('EVENING_CHECKIN_DESTINATION');
		expect(publicHome).not.toContain('/dashboard/kvallsstugan');
		expect(publicHome).not.toContain('id="evening-title"');
		expect(publicHome).not.toContain('Logga in för att checka in');
		expect(publicHome).not.toContain('<CabinProof variant="card" />');
	});

	it('har akutvägen i trygghetssektionen', () => {
		const trust = publicHome.slice(publicHome.indexOf('aria-labelledby="trust-title"'));
		expect(trust).toContain('href={SUPPORT_LINES_URL}');
		expect(trust).toContain('<a href="tel:112">112</a>');
		expect(publicHome).not.toContain('Behöver du akut stöd?');
	});
});
