export const CHAT_PROTOCOL_HEADER = 'x-mittpsyke-chat-protocol';
export const CHAT_PROTOCOL_VERSION = '2';
export const CHAT_RELOAD_REQUIRED = 'CHAT_RELOAD_REQUIRED';
export const CHAT_WRITES_PAUSED = 'CHAT_WRITES_PAUSED';
export const INITIAL_CHAT_HISTORY_GENERATION = '00000000-0000-0000-0000-000000000000';
export const INITIAL_CHAT_HISTORY_WRITE_REVISION = '00000000-0000-0000-0000-000000000000';
export const CHAT_HISTORY_CONFLICT = 'CHAT_HISTORY_CONFLICT';
export const CHAT_RELOAD_MESSAGE = 'Chatten har uppdaterats. Kopiera gärna ditt utkast innan du laddar om sidan.';

export function isChatHistoryVersion(value: unknown): value is string {
	return typeof value === 'string' && (value === INITIAL_CHAT_HISTORY_GENERATION ||
		/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));
}
