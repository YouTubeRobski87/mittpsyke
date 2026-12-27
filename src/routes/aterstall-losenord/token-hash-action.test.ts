import { describe, expect, it, vi } from 'vitest';
import { actions, load } from './+page.server';
import { checkNewPassword, readRecoveryTokenHash, verifyErrorState } from '$lib/password-recovery';
import { isPrivateLocation, shouldLoadPageTracker } from '$lib/analytics-boundary';
import { readFileSync } from 'node:fs';

// Syntetiska värden. Ingen riktig token, inget riktigt konto.
const TOKEN = 'a'.repeat(56);

type AuthError = { code: string } | null;

function makeEvent(opts: {
	tokenHash?: string | null;
	password?: string;
	password2?: string;
	verifyError?: AuthError;
	updateError?: AuthError;
	verifiedCookie?: boolean;
}) {
	const form = new FormData();
	if (opts.tokenHash !== null) form.set('token_hash', opts.tokenHash ?? TOKEN);
	form.set('password', opts.password ?? 'ett-langt-losenord');
	form.set('password2', opts.password2 ?? opts.password ?? 'ett-langt-losenord');
	const jar = new Map<string, string>(opts.verifiedCookie ? [['mittpsyke_recovery_verified', '1']] : []);
	const verifyOtp = vi.fn(async () => ({ data: {}, error: opts.verifyError ?? null }));
	const signOut = vi.fn(async () => ({ error: null }));
	const updateUser = vi.fn(async () => ({ data: {}, error: opts.updateError ?? null }));
	const event = {
		request: new Request('https://mittpsyke.se/aterstall-losenord?/reset', { method: 'POST', body: form }),
		locals: { supabase: { auth: { verifyOtp, updateUser, signOut } } },
		cookies: {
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
		expect(first.jar.get('mittpsyke_recovery_verified')).toBe('1');

		const second = await run({ verifiedCookie: true });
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
