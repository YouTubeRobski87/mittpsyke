import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import CabinProof from './CabinProof.svelte';

// Komponenten är startsidans hero-scen. Stegkortet som visade
// kvällsincheckningens första fråga avvecklades med Kvällstugan i
// renodling 2027 fas 2; scenen bär stämning, inte bevis.

describe('Hero-scenen (scene)', () => {
	const { body } = render(CabinProof);

	it('visar solnedgångsscenen med personen och lägerelden, inte den tomma bilden', () => {
		expect(body).toContain('progress-cabin-lakeside-afternoon-800.webp');
		expect(body).toContain('progress-cabin-lakeside-afternoon-1200.webp');
		expect(body).toContain('progress-cabin-lakeside-afternoon.webp 1672w');
		// Den tomma varianten saknar både människa och eld och får inte smyga
		// tillbaka in i heron.
		expect(body).not.toContain('progress-cabin-lakeside-800.webp');
	});

	it('ritar björnen som eget lager och beskriver hela scenen i alt-texten', () => {
		expect(body).toMatch(/class="cabin-proof-bear[^"]*"/);
		expect(body).toContain('/images/avatars/presets/bear-sitting-back.webp');
		// Lagret är dekor ovanpå scenen - bakgrundsbildens alt bär beskrivningen.
		expect(body).toMatch(/<img[^>]*class="cabin-proof-bear[^"]*"[^>]*alt=""/);
		expect(body).toContain('en person och följeslagaren Balder sitter tillsammans vid en lägereld');
		expect(body).toContain('blickar ut över sjön');
		expect(body).toContain('solen står lågt');
	});

	it('har inga interaktiva kontroller', () => {
		expect(body).not.toMatch(/<(?:button|a|input|select|textarea)\b|tabindex=|role="(?:button|link)"/);
	});

	// Scenen ska bära stämning, inte bevis. Ligger kortet här igen är vi
	// tillbaka i överlägget som täckte personen vid elden.
	it('bär inget stegkort ovanpå scenen', () => {
		expect(body).not.toContain('cabin-proof-card');
		expect(body).not.toContain('Hur är det ikväll?');
		expect(body).not.toContain('Steg 1 av 4');
	});
});
