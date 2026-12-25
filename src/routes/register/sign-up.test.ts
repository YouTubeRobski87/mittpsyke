import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { actions } from './+page.server';
import { load as layoutLoad } from '../+layout.server';
import { SIGN_UP_COMPLETED_COOKIE } from '$lib/sign-up-event';

function registrationRequest() {
	return new Request('http://localhost/register', {
		method: 'POST',
		body: new URLSearchParams({ email: 'test@example.com', password: 'safe-password' })
	});
}

function registrationEvent(
	options: {
		signUpError?: Error | null;
		identities?: unknown[];
		signInError?: Error | null;
		search?: string;
		session?: object | null;
	} = {}
) {
	const cookies = { set: vi.fn() };
	const signInWithPassword = vi.fn().mockResolvedValue({ error: options.signInError ?? null });

	return {
		request: registrationRequest(),
		// Formuläret postar till aktuell URL, så en ?redirect= från /login
		// finns i url även för POST-anropet.
		url: new URL(`http://localhost/register${options.search ?? ''}`),
		locals: {
			supabase: {
				auth: {
					signUp: vi.fn().mockResolvedValue({
						data: {
							user: { identities: options.identities ?? [{ provider: 'email' }] },
							session: options.session === undefined ? {} : options.session
						},
						error: options.signUpError ?? null
					}),
					signInWithPassword
				}
			}
		},
		cookies,
		signInWithPassword
	};
}

// SvelteKits genererade LayoutServerLoad tillåter void, eftersom en load får
// returnera ingenting alls (MaybeWithVoid i .svelte-kit/types). Det är
// annotationen - inte den returnerade objektliteralen - som bestämmer typen, så
// resultatet är `void | <data>` även när rotlayouten alltid returnerar ett
// objekt. Avgränsningen görs därför mot det verkliga värdet i stället för med en
// cast: skulle loadern sluta returnera data är det ett riktigt fel, och då ska
// testet falla här i stället för att tystas av typsystemet.
type LayoutServerResult = Awaited<ReturnType<typeof layoutLoad>>;

function assertLoadReturnedData(
	result: LayoutServerResult
): asserts result is Exclude<LayoutServerResult, void> {
	expect(result).toBeDefined();
}

describe('när e-postadressen måste bekräftas', () => {
	it('säger åt besökaren att öppna mejlet i stället för att skicka tyst till inloggningen', async () => {
		const event = registrationEvent({ session: null });

		await expect(actions.default(event as never)).resolves.toEqual({ confirmEmail: true });
		expect(event.signInWithPassword).not.toHaveBeenCalled();
		const page = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');
		expect(page).toContain('form?.confirmEmail');
	});

	it('svarar likadant när adressen redan har ett konto', async () => {
		const event = registrationEvent({ session: null, identities: [] });

		await expect(actions.default(event as never)).resolves.toEqual({ confirmEmail: true });
	});

	it('låter länken i mejlet leda till inloggningens återvändsadress', async () => {
		const event = registrationEvent({ session: null });

		await actions.default(event as never);

		expect(event.locals.supabase.auth.signUp).toHaveBeenCalledWith({
			email: 'test@example.com',
			password: 'safe-password',
			options: { emailRedirectTo: 'http://localhost/auth/callback' }
		});
	});
});

