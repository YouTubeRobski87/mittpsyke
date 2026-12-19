import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));

import {
	normalizeClientAddress,
	resolveClientAddress,
	trustedClientIpHeader,
	UNKNOWN_CLIENT_ADDRESS
} from './client-address';

// Regressionstester för klientadressen som begränsningarna bygger på. I
// produktionen (Render) är socketadressen en intern proxy som varierar, och
// den vänstra delen av X-Forwarded-For skrivs av klienten själv.

function event(headers: Record<string, string>, socket = '10.226.0.196') {
	return {
		request: new Request('https://mittpsyke.se/api/chat', { headers }),
		getClientAddress: () => socket
	};
}

const RENDER = { RENDER: 'true' };

describe('resolveClientAddress', () => {
	it('använder kantens CF-Connecting-IP på Render', () => {
		const address = resolveClientAddress(event({ 'cf-connecting-ip': '203.0.113.5' }), RENDER);
		expect(address).toBe('203.0.113.5');
	});

	it('ignorerar en förfalskad X-Forwarded-For på Render', () => {
		const spoofed = ['192.0.2.1', '192.0.2.2', '192.0.2.3'].map((fake) =>
			resolveClientAddress(
				event({ 'x-forwarded-for': `${fake}, 203.0.113.5, 172.71.195.1, 10.226.0.196`, 'cf-connecting-ip': '203.0.113.5' }),
				RENDER
			)
		);
		expect(new Set(spoofed)).toEqual(new Set(['203.0.113.5']));
	});

	it('ger samma nyckel trots att Renders interna proxyadress varierar', () => {
		const first = resolveClientAddress(event({ 'cf-connecting-ip': '203.0.113.5' }, '10.226.0.1'), RENDER);
		const second = resolveClientAddress(event({ 'cf-connecting-ip': '203.0.113.5' }, '10.226.9.9'), RENDER);
		expect(first).toBe(second);
	});

	it('lägger saknad eller ogiltig header i en gemensam hink, aldrig i socketadressen', () => {
		expect(resolveClientAddress(event({}), RENDER)).toBe(UNKNOWN_CLIENT_ADDRESS);
		expect(resolveClientAddress(event({ 'cf-connecting-ip': 'inte-en-ip' }), RENDER)).toBe(UNKNOWN_CLIENT_ADDRESS);
		expect(resolveClientAddress(event({ 'cf-connecting-ip': '203.0.113.5, 192.0.2.1' }), RENDER)).toBe(
			UNKNOWN_CLIENT_ADDRESS
		);
	});

	it('kortar IPv6 till /64 så att adressbyten inom samma anslutning inte ger nya nycklar', () => {
		const a = resolveClientAddress(event({ 'cf-connecting-ip': '2001:db8:1:2:aaaa::1' }), RENDER);
		const b = resolveClientAddress(event({ 'cf-connecting-ip': '2001:db8:1:2:bbbb:cccc:dddd:eeee' }), RENDER);
		expect(a).toBe('2001:db8:1:2::/64');
		expect(b).toBe(a);
	});

	it('kan välja en annan betrodd header via CLIENT_IP_HEADER', () => {
		const config = { CLIENT_IP_HEADER: 'True-Client-IP', RENDER: 'true' };
		expect(trustedClientIpHeader(config)).toBe('true-client-ip');
		expect(resolveClientAddress(event({ 'true-client-ip': '198.51.100.7', 'cf-connecting-ip': '192.0.2.1' }), config)).toBe(
			'198.51.100.7'
		);
	});

	it('använder socketadressen lokalt, men aldrig X-Forwarded-For', () => {
		expect(resolveClientAddress(event({ 'x-forwarded-for': '192.0.2.1' }, '127.0.0.1'), {})).toBe('127.0.0.1');
		expect(resolveClientAddress({ request: new Request('http://localhost/'), getClientAddress: () => { throw new Error('ingen socket'); } }, {})).toBe(
			UNKNOWN_CLIENT_ADDRESS
		);
	});
});

describe('normalizeClientAddress', () => {
	it('godtar bara riktiga IP-adresser', () => {
		expect(normalizeClientAddress('198.51.100.7')).toBe('198.51.100.7');
		expect(normalizeClientAddress('::ffff:198.51.100.7')).toBe('198.51.100.7');
		expect(normalizeClientAddress('::1')).toBe('0:0:0:0::/64');
		expect(normalizeClientAddress('999.1.1.1')).toBeNull();
		expect(normalizeClientAddress('')).toBeNull();
		expect(normalizeClientAddress(null)).toBeNull();
	});
});
