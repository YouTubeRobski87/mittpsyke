import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHealthConsentRecord, SENSITIVE_CONSENT_HEADER, SENSITIVE_CONSENT_VERSION } from '$lib/consent';
import { GET } from './+server';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_SUPABASE_URL: 'https://example.invalid', PUBLIC_SUPABASE_ANON_KEY: 'synthetic-key' }
}));

const initialConsent = createHealthConsentRecord('2026-11-18T10:00:00Z');
const renewedConsent = createHealthConsentRecord('2026-11-18T11:00:00Z');
const users = ['account-a', 'account-b'];
const diary = users.flatMap((id, index) =>
	[1, 8, 15].map((day) => ({
		id: `${id}-${day}`,
		user_id: id,
		created_at: `2026-11-${String(day).padStart(2, '0')}T12:00:00Z`,
		mood: 5 + index,
		text: 'Läste en bok om sömn och skrev om hur jag sov i natt.',
		tags: null
	}))
);

function call(token = users[0], query = '', extraHeaders: Record<string, string> = {}) {
	const url = new URL(`https://mittpsyke.invalid/api/diary/insights?period=30${query}`);
	const request = new Request(url, {
		headers: {
			Authorization: `Bearer ${token}`,
			[SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION,
			...extraHeaders
		}
	});
	return GET({ request, url } as Parameters<typeof GET>[0]);
}

let consent: typeof initialConsent | null;
let authAvailable: boolean;
let diaryReads: string[];
let afterDiaryRead: () => void | Promise<void>;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2026-11-18T12:00:00Z'));
	consent = initialConsent;
	authAvailable = true;
	diaryReads = [];
	afterDiaryRead = () => {};
	vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		const id = new Headers(init?.headers).get('authorization')?.replace(/^Bearer /i, '');
		if (!id || !users.includes(id)) throw new Error('Unexpected synthetic token');
		if (url.pathname === '/auth/v1/user') {
			if (!authAvailable) return Response.json({ msg: 'Auth unavailable' }, { status: 503 });
			return Response.json({ id, user_metadata: { health_data_processing_consent: consent } });
		}
		if (url.pathname !== '/rest/v1/diary') throw new Error('Unexpected synthetic request');
		const scopedId = url.searchParams.get('user_id')?.slice(3);
		diaryReads.push(scopedId ?? '');
		const rows = diary.filter((row) => row.user_id === scopedId);
		await afterDiaryRead();
		return Response.json(rows, { headers: { 'Content-Range': `0-${rows.length - 1}/${rows.length}` } });
	});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('Aktuellt hälsosamtycke i Återblick', () => {
	it('returnerar enbart den autentiserade användarens analys med giltigt samtycke', async () => {
		for (const [id, otherId] of [users, [...users].reverse()]) {
			const response = await call(id, `&user_id=${otherId}`);
			expect(response.status).toBe(200);
			const payload = await response.text();
			expect(JSON.parse(payload)).toHaveProperty('analysis');
			expect(payload).toContain(`${id}-`);
			expect(payload).not.toContain(`${otherId}-`);
		}
		expect(diaryReads).toEqual(users);
	});

	it('avvisar den gamla headern efter återkallelse i en annan flik, trots samma token', async () => {
		expect((await call()).status).toBe(200);
		consent = null;
		const response = await call();
		expect(response.status).toBe(403);
		expect(await response.json()).not.toHaveProperty('analysis');
		expect(diaryReads).toEqual([users[0]]);
	});

	it('stoppar ett pågående svar när samtycket återkallas', async () => {
		afterDiaryRead = () => { consent = null; };
		const response = await call();
		expect(response.status).toBe(403);
		expect(await response.json()).not.toHaveProperty('analysis');
		expect(diaryReads).toEqual([users[0]]);
	});

	it('släpper inte en pågående analys efter återkallelse följd av förnyat samtycke', async () => {
		afterDiaryRead = async () => {
			afterDiaryRead = () => {};
			consent = null;
			expect((await call()).status).toBe(403);
			consent = renewedConsent;
		};
		const previousRequest = await call();
		expect(previousRequest.status).toBe(403);
		expect(await previousRequest.json()).not.toHaveProperty('analysis');
		expect(diaryReads).toEqual([users[0]]);
		expect((await call()).status).toBe(200);
	});

	it('tillåter en ny begäran efter ett förnyat samtycke', async () => {
		consent = null;
		expect((await call()).status).toBe(403);
		consent = renewedConsent;
		expect((await call()).status).toBe(200);
		expect(diaryReads).toEqual([users[0]]);
	});

	it('tillåter ingen HTTP-cache och avvisar villkorlig omläsning efter återkallelse', async () => {
		const first = await call();
		expect(first.status).toBe(200);
		expect(first.headers.get('Cache-Control')).toBe('private, no-store');
		consent = null;
		const response = await call(users[0], '', { 'If-None-Match': '*' });
		expect(response.status).toBe(403);
		expect(response.headers.get('Cache-Control')).toBe('private, no-store');
		expect(await response.json()).not.toHaveProperty('analysis');
	});

	it.each(['före läsning', 'före utlämning'])('stänger vid Auth-fel %s', async (stage) => {
		if (stage === 'före läsning') authAvailable = false;
		else afterDiaryRead = () => { authAvailable = false; };
		const response = await call();
		expect(response.ok).toBe(false);
		expect(await response.json()).not.toHaveProperty('analysis');
		expect(diaryReads).toHaveLength(stage === 'före läsning' ? 0 : 1);
	});
});
