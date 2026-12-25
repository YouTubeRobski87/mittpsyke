// Klientens adress för begränsningar (rate limiting) och missbruksskydd.
//
// I produktionen går varje begäran genom Renders kant (Cloudflare) och sedan
// Renders interna proxy. Socketadressen som adapter-node ser är därför en intern
// proxyadress som varierar mellan begäranden, och den vänstra delen av
// X-Forwarded-For skrivs av klienten själv. Ingen av dem får användas som nyckel.
//
// Kanten sätter i stället CF-Connecting-IP till den adress som faktiskt kopplade
// upp sig, och skriver över ett värde som klienten skickat. Den headern används
// när appen kör på Render (Render sätter RENDER=true i miljön). CLIENT_IP_HEADER
// kan sättas för att välja en annan betrodd header utan kodändring.
//
// Om den betrodda headern saknas eller är ogiltig hamnar begäran i en gemensam
// hink ('unknown'). Det gör att en klient aldrig kan få en egen ny nyckel genom
// att skicka skräp, och att begränsningen fortfarande gäller.

import { isIP } from 'node:net';
import { env } from '$env/dynamic/private';

export const UNKNOWN_CLIENT_ADDRESS = 'unknown';
const PLATFORM_CLIENT_IP_HEADER = 'cf-connecting-ip';
const HEADER_NAME_PATTERN = /^[a-z0-9-]{1,64}$/;

type ClientAddressEvent = {
	request: Request;
	getClientAddress: () => string;
};

type ClientAddressConfig = Partial<Record<'CLIENT_IP_HEADER' | 'RENDER', string>> &
	Record<string, string | undefined>;

let warnedMissingHeader = false;

/** Vilken header som är betrodd i den här miljön, eller null för socketadressen. */
export function trustedClientIpHeader(config: ClientAddressConfig = env): string | null {
	const configured = config.CLIENT_IP_HEADER?.trim().toLowerCase();
	if (configured && HEADER_NAME_PATTERN.test(configured)) return configured;
	if (config.RENDER?.trim()) return PLATFORM_CLIENT_IP_HEADER;
	return null;
}

/**
 * Normaliserar en IP-adress till en stabil nyckel. IPv6 kortas till sitt
 * /64-prefix, eftersom en enskild anslutning ofta förfogar över ett helt /64
 * och annars kan byta adress för varje anrop. IPv4 inbäddad i IPv6 blir IPv4.
 */
export function normalizeClientAddress(raw: string | null | undefined): string | null {
	const value = raw?.trim();
	if (!value) return null;
	const version = isIP(value);
	if (version === 4) return value;
	if (version !== 6) return null;

	const lower = value.toLowerCase();
	const mapped = lower.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
	if (mapped && isIP(mapped[1]) === 4) return mapped[1];

	const groups = expandIPv6(lower);
	if (!groups) return null;
	return `${groups.slice(0, 4).join(':')}::/64`;
}

function expandIPv6(value: string): string[] | null {
	// Zon-id (fe80::1%eth0) hör inte till adressen.
	const address = value.split('%')[0];
	let tail: string[] = [];
	let head: string[];
	if (address.includes('::')) {
		const [left, right] = address.split('::');
		head = left ? left.split(':') : [];
		tail = right ? right.split(':') : [];
	} else {
		head = address.split(':');
	}

	// En avslutande IPv4-del (t.ex. 64:ff9b::1.2.3.4) motsvarar två grupper.
	const toGroups = (parts: string[]) =>
		parts.flatMap((part) => {
			if (part.includes('.')) {
				const octets = part.split('.').map(Number);
				return [
					((octets[0] << 8) | octets[1]).toString(16),
					((octets[2] << 8) | octets[3]).toString(16)
				];
			}
			return [part];
		});
	head = toGroups(head);
	tail = toGroups(tail);

	const missing = 8 - head.length - tail.length;
	if (missing < 0) return null;
	const groups = [...head, ...Array<string>(missing).fill('0'), ...tail];
	if (groups.length !== 8) return null;
	return groups.map((group) => (parseInt(group || '0', 16) || 0).toString(16));
}

/** Klientens adress som nyckel för begränsningar. Läser aldrig X-Forwarded-For. */
export function resolveClientAddress(
	event: ClientAddressEvent,
	config: ClientAddressConfig = env
): string {
	const header = trustedClientIpHeader(config);
	if (header) {
		const address = normalizeClientAddress(event.request.headers.get(header));
		if (address) return address;
		if (!warnedMissingHeader) {
			warnedMissingHeader = true;
			console.warn('[client-address] trusted client IP header missing or invalid', { header });
		}
		return UNKNOWN_CLIENT_ADDRESS;
	}

	try {
		return normalizeClientAddress(event.getClientAddress()) ?? UNKNOWN_CLIENT_ADDRESS;
	} catch {
		return UNKNOWN_CLIENT_ADDRESS;
	}
}
