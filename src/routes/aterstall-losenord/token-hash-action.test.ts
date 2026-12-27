import { describe, expect, it, vi } from 'vitest';
import { actions, load } from './+page.server';
import { checkNewPassword, readRecoveryTokenHash, verifyErrorState } from '$lib/password-recovery';
import { isPrivateLocation, shouldLoadPageTracker } from '$lib/analytics-boundary';
import { readFileSync } from 'node:fs';

// Syntetiska värden. Ingen riktig token, inget riktigt konto.
const TOKEN = 'a'.repeat(56);
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

type AuthError = { code: string } | null;

function makeEvent(opts: {
	tokenHash?: string | null;
	password?: string;
	password2?: string;
	verifyError?: AuthError;
	updateError?: AuthError;
	verifiedCookie?: string;
	sessionUserId?: string | null;
	signOutError?: { code: string } | null;
	verifyStatus?: number;
	ip?: string;
	sessionMethod?: string;
	sessionAgeSeconds?: number;
}) {
	const form = new FormData();
	if (opts.tokenHash !== null) form.set('token_hash', opts.tokenHash ?? TOKEN);
	form.set('password', opts.password ?? 'ett-langt-losenord');
	form.set('password2', opts.password2 ?? opts.password ?? 'ett-langt-losenord');
	const jar = new Map<string, string>(opts.verifiedCookie ? [['mittpsyke_recovery_verified', opts.verifiedCookie], ['sb-test-auth-token', 'x']] : [['sb-test-auth-token', 'x']]);
	const verifyOtp = vi.fn(async () => ({
		data: opts.verifyError ? {} : { user: { id: USER_A } },
		error: opts.verifyError ? { ...opts.verifyError, status: opts.verifyStatus ?? 403 } : null
	}));
	const getUser = vi.fn(async () => ({ data: { user: opts.sessionUserId ? { id: opts.sessionUserId } : null }, error: null }));
	const iat = Math.floor(Date.now() / 1000) - (opts.sessionAgeSeconds ?? 30);
	const claims = Buffer.from(JSON.stringify({ sub: opts.sessionUserId, amr: [{ method: opts.sessionMethod ?? 'otp', timestamp: iat }] })).toString('base64url');
	const getSession = vi.fn(async () => ({ data: { session: opts.sessionUserId ? { access_token: `e30.${claims}.sig` } : null }, error: null }));
	const signOut = vi.fn(async () => ({ error: opts.signOutError ?? null }));
	const updateUser = vi.fn(async () => ({ data: {}, error: opts.updateError ?? null }));
	const event = {
		request: new Request('https://mittpsyke.se/aterstall-losenord?/reset', { method: 'POST', body: form }),
		locals: { supabase: { auth: { verifyOtp, updateUser, signOut, getUser, getSession } } },
		getClientAddress: () => opts.ip ?? `10.0.0.${Math.floor(Math.random() * 250)}`,
		cookies: {
			getAll: () => [...jar.keys()].map((name) => ({ name, value: jar.get(name) ?? '' })),
			get: (name: string) => jar.get(name),
			set: (name: string, value: string) => void jar.set(name, value),
			delete: (name: string) => void jar.delete(name)
		}
	};
	return { event, verifyOtp, updateUser, signOut, jar };
}

async function run(opts: Parameters<typeof makeEvent>[0]) {
	const ctx = makeEvent(opts);
	const result = (await actions.reset(ctx.event as never)) as unknown;
	const value = (result && typeof result === 'object' && 'data' in result ? (result as { data: unknown }).data : result) as {
		phase: string;
		message: string | null;
	};
	return { ...ctx, value };
}

