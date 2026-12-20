import { beforeEach, expect, it, vi } from 'vitest';
import { createHealthConsentRecord, SENSITIVE_CONSENT_HEADER, SENSITIVE_CONSENT_VERSION } from '$lib/consent';
import { GET, POST, PATCH, DELETE } from './+server';

const tokenClient = vi.hoisted(() => vi.fn());
vi.mock('$lib/server/supabase-admin', () => ({ createTokenClient: tokenClient }));

const identity = {
	summary_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
	generated_at: '2026-12-01T10:00:00Z',
	first_date: '2026-11-03',
	last_date: '2026-11-04'
};
const answer = { ...identity, content: 'Testtext' };
const query = {
	select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
	insert: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(), delete: vi.fn().mockReturnThis(),
	range: vi.fn(), single: vi.fn(), maybeSingle: vi.fn()
};
const getUser = vi.fn();
const from = vi.fn(() => query);
const user = { id: 'owner', user_metadata: { health_data_processing_consent: createHealthConsentRecord() } };

beforeEach(() => {
	vi.clearAllMocks();
	getUser.mockResolvedValue({ data: { user } });
	tokenClient.mockReturnValue({ auth: { getUser }, from });
});

async function call(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', body?: unknown, token = 'token', consent = true) {
	const url = new URL('https://example.test/api/diary/insights/reflections');
	const request = new Request(url, {
		method, body: JSON.stringify(body),
		headers: { authorization: 'Bearer ' + token, [SENSITIVE_CONSENT_HEADER]: consent ? SENSITIVE_CONSENT_VERSION : '' }
	});
	const response = await ({ GET, POST, PATCH, DELETE })[method]({ request, url } as Parameters<typeof GET>[0]);
	expect(response.headers.get('cache-control')).toBe('private, no-store');
	return response;
}

it.each(['GET', 'POST', 'PATCH', 'DELETE'] as const)('skyddar %s även efter återkallelse', async method => {
	expect((await call(method, undefined, '')).status).toBe(401);
	expect((await call(method, undefined, 'token', false)).status).toBe(403);
	getUser.mockResolvedValueOnce({ data: { user: { ...user, is_anonymous: true } } });
	expect((await call(method)).status).toBe(401);
	getUser.mockResolvedValueOnce({ data: { user: { id: user.id } } });
	expect((await call(method)).status).toBe(403);
	expect(from).not.toHaveBeenCalled();
});

it('skriver enbart i egen tabell med verifierad ägare och ersätter inte tidigare svar', async () => {
	query.single.mockResolvedValueOnce({ data: answer }).mockResolvedValueOnce({ error: { code: '23505' } });
	expect((await call('POST', answer)).status).toBe(201);
	expect(tokenClient).toHaveBeenCalledWith('token');
	expect(from).toHaveBeenCalledWith('period_summary_reflections');
	expect(query.insert).toHaveBeenCalledWith({ ...answer, user_id: user.id });
	expect((await call('POST', answer)).status).toBe(409);
});

it('avvisar ägarbyte, AI-innehåll, tom text och för långa svar', async () => {
	for (const extra of [{ user_id: 'other' }, { question: 'Fråga' }, { content: ' ' }, { content: 'x'.repeat(5001) }]) {
		expect((await call('POST', { ...answer, ...extra })).status).toBe(400);
	}
	expect((await call('PATCH', answer)).status).toBe(400);
	expect(query.insert).not.toHaveBeenCalled();
	expect(query.update).not.toHaveBeenCalled();
});

it('sparar endast avgränsat sammanhang efter ett aktivt val', async () => {
	const fields = { ai_summary: 'En återblick', ai_question: 'En fråga?' };
	for (const context of [fields, { ...fields, save: false }, { ...fields, save: true, entries: [] }]) {
		expect((await call('POST', { ...answer, context })).status).toBe(400);
	}
	expect(query.insert).not.toHaveBeenCalled();
	query.single.mockResolvedValueOnce({ data: { ...answer, ...fields } });
	expect((await call('POST', { ...answer, context: { save: true, ...fields } })).status).toBe(201);
	expect(query.insert).toHaveBeenCalledWith({ ...answer, ...fields, user_id: user.id });
});

it('skiljer redigering från radering av eget sammanhang', async () => {
	const id = { summary_id: identity.summary_id };
	query.maybeSingle.mockResolvedValue({ data: answer });
	expect((await call('PATCH', { ...id, content: 'Svar', remove_context: true })).status).toBe(400);
	expect((await call('PATCH', { ...id, content: 'Svar' })).status).toBe(200);
	expect(query.update).toHaveBeenLastCalledWith({ content: 'Svar' });
	query.eq.mockClear();
	expect((await call('PATCH', { ...id, remove_context: true })).status).toBe(200);
	expect(query.update).toHaveBeenLastCalledWith({ ai_summary: null, ai_question: null });
	expect(query.eq).toHaveBeenCalledWith('user_id', user.id);
	expect(query.eq).toHaveBeenCalledWith('summary_id', identity.summary_id);
});

it('läser bara egna svar och returnerar inga databasfel till klienten', async () => {
	query.range.mockResolvedValueOnce({ data: [answer] }).mockRejectedValueOnce(new Error(answer.content));
	expect(await (await call('GET')).json()).toEqual({ items: [answer], more: false });
	expect(query.eq).toHaveBeenCalledWith('user_id', user.id);
	const error = await call('GET');
	expect(error.status).toBe(503);
	expect(await error.text()).not.toContain(answer.content);
});

it.each(['PATCH', 'DELETE'] as const)('avgränsar %s till rätt konto och återblick', async method => {
	query.maybeSingle.mockResolvedValueOnce({ data: answer }).mockResolvedValueOnce({ data: null });
	const body = { summary_id: identity.summary_id, ...(method === 'PATCH' ? { content: answer.content } : {}) };
	expect((await call(method, body)).status).toBe(200);
	expect(query.eq).toHaveBeenCalledWith('user_id', user.id);
	expect(query.eq).toHaveBeenCalledWith('summary_id', identity.summary_id);
	expect((await call(method, body)).status).toBe(404);
});

it('hämtar högst 50 per sida och avvisar andra sidstorlekar', async () => {
	async function list(search: string) {
		const url = new URL('https://example.test/api/diary/insights/reflections' + search);
		const request = new Request(url, {
			headers: { authorization: 'Bearer token', [SENSITIVE_CONSENT_HEADER]: SENSITIVE_CONSENT_VERSION }
		});
		return GET({ request, url } as Parameters<typeof GET>[0]);
	}
	query.range.mockResolvedValue({ data: [] });
	expect((await list('?offset=0')).status).toBe(200);
	expect(query.range).toHaveBeenLastCalledWith(0, 10);
	expect((await list('?offset=100&limit=50')).status).toBe(200);
	expect(query.range).toHaveBeenLastCalledWith(100, 150);
	query.range.mockClear();
	for (const limit of ['0', '51', '-1', '2.5', 'x']) {
		expect((await list('?offset=0&limit=' + limit)).status).toBe(400);
	}
	expect(query.range).not.toHaveBeenCalled();
});
