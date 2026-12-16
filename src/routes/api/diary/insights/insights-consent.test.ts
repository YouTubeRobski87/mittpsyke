import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHealthConsentRecord, SENSITIVE_CONSENT_HEADER, SENSITIVE_CONSENT_VERSION } from '$lib/consent';
import { GET, PUT } from './+server';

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

describe('Temaval är personliga och separata från analysen', () => {
	it('isolerar två konton, bevarar namn och rensar igenkänning vid avvisning', async () => {
		const stored = new Map<string, object>();
		const rows = [1, 2, 9, 10, 3, 4, 5, 6, 7, 8, 11].map((day, i) => ({
			id: String(day), created_at: new Date(Date.UTC(2026, 10, day, 12)).toISOString(),
			text: i < 4 ? 'Promenad.' : 'Vanlig dag hemma.', mood: i < 4 ? 8 : 4, tags: []
		}));
		vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
			const token = new Headers(init?.headers).get('authorization')?.slice(7);
			const id = token === 'renewed-session-a' ? users[0] : token;
			if (!id || !users.includes(id)) throw new Error('Unknown token');
			if (new URL(String(input)).pathname === '/auth/v1/user') {
				if (init?.method === 'PUT') stored.set(id, JSON.parse(String(init.body)).data);
				return Response.json({ id, user_metadata: { health_data_processing_consent: consent, ...stored.get(id) } });
			}
			return Response.json(rows, { headers: { 'Content-Range': `0-${rows.length - 1}/${rows.length}` } });
		});
		const write = async (action: string, accountId = users[0], id = 'Motion') => {
			const request = new Request('https://mittpsyke.invalid/api/diary/insights', {
				method: 'PUT',
				headers: { Authorization: 'Bearer account-a', [SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION },
				body: JSON.stringify({ accountId, id, action, label: 'Promenader' })
			});
			const response = await PUT({ request } as Parameters<typeof PUT>[0]);
			expect(response.headers.get('cache-control')).toBe('private, no-store');
			return response.status;
		};
		const read = async (token = users[0]) => (await call(token)).json();
		const before = await read();
		expect(await write('recognize', users[1])).toBe(401);
		expect(await write('recognize', users[0], 'okänt')).toBe(400);
		expect(stored.size).toBe(0);
		expect(await write('recognize')).toBe(200);
		expect(await write('recognize')).toBe(200);
		expect(stored.get(users[0])).toEqual({ progress_theme_overrides: { Motion: { lighterDaysRecognized: true } } });
		expect(await read(users[1])).toEqual(before);
		const after = await read('renewed-session-a');
		const theme = after.lighterDays.helpfulPatterns.themes[0];
		expect(theme.recognized).toBe(true);
		delete theme.recognized;
		expect(after).toEqual(before);
		expect(await write('undo')).toBe(200);
		expect(await read()).toEqual(before);
		await write('recognize');
		await write('rename');
		expect((await read()).lighterDays.helpfulPatterns.themes[0]).toMatchObject({ label: 'Promenader', recognized: true });
		await write('hide');
		expect(await write('recognize')).toBe(409);
		expect((await read()).lighterDays.helpfulPatterns.themes).toEqual([]);
		await write('restore');
		expect((await read()).lighterDays.helpfulPatterns.themes[0].recognized).toBeUndefined();
		await write('recognize');
		rows.splice(0, 3);
		expect((await read()).lighterDays.helpfulPatterns.themes).toEqual([]);
		consent = null;
		expect(await write('undo')).toBe(403);
	});
});

it('bevarar två samtidiga temaval från olika sessioner och övriga metadata i samma serverprocess', async () => {
	const metadata = {
		health_data_processing_consent: initialConsent,
		preference: { language: 'sv' },
		progress_theme_overrides: { Motion: { label: 'Promenader' } }
	};
	const writes: string[] = [];
	const reads = new Set<string>();
	let bothRead!: () => void;
	const barrier = new Promise<void>(resolve => { bothRead = resolve; });
	vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
		const token = new Headers(init?.headers).get('authorization');
		if (!token || !['Bearer session-1', 'Bearer session-2'].includes(token) ||
			new URL(String(input)).pathname !== '/auth/v1/user') throw new Error('Unexpected request');
		if (init?.method === 'PUT') {
			const patch = JSON.parse(String(init.body)).data;
			expect(Object.keys(patch)).toEqual(['progress_theme_overrides']);
			writes.push(token);
			Object.assign(metadata, patch);
		}
		// De första läsningarna ser exakt samma utgångsläge.
		const snapshot = Response.json({ id: users[0], user_metadata: metadata });
		if (init?.method !== 'PUT' && !reads.has(token)) {
			reads.add(token);
			if (reads.size === 2) bothRead();
			await barrier;
		}
		return snapshot;
	});
	const save = (session: string, id: string) => {
		const request = new Request('https://mittpsyke.invalid/api/diary/insights', {
			method: 'PUT',
			headers: { Authorization: `Bearer ${session}`, [SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION },
			body: JSON.stringify({ accountId: users[0], id, action: 'recognize' })
		});
		return PUT({ request } as Parameters<typeof PUT>[0]);
	};
	const responses = await Promise.all([save('session-1', 'Motion'), save('session-2', 'Sömn')]);
	expect(responses.map(response => response.status)).toEqual([200, 200]);
	expect(writes.sort()).toEqual(['Bearer session-1', 'Bearer session-2']);
	expect(metadata).toEqual({
		health_data_processing_consent: initialConsent,
		preference: { language: 'sv' },
		progress_theme_overrides: {
			Motion: { label: 'Promenader', lighterDaysRecognized: true },
			Sömn: { lighterDaysRecognized: true }
		}
	});
});