describe('token_hash-länk: hjälpfunktioner', () => {
	it('läser token_hash bara för type=recovery och giltigt format', () => {
		expect(readRecoveryTokenHash(`https://mittpsyke.se/aterstall-losenord?token_hash=${TOKEN}&type=recovery`)).toBe(TOKEN);
		expect(readRecoveryTokenHash(`https://mittpsyke.se/aterstall-losenord?token_hash=${TOKEN}&type=signup`)).toBeNull();
		expect(readRecoveryTokenHash('https://mittpsyke.se/aterstall-losenord?token_hash=<script>&type=recovery')).toBeNull();
	});

	it('kontrollerar längd och bekräftelse', () => {
		expect(checkNewPassword('kort', 'kort')).toBe('too_short');
		expect(checkNewPassword('ett-langt-losenord', 'annat')).toBe('mismatch');
		expect(checkNewPassword('å'.repeat(40), 'å'.repeat(40))).toBe('too_long');
		expect(checkNewPassword('ett-langt-losenord', 'ett-langt-losenord')).toBeNull();
	});

	it('skiljer utgången länk från annan felkod', () => {
		expect(verifyErrorState('otp_expired')).toBe('expired');
		expect(verifyErrorState('bad_jwt')).toBe('unusable');
		expect(verifyErrorState(undefined)).toBe('unusable');
	});

	it('load lämnar token_hash till sidan så att formuläret renderas utan JavaScript', () => {
		const url = new URL(`https://mittpsyke.se/aterstall-losenord?token_hash=${TOKEN}&type=recovery`);
		expect(load({ url } as never)).toEqual({ tokenHash: TOKEN });
		expect(load({ url: new URL('https://mittpsyke.se/aterstall-losenord?code=abc') } as never)).toEqual({ tokenHash: null });
	});
});

describe('token_hash-länk: serveråtgärden', () => {
	it('giltig länk: verifierar, sparar lösenordet och visar klart', async () => {
		const { value, verifyOtp, updateUser, signOut, jar } = await run({});
		expect(verifyOtp).toHaveBeenCalledWith({ token_hash: TOKEN, type: 'recovery' });
		expect(updateUser).toHaveBeenCalledWith({ password: 'ett-langt-losenord' });
		expect(value.phase).toBe('success');
		expect(jar.has('mittpsyke_recovery_verified')).toBe(false);
		// Supabase Auth avslutar inte andra sessioner vid lösenordsbyte; det gör sidan.
		expect(signOut).toHaveBeenCalledWith({ scope: 'global' });
	});

	it('för kort lösenord förbrukar inte token och lämnar tillbaka den till formuläret', async () => {
		const { value, verifyOtp } = await run({ password: 'kort' });
		expect(verifyOtp).not.toHaveBeenCalled();
		expect(value.phase).toBe('form');
		// Utan JavaScript saknar adressen token efter ett misslyckat försök.
		expect((value as { tokenHash?: string }).tokenHash).toBe(TOKEN);
	});

	it('utgången länk ger läget utgången', async () => {
		const { value, updateUser } = await run({ verifyError: { code: 'otp_expired' } });
		expect(value.phase).toBe('expired');
		expect(updateUser).not.toHaveBeenCalled();
	});

	it('använd eller ogiltig länk ger läget kan inte användas', async () => {
		expect((await run({ verifyError: { code: 'invalid_credentials' } })).value.phase).toBe('unusable');
		expect((await run({ tokenHash: 'inte-en-token' })).value.phase).toBe('unusable');
		expect((await run({ tokenHash: null })).value.phase).toBe('unusable');
	});

	it('avvisat lösenord efter verifiering: nytt försök sparar utan ny verifiering', async () => {
		const first = await run({ updateError: { code: 'weak_password' } });
		expect(first.value.phase).toBe('form');
		expect(first.jar.get('mittpsyke_recovery_verified')).toBe(USER_A);

		const second = await run({ verifiedCookie: USER_A, sessionUserId: USER_A, tokenHash: null });
		expect(second.verifyOtp).not.toHaveBeenCalled();
		expect(second.updateUser).toHaveBeenCalled();
		expect(second.value.phase).toBe('success');
	});

	it('avslutar inga sessioner när lösenordet inte sparades', async () => {
		const { signOut } = await run({ updateError: { code: 'weak_password' } });
		expect(signOut).not.toHaveBeenCalled();
	});

	it('krav på nuvarande lösenord ger ett begripligt fel, inte klart', async () => {
		const { value } = await run({ updateError: { code: 'current_password_required' } });
		expect(value.phase).toBe('form');
		expect(value.message).toMatch(/Kunde inte spara/);
	});
});

