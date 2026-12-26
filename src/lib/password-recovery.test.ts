import { describe, expect, it } from 'vitest';
import { classifyRecoveryLink, hasRecoveryCode, initErrorCode, isRecoverySession, readLinkErrorCode } from './password-recovery';

const base = { linkErrorCode: null, initErrorCode: null, codeStillInUrl: false, hasRecoverySession: false };

describe('readLinkErrorCode', () => {
	it('läser error_code ur adressen och ur fragmentet', () => {
		expect(readLinkErrorCode('https://x.se/aterstall-losenord?error=access_denied&error_code=otp_expired')).toBe('otp_expired');
		expect(readLinkErrorCode('https://x.se/aterstall-losenord#error=access_denied&error_code=otp_expired')).toBe('otp_expired');
	});
	it('faller tillbaka på error när error_code saknas', () => {
		expect(readLinkErrorCode('https://x.se/aterstall-losenord?error=access_denied')).toBe('access_denied');
	});
	it('ger null utan fel', () => {
		expect(readLinkErrorCode('https://x.se/aterstall-losenord?code=abc')).toBeNull();
	});
});

describe('hasRecoveryCode', () => {
	it('ser bara på sökparametern code', () => {
		expect(hasRecoveryCode('https://x.se/aterstall-losenord?code=abc')).toBe(true);
		expect(hasRecoveryCode('https://x.se/aterstall-losenord#code=abc')).toBe(false);
	});
});

const token = (claims: object) => `x.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.y`;

describe('initErrorCode', () => {
	it('ger null utan fel och unknown för fel utan kod', () => {
		expect(initErrorCode(null)).toBeNull();
		expect(initErrorCode({})).toBe('unknown');
		expect(initErrorCode({ code: '' })).toBe('unknown');
		expect(initErrorCode({ code: 'flow_state_expired' })).toBe('flow_state_expired');
	});
});

describe('isRecoverySession', () => {
	it('känner igen amr med metoden recovery, som objekt eller sträng', () => {
		expect(isRecoverySession(token({ amr: [{ method: 'recovery', timestamp: 1 }] }))).toBe(true);
		expect(isRecoverySession(token({ amr: ['recovery'] }))).toBe(true);
	});
	it('avvisar vanlig inloggning, saknad amr och trasiga token', () => {
		expect(isRecoverySession(token({ amr: [{ method: 'password', timestamp: 1 }] }))).toBe(false);
		expect(isRecoverySession(token({ sub: 'x' }))).toBe(false);
		expect(isRecoverySession('inte-en-token')).toBe(false);
		expect(isRecoverySession('x.!!!.y')).toBe(false);
		expect(isRecoverySession(null)).toBe(false);
	});
});

describe('classifyRecoveryLink', () => {
	it('visar inte formuläret för en vanlig inloggning utan återställning', () => {
		expect(classifyRecoveryLink({ ...base, hasRecoverySession: false })).toBe('unusable');
	});
	it('ett startfel utan kod räknas som fel, även med återställningssession', () => {
		expect(classifyRecoveryLink({ ...base, initErrorCode: initErrorCode({}), hasRecoverySession: true })).toBe('unusable');
	});
	it('visar formuläret när klienten har växlat koden till en session', () => {
		expect(classifyRecoveryLink({ ...base, hasRecoverySession: true })).toBe('form');
	});
	it('utgången e-postlänk och utgånget flöde visas som utgångna', () => {
		expect(classifyRecoveryLink({ ...base, linkErrorCode: 'otp_expired' })).toBe('expired');
		expect(classifyRecoveryLink({ ...base, initErrorCode: 'flow_state_expired', codeStillInUrl: true })).toBe('expired');
	});
	it('andra fel visas som oanvändbar länk', () => {
		expect(classifyRecoveryLink({ ...base, initErrorCode: 'flow_state_not_found', codeStillInUrl: true })).toBe('unusable');
		expect(classifyRecoveryLink({ ...base, initErrorCode: 'bad_code_verifier', codeStillInUrl: true })).toBe('unusable');
	});
	it('ett fel i länken vinner över en befintlig session', () => {
		expect(classifyRecoveryLink({ ...base, linkErrorCode: 'otp_expired', hasRecoverySession: true })).toBe('expired');
	});
	it('en kod som inte växlades ger inget formulär, även med en tidigare session', () => {
		expect(classifyRecoveryLink({ ...base, codeStillInUrl: true, hasRecoverySession: true })).toBe('unusable');
	});
	it('varken kod eller session ger oanvändbar länk', () => {
		expect(classifyRecoveryLink(base)).toBe('unusable');
	});
});

describe('återställningssidan', () => {
	it('växlar aldrig koden själv (MP-01)', async () => {
		const { readFileSync } = await import('node:fs');
		const page = readFileSync(new URL('../routes/aterstall-losenord/+page.svelte', import.meta.url), 'utf8');
		// Klienten växlar koden vid start; ett andra anrop saknar code verifier.
		expect(page).not.toContain('exchangeCodeForSession');
		expect(page).toContain('supabase.auth.initialize()');
	});
});