describe('GA4 sign_up efter registrering', () => {
	it('lyckad ny e-postregistrering markerar exakt ett sign_up-event för nästa sidladdning', async () => {
		const event = registrationEvent();

		await expect(actions.default(event as never)).rejects.toMatchObject({
			status: 303,
			location: '/dashboard/kvallsstugan'
		});

		expect(event.cookies.set).toHaveBeenCalledTimes(1);
		expect(event.cookies.set).toHaveBeenCalledWith(
			SIGN_UP_COMPLETED_COOKIE,
			'1',
			expect.objectContaining({ httpOnly: true, maxAge: 60 })
		);
		expect(event.signInWithPassword).toHaveBeenCalledTimes(1);
	});

	it('misslyckad registrering markerar inget sign_up-event', async () => {
		const event = registrationEvent({ signUpError: new Error('Registreringen misslyckades.') });

		const result = await actions.default(event as never);

		expect(result).toMatchObject({ status: 400 });
		expect(event.cookies.set).not.toHaveBeenCalled();
		expect(event.signInWithPassword).not.toHaveBeenCalled();
	});

	it('ett maskerat svar för ett befintligt konto markerar inget sign_up-event', async () => {
		const event = registrationEvent({ identities: [] });

		await expect(actions.default(event as never)).rejects.toMatchObject({ status: 303 });

		expect(event.cookies.set).not.toHaveBeenCalled();
	});

	// Startsidans Kvällstugan-CTA går till /login?redirect=/dashboard/kvallsstugan.
	// Den som saknar konto och väljer "Registrera dig" hamnade tidigare på
	// /dashboard, eftersom registreringen alltid skickade dit.
	it('för registreringen vidare till målet som följde med från inloggningen', async () => {
		const event = registrationEvent({ search: '?redirect=%2Fdashboard%2Fkvallsstugan' });

		await expect(actions.default(event as never)).rejects.toMatchObject({
			status: 303,
			location: '/dashboard/kvallsstugan'
		});
	});

	it('följer aldrig ett externt redirect-mål efter registreringen', async () => {
		for (const search of ['?redirect=https%3A%2F%2Fevil.tld', '?redirect=%2F%2Fevil.tld']) {
			await expect(actions.default(registrationEvent({ search }) as never)).rejects.toMatchObject({
				status: 303,
				location: '/dashboard/kvallsstugan'
			});
		}
	});

	it('behåller målet när kontot skapas men den automatiska inloggningen misslyckas', async () => {
		const event = registrationEvent({
			search: '?redirect=%2Fdashboard%2Fkvallsstugan',
			signInError: new Error('Kunde inte logga in.')
		});

		await expect(actions.default(event as never)).rejects.toMatchObject({
			status: 303,
			location: '/login?redirect=%2Fdashboard%2Fkvallsstugan'
		});
	});

	it('för målet mellan inloggning och registrering åt båda hållen', () => {
		const loginPage = readFileSync(new URL('../login/+page.svelte', import.meta.url), 'utf8');
		const registerPage = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');

		expect(loginPage).toContain("withSafeRedirect('/register', page.url.searchParams.get('redirect'))");
		expect(loginPage).toContain('<a href={registerHref} class="underline">Registrera dig</a>');
		expect(registerPage).toContain("withSafeRedirect('/login', page.url.searchParams.get('redirect'))");
		expect(registerPage).toContain('<a href={loginHref} class="underline">Logga in</a>');
	});

	it('ett besök på /register skickar inte sign_up', () => {
		const registerPage = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');

		expect(registerPage).not.toContain('trackSignUp(');
		expect(registerPage).not.toContain("'sign_up'");
	});

	it('layouten konsumerar markören före den skickar den till klienten', async () => {
		const cookieValues = new Map([[SIGN_UP_COMPLETED_COOKIE, '1']]);
		const cookies = {
			get: (name: string) => cookieValues.get(name),
			delete: vi.fn((name: string) => cookieValues.delete(name))
		};
		const locals = {
			supabase: { auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) } }
		};

		const first = await layoutLoad({ locals, cookies } as never);
		const second = await layoutLoad({ locals, cookies } as never);

		assertLoadReturnedData(first);
		assertLoadReturnedData(second);

		expect(first.signUpCompleted).toBe(true);
		expect(second.signUpCompleted).toBe(false);
		expect(cookies.delete).toHaveBeenCalledTimes(1);
	});

	it('klienten använder en befintlig GA4-helper och kan bara skicka en gång', () => {
		const layout = readFileSync(new URL('../+layout.svelte', import.meta.url), 'utf8');
		const eventHelper = readFileSync(new URL('../../lib/analytics.ts', import.meta.url), 'utf8');
		expect(eventHelper).toContain("trackEvent('sign_up')");
		expect(layout).toMatch(
			/\$effect\(\(\)\s*=>\s*\{\s*if\s*\(!browser\s*\|\|\s*!data\?\.signUpCompleted\s*\|\|\s*signUpTracked\)\s*return;\s*signUpTracked\s*=\s*true;\s*trackSignUp\(\);\s*(?:\/\/[^\n]*\n\s*)*trackRampifyConversion\('signup'\);\s*\}\);/
		);
		// Samma serverbekräftade markör ger Rampifys signup-konvertering, en gång.
		expect(layout.match(/trackRampifyConversion\(/g)).toHaveLength(1);
		expect(layout.match(/trackSignUp\(\)/g)).toHaveLength(1);
	});
});