describe('token_hash-länk: integritet', () => {
	const page = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');

	it('återställningssidan räknas alltid som privat för statistik', () => {
		expect(shouldLoadPageTracker('/aterstall-losenord')).toBe(false);
		expect(isPrivateLocation(new URL(`https://mittpsyke.se/aterstall-losenord?token_hash=${TOKEN}&type=recovery`))).toBe(true);
		expect(isPrivateLocation(new URL('https://mittpsyke.se/aterstall-losenord?code=abc'))).toBe(true);
	});

	it('tar bort token ur adressen när sidan laddas', () => {
		expect(page).toContain("clean.searchParams.delete('token_hash')");
		expect(page).toMatch(/replaceState\(clean\.pathname/);
	});

	it('skickar token i formulärets kropp och inte i formulärets adress', () => {
		expect(page).toContain('action="?/reset"');
		expect(page).toContain('<input type="hidden" name="token_hash" value={tokenHash} />');
	});

	it('avslutar alla sessioner även i det äldre PKCE-flödet', () => {
		expect(page).toContain("supabase.auth.signOut({ scope: 'global' })");
	});
});

describe('token_hash-länk: granskningsfynd i #295', () => {
	it('B1: kakan byter aldrig lösenord på ett annat konto som loggat in i samma webbläsare', async () => {
		const { value, verifyOtp, updateUser, jar } = await run({ verifiedCookie: USER_A, sessionUserId: USER_B, tokenHash: null });
		expect(updateUser).not.toHaveBeenCalled();
		expect(verifyOtp).not.toHaveBeenCalled();
		expect(value.phase).toBe('unusable');
		expect(jar.has('mittpsyke_recovery_verified')).toBe(false);
	});

	it('B1: med kakan för ett annat konto verifieras den nya länken i stället', async () => {
		const { value, verifyOtp, updateUser } = await run({ verifiedCookie: USER_A, sessionUserId: USER_B });
		expect(verifyOtp).toHaveBeenCalledWith({ token_hash: TOKEN, type: 'recovery' });
		expect(updateUser).toHaveBeenCalled();
		expect(value.phase).toBe('success');
	});

	it('S1: kvarglömd kaka utan session låser inte en ny giltig länk', async () => {
		const { value, verifyOtp } = await run({ verifiedCookie: USER_A, sessionUserId: null });
		expect(verifyOtp).toHaveBeenCalled();
		expect(value.phase).toBe('success');
	});

	it('S1: saknad session vid sparande ger läget kan inte användas', async () => {
		const { AuthSessionMissingError } = await import('@supabase/supabase-js');
		const ctx = makeEvent({});
		ctx.updateUser.mockResolvedValueOnce({ data: {}, error: new AuthSessionMissingError() as never });
		const result = (await actions.reset(ctx.event as never)) as { data: { phase: string } };
		expect(result.data.phase).toBe('unusable');
	});

	it('S2: misslyckad utloggning visar inte att alla enheter loggats ut och tar bort sessionskakorna', async () => {
		const { value, jar } = await run({ signOutError: { code: 'unexpected_failure' } });
		expect(value.phase).toBe('success');
		expect((value as { signedOutEverywhere?: boolean }).signedOutEverywhere).toBe(false);
		expect(jar.has('sb-test-auth-token')).toBe(false);
	});

	it('S4: Supabase hastighetsgräns visas som försök igen och token behålls', async () => {
		const { value } = await run({ verifyError: { code: 'over_request_rate_limit' }, verifyStatus: 429 });
		expect(value.phase).toBe('form');
		expect(value.message).toMatch(/För många försök/);
		expect((value as { tokenHash?: string }).tokenHash).toBe(TOKEN);
	});

	it('S4: egen gräns per klientadress stoppar skript med påhittade token', async () => {
		const ip = '203.0.113.7';
		let last = '';
		for (let i = 0; i < 12; i++) last = (await run({ ip, verifyError: { code: 'otp_expired' } })).value.message ?? '';
		expect(last).toMatch(/För många försök/);
	});

	it('same_password förklaras som nuvarande lösenord', async () => {
		const { value } = await run({ updateError: { code: 'same_password' } });
		expect(value.message).toBe('Välj ett annat lösenord än ditt nuvarande.');
	});
});

describe('token_hash-länk: vanlig inloggning ger ingen återställningsbehörighet', () => {
	it('en lösenordssession med egen kaka kan inte spara utan token', async () => {
		const { value, updateUser } = await run({ verifiedCookie: USER_B, sessionUserId: USER_B, sessionMethod: 'password', tokenHash: null });
		expect(updateUser).not.toHaveBeenCalled();
		expect(value.phase).toBe('unusable');
	});

	it('en gammal återställningssession räknas inte', async () => {
		const { updateUser } = await run({ verifiedCookie: USER_A, sessionUserId: USER_A, sessionAgeSeconds: 3600, tokenHash: null });
		expect(updateUser).not.toHaveBeenCalled();
	});

	it('en Google-session räknas inte', async () => {
		const { updateUser } = await run({ verifiedCookie: USER_A, sessionUserId: USER_A, sessionMethod: 'oauth', tokenHash: null });
		expect(updateUser).not.toHaveBeenCalled();
	});
});
