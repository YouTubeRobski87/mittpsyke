import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SENSITIVE_CONSENT_VERSION } from '$lib/consent';
import { CRISIS_RESPONSE } from '$lib/ai/crisis-responses';
import {
	CHAT_PROTOCOL_HEADER, CHAT_PROTOCOL_VERSION, INITIAL_CHAT_HISTORY_GENERATION,
	INITIAL_CHAT_HISTORY_WRITE_REVISION
} from '$lib/chat/chat-protocol';
import { DELETE, GET, PUT } from './+server';

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), rpc: vi.fn(), env: {} as Record<string, string> }));
vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/supabase-admin', async (importOriginal) => ({
	...await importOriginal<typeof import('$lib/server/supabase-admin')>(),
	createTokenClient: () => ({ auth: { getUser: mocks.getUser } }),
	createServiceClient: () => ({ rpc: mocks.rpc })
}));
vi.mock('$lib/ai/crisis-guard', () => ({
	resolveDeterministicRiskGuard: (text: string) => text.includes('SYNTHETIC-BLOCKED') ? { crisis: true } : null
}));

const safe = { role: 'user', content: 'En vanlig syntetisk tur' };
const blocked = { role: 'user', content: 'SYNTHETIC-BLOCKED' };
const health = {
	accepted: true, type: 'health_data_processing', policy_version: SENSITIVE_CONSENT_VERSION,
	timestamp: '2026-12-01T10:00:00Z'
};
const user = { id: 'owner', user_metadata: { health_data_processing_consent: health } };
const ok = (fields: object = {}) => ({ data: { status: 'ok', ...fields }, error: null });
const nextWriteRevision = '00000000-0000-4000-8000-000000000001';

function sync(messages: unknown[], options: { token?: string; topic?: string; protocol?: string; version?: unknown } = {}) {
	const request = new Request('http://localhost/api/chat/history', {
		method: 'PUT',
		headers: {
			'Content-Type': 'application/json', Authorization: options.token ?? 'Bearer synthetic',
			[CHAT_PROTOCOL_HEADER]: options.protocol ?? CHAT_PROTOCOL_VERSION
		},
		body: JSON.stringify({
			topic: options.topic ?? 'allmant', user_id: 'other', generation: INITIAL_CHAT_HISTORY_GENERATION,
			writeRevision: 'version' in options ? options.version : INITIAL_CHAT_HISTORY_WRITE_REVISION, messages
		})
	});
	return PUT({ request } as Parameters<typeof PUT>[0]);
}

