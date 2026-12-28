import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';
import { dataflowCopy } from '$lib/dataflow-copy';

// Inloggade ser den publika startsidan sedan 2026-12-27. Deras dagbok och chatt
// sparas på kontot, så de får inte gästens texter om webbläsarlagring och
// "ingen gästchatthistorik". Gäster och anonyma Supabase-sessioner får gästtexterna.
function renderHome(authenticatedUser: { id: string; is_anonymous?: boolean } | null) {
	return render(Page, { props: { data: { authenticatedUser } as never } })
		.body.replace(/\s?svelte-[a-z0-9]+/g, '')
		.replace(/ class=""/g, '')
		.replace(/<!--[\s\S]*?-->/g, '');
}

const guest = renderHome(null);
const anonymous = renderHome({ id: 'anon', is_anonymous: true });
const signedIn = renderHome({ id: 'user-1', is_anonymous: false });

describe('Startsidans texter för inloggade och gäster', () => {
	it('visar gästtexterna för gäster och anonyma sessioner', () => {
		for (const body of [guest, anonymous]) {
			expect(body).toContain('Börja utan konto');
			expect(body).toContain('När lokal lagring är tillgänglig sparas ditt utkast i den här webbläsaren.');
			expect(body).toContain('MittPsyke sparar ingen gästchatthistorik.');
			expect(body).toContain('href="/register"');
			expect(body).not.toContain(dataflowCopy.accountChat.storage);
		}
	});

	it('visar kontots lagring för inloggade och inga gästlöften', () => {
		expect(signedIn).not.toContain('Börja utan konto');
		expect(signedIn).toContain('Skriv av dig i din egen takt.');
		expect(signedIn).not.toContain('Dina tankar. Din plats. Din takt.');
		expect(signedIn).not.toContain('sparar ingen gästchatthistorik');
		expect(signedIn).not.toContain('utan konto.');
		expect(signedIn).toContain(dataflowCopy.accountChat.storage);
		expect(signedIn).toContain(dataflowCopy.savedDiary.storage);
		// Informationen om OpenAI står kvar för alla.
		expect(signedIn).toContain(dataflowCopy.guestChat.aiTransfer);
	});

	it('erbjuder inte inloggade att skapa konto', () => {
		expect(signedIn).not.toContain('href="/register"');
		expect(signedIn).toContain('href="/dashboard"');
	});
});
