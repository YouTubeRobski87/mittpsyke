import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import {
	CHAT_PROTOCOL_HEADER, CHAT_PROTOCOL_VERSION, CHAT_RELOAD_MESSAGE, CHAT_RELOAD_REQUIRED,
	CHAT_WRITES_PAUSED
} from '$lib/chat/chat-protocol';

export function checkChatWrite(request: Request): Response | null {
	const headers = { 'cache-control': 'no-store' };
	if (env.CHAT_WRITES_PAUSED === 'true') {
		return json({ code: CHAT_WRITES_PAUSED, error: 'Chatten är tillfälligt pausad. Ditt utkast finns kvar i vyn.' }, { status: 503, headers });
	}
	if (request.headers.get(CHAT_PROTOCOL_HEADER) !== CHAT_PROTOCOL_VERSION) {
		return json({ code: CHAT_RELOAD_REQUIRED, error: CHAT_RELOAD_MESSAGE }, { status: 409, headers });
	}
	return null;
}