describe('server-side sync of resume history', () => {
	beforeEach(() => {
		vi.resetAllMocks();
		delete mocks.env.CHAT_WRITES_PAUSED;
		mocks.getUser.mockResolvedValue({ data: { user }, error: null });
		mocks.rpc.mockResolvedValue(ok({ revision: '42', writeRevision: nextWriteRevision }));
	});

	it('stores the allowed snapshot using the authenticated owner and ignores client markers', async () => {
		const response = await sync([safe, { ...blocked, crisis: false }, { role: 'assistant', content: CRISIS_RESPONSE }]);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ writeRevision: nextWriteRevision });
		expect(mocks.rpc).toHaveBeenLastCalledWith('chat_history_operation', expect.objectContaining({
			p_operation: 'write', p_user: 'owner', p_topic: 'allmant', p_messages: [safe],
			p_health: health, p_consent_revision: '42', p_generation: INITIAL_CHAT_HISTORY_GENERATION,
			p_write_revision: INITIAL_CHAT_HISTORY_WRITE_REVISION
		}));
	});

	it('does not parse the request body after a failed scope check', async () => {
		const request = new Request('http://localhost/api/chat/history', {
			method: 'PUT', headers: { Authorization: 'Bearer synthetic', [CHAT_PROTOCOL_HEADER]: CHAT_PROTOCOL_VERSION },
			body: 'syntetiskt testunderlag'
		});
		const parse = vi.spyOn(request, 'json');
		mocks.rpc.mockResolvedValue({ data: { status: 'consent' }, error: null });
		expect((await PUT({ request } as Parameters<typeof PUT>[0])).status).toBe(403);
		expect(parse).not.toHaveBeenCalled();
	});

	it('does not overwrite existing history if no reusable text remains', async () => {
		expect((await sync([blocked])).status).toBe(422);
		expect(mocks.rpc).toHaveBeenCalledTimes(1);
	});

	it('fails closed without authentication or current consent', async () => {
		expect((await sync([safe], { token: '' })).status).toBe(401);
		mocks.rpc.mockResolvedValue({ data: { status: 'consent' }, error: null });
		expect((await sync([safe])).status).toBe(403);
		expect(mocks.rpc).toHaveBeenCalledTimes(1);
	});

	it.each([{ ...user, user_metadata: {} }, { ...user, id: 'different-owner' }])(
		'does not store a snapshot if health consent or identity changed during the request', async (changedUser) => {
			mocks.getUser.mockResolvedValueOnce({ data: { user }, error: null });
			mocks.getUser.mockResolvedValueOnce({ data: { user: changedUser }, error: null });
			expect((await sync([safe])).status).toBe(403);
			expect(mocks.rpc).toHaveBeenCalledTimes(1);
		}
	);

	it.each([['consent', 403], ['stale', 409], ['conflict', 409]] as const)(
		'fails closed when the atomic write rejects consent or a history version (%s)', async (status, code) => {
			mocks.rpc.mockResolvedValueOnce(ok({ revision: '42' }));
			mocks.rpc.mockResolvedValueOnce({ data: { status }, error: null });
			const response = await sync([safe]);
			expect(response.status).toBe(code);
			if (status === 'conflict') expect(await response.json()).toEqual({ code: 'CHAT_HISTORY_CONFLICT' });
		}
	);

	it.each([undefined, null, '', 'not-a-uuid', new Date(0).toISOString()])(
		'rejects missing or invalid write revision (%s) before the write RPC', async (version) => {
			expect((await sync([safe], { version })).status).toBe(400);
			expect(mocks.rpc).toHaveBeenCalledTimes(1);
		}
	);

	it('fails closed if a database response does not confirm a new revision', async () => {
		mocks.rpc.mockResolvedValueOnce(ok({ revision: '42' }));
		mocks.rpc.mockResolvedValueOnce(ok({ writeRevision: INITIAL_CHAT_HISTORY_WRITE_REVISION }));
		expect((await sync([safe])).status).toBe(503);
	});

	it('rejects unknown topics and surfaces storage errors', async () => {
		expect((await sync([safe], { topic: 'unknown' })).status).toBe(400);
		expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('chat_history_operation', expect.objectContaining({ p_operation: 'consent' }));
		mocks.rpc.mockResolvedValueOnce(ok({ revision: '42' }));
		mocks.rpc.mockResolvedValueOnce({ error: { code: 'synthetic' } });
		expect((await sync([safe])).status).toBe(503);
	});

	it.each(['', '1'])('rejects older sync clients (%s) before authentication or an RPC', async (protocol) => {
		expect((await sync([safe], { protocol })).status).toBe(409);
		expect(mocks.getUser).not.toHaveBeenCalled();
		expect(mocks.rpc).not.toHaveBeenCalled();
	});

	it('pauses even compatible writes before authentication', async () => {
		mocks.env.CHAT_WRITES_PAUSED = 'true';
		const response = await sync([safe]);
		expect(response.status).toBe(503);
		expect(await response.json()).toMatchObject({ code: 'CHAT_WRITES_PAUSED' });
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(mocks.getUser).not.toHaveBeenCalled();
		expect(mocks.rpc).not.toHaveBeenCalled();
	});

	it('keeps owner-bound reading and clearing available after withdrawal even while writes are paused', async () => {
		mocks.env.CHAT_WRITES_PAUSED = 'true';
		const url = new URL('http://localhost/api/chat/history?topic=allmant');
		const request = new Request(url, { headers: { Authorization: 'Bearer synthetic' } });
		mocks.getUser.mockResolvedValue({ data: { user: { ...user, user_metadata: {} } }, error: null });
		mocks.rpc.mockResolvedValue(ok({
			generation: INITIAL_CHAT_HISTORY_GENERATION, writeRevision: INITIAL_CHAT_HISTORY_WRITE_REVISION,
			messages: [safe, blocked]
		}));
		expect(await (await GET({ request, url } as Parameters<typeof GET>[0])).json()).toEqual({
			generation: INITIAL_CHAT_HISTORY_GENERATION, writeRevision: INITIAL_CHAT_HISTORY_WRITE_REVISION, messages: [safe]
		});
		expect((await DELETE({ request, url } as Parameters<typeof DELETE>[0])).status).toBe(200);
		expect(mocks.rpc).toHaveBeenLastCalledWith('chat_history_operation', {
			p_operation: 'clear', p_user: 'owner', p_topic: 'allmant', p_write_revision: null
		});
	});
});
