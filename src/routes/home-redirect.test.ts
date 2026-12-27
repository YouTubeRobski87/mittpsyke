import { describe, expect, it } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { load } from './+page.server';

type TestUser = { id: string; is_anonymous?: boolean } | null;
type HomeData = { title: string };

function eventFor(user: TestUser, path = 'http://localhost/', authError: unknown = null) {
	return {
		url: new URL(path),
		locals: {
			supabase: {
				auth: { getUser: async () => ({ data: { user }, error: authError }) }
			} as unknown as SupabaseClient
		}
	} as unknown as Parameters<typeof load>[0];
}

/** Kör startsidans serverladdare med den angivna sessionen. */
async function runLoad(user: TestUser, path?: string, authError: unknown = null): Promise<HomeData> {
	return (await load(eventFor(user, path, authError))) as HomeData;
}

/** Fångar omdirigeringen som laddaren kastar, eller null om den inte kastar. */
async function redirectFor(user: TestUser, path?: string): Promise<{ status: number; location: string } | null> {
	try {
		await runLoad(user, path);
		return null;
	} catch (error) {
		if (!isRedirect(error)) throw error;
		return { status: error.status, location: error.location };
	}
}

const signedIn: TestUser = { id: 'user-1', is_anonymous: false };
const guest: TestUser = { id: 'guest-1', is_anonymous: true };

describe('Startsidan för inloggade', () => {
	it('visar den publika startsidan för den som inte är inloggad', async () => {
		const data = await runLoad(null);
		expect(data.title).toBe('Dagbok och reflektionsverktyg för ditt mående');
	});

	it('visar den publika startsidan även för inloggade', async () => {
		// Beslut 2026-12-27: logotypen och menyvalet Startsidan leder hit även för
		// inloggade. Ersätter omdirigeringen till Min sida från 2026-12-25.
		expect(await redirectFor(signedIn)).toBeNull();
		const data = await runLoad(signedIn);
		expect(data.title).toBe('Dagbok och reflektionsverktyg för ditt mående');
	});

	it('låter gäster utan konto vara kvar på startsidan', async () => {
		// "Skriv först, utan konto" vänder sig till just de här sessionerna.
		expect(await redirectFor(guest)).toBeNull();
		const data = await runLoad(guest);
		expect(data.title).toBe('Dagbok och reflektionsverktyg för ditt mående');
	});

	it('visar den publika startsidan när sessionen har gått ut', async () => {
		// En utgången session ger ingen användare och ett auth-fel. Ingen
		// omdirigering, så ingen loop mellan / och /login.
		const data = await runLoad(null, undefined, { name: 'AuthSessionMissingError', status: 401 });
		expect(data.title).toBe('Dagbok och reflektionsverktyg för ditt mående');
	});

	it('skickar till en sida som själv aldrig skickar tillbaka till /', async () => {
		const { readFileSync } = await import('node:fs');
		const { join } = await import('node:path');
		const dashboard = readFileSync(join(process.cwd(), 'src/routes/dashboard/+page.server.ts'), 'utf8');
		// /dashboard skickar utloggade till inloggningen, aldrig till startsidan.
		expect(dashboard).toContain("redirect(303, '/login?redirect=/dashboard')");
		expect(dashboard).not.toMatch(/redirect\(\d+, '\/'\)/);
	});

	it('behåller legacy-länken till bloggen även för inloggade', async () => {
		// Publika URL:er ska fortsatt gå fram; bara "/" byter beteende.
		let caught: unknown;
		try {
			await runLoad(signedIn, 'http://localhost/?post=angest-pa-natten');
		} catch (error) {
			caught = error;
		}

		expect(isRedirect(caught)).toBe(true);
		if (!isRedirect(caught)) return;
		expect(caught.status).toBe(308);
		expect(caught.location).toBe('/blogg/angest-pa-natten');
	});

	it('rör inga andra publika laddare', async () => {
		// Ingen annan publik route får en inloggad startsida som bieffekt.
		const { readFileSync } = await import('node:fs');
		const { join } = await import('node:path');
		const others = ['blogg/+page.server.ts', 'om-oss/+page.server.ts'];

		for (const relative of others) {
			const path = join(process.cwd(), 'src/routes', relative);
			let source: string;
			try {
				source = readFileSync(path, 'utf8');
			} catch {
				continue;
			}
			expect(source, relative).not.toContain("redirect(302, '/dashboard')");
		}
	});
});
