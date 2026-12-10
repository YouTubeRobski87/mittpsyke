import { json } from '@sveltejs/kit';
import { hasHealthConsentRecord } from '$lib/consent';
import { CHAT_AI_CONSENT_POLICY_VERSION } from '$lib/server/chat-ai-consent';
import { checkChatWrite } from '$lib/server/chat-write-gate';
import { createServiceClient, createTokenClient } from '$lib/server/supabase-admin';
import { CHAT_HISTORY_CONFLICT, isChatHistoryVersion } from '$lib/chat/chat-protocol';
import { CHAT_HISTORY_LIMIT, getReusableChatMessages, isChatTopic } from '$lib/state/chat-memory';
import type { RequestHandler } from './$types';

const headers = { 'cache-control': 'no-store' };
const respond = (body: object, status = 200) => json(body, { status, headers });
const unauthorized = () => respond({ error: 'Unauthorized.' }, 401);
const unavailable = () => respond({ error: 'Unavailable.' }, 503);
const consentRequired = () => respond({ error: 'Consent required.' }, 403);

async function authenticate(request: Request) {
	const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
	if (!token) return null;
	const client = createTokenClient(token);
	if (!client) return null;
	const { data: { user }, error } = await client.auth.getUser();
	return error || !user ? null : { client, user };
}

async function readOrClear(request: Request, topic: string | null, operation: 'read' | 'clear') {
	const auth = await authenticate(request);
	if (!auth) return unauthorized();
	if (!isChatTopic(topic)) return respond({ error: 'Invalid topic.' }, 400);
	const service = createServiceClient();
	if (!service) return unavailable();

	const { data, error } = await service.rpc('chat_history_operation', {
		p_operation: operation, p_user: auth.user.id, p_topic: topic, p_write_revision: null
	});
	if (error || data?.status !== 'ok' || !isChatHistoryVersion(data.generation) ||
		!isChatHistoryVersion(data.writeRevision)) return unavailable();
	const version = { generation: data.generation, writeRevision: data.writeRevision };
	return respond(operation === 'clear' ? version : { ...version, messages: getReusableChatMessages(data.messages) });
}

export const GET: RequestHandler = ({ request, url }) => readOrClear(request, url.searchParams.get('topic'), 'read');
export const DELETE: RequestHandler = ({ request, url }) => readOrClear(request, url.searchParams.get('topic'), 'clear');

export const PUT: RequestHandler = async ({ request }) => {
	const rejection = checkChatWrite(request);
	if (rejection) return rejection;

	const auth = await authenticate(request);
	if (!auth) return unauthorized();
	const { client, user } = auth;
	const health = user.user_metadata?.health_data_processing_consent;
	if (!hasHealthConsentRecord(health)) return consentRequired();

	const service = createServiceClient();
	if (!service) return unavailable();

	const consentArgs = { p_user: user.id, p_health: health, p_policy: CHAT_AI_CONSENT_POLICY_VERSION };
	const initial = await service.rpc('chat_history_operation', {
		...consentArgs, p_topic: null, p_operation: 'consent', p_write_revision: null
	});
	if (initial.error) return unavailable();
	if (initial.data?.status !== 'ok' || typeof initial.data.revision !== 'string') return consentRequired();

	const body: unknown = await request.json().catch(() => null);
	if (!body || typeof body !== 'object' || !('topic' in body) || !isChatTopic(body.topic) ||
		!('generation' in body) || !isChatHistoryVersion(body.generation) ||
		!('writeRevision' in body) || !isChatHistoryVersion(body.writeRevision) ||
		!('messages' in body) || !Array.isArray(body.messages) || body.messages.length > CHAT_HISTORY_LIMIT) {
		return respond({ error: 'Invalid history.' }, 400);
	}

	const messages = getReusableChatMessages(body.messages);
	if (messages.length === 0) return respond({ error: 'No reusable history.' }, 422);

	const { data: { user: current }, error } = await client.auth.getUser();
	const currentHealth = current?.user_metadata?.health_data_processing_consent;
	if (error || current?.id !== user.id || !hasHealthConsentRecord(currentHealth) ||
		currentHealth.timestamp !== health.timestamp) return consentRequired();

	// The RPC checks consent, the clear generation and the expected snapshot revision under database locks.
	const result = await service.rpc('chat_history_operation', {
		...consentArgs, p_operation: 'write', p_topic: body.topic, p_generation: body.generation,
		p_write_revision: body.writeRevision, p_messages: messages, p_consent_revision: initial.data.revision
	});
	if (result.error) return unavailable();
	if (result.data?.status === 'consent') return consentRequired();
	if (result.data?.status === 'stale') return respond({ code: 'CHAT_HISTORY_STALE' }, 409);
	if (result.data?.status === 'conflict') return respond({ code: CHAT_HISTORY_CONFLICT }, 409);
	if (result.data?.status !== 'ok' || !isChatHistoryVersion(result.data.writeRevision) ||
		result.data.writeRevision === body.writeRevision) return unavailable();
	return respond({ writeRevision: result.data.writeRevision });
};
