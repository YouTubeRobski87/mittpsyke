import { beforeEach, describe, expect, it, vi } from 'vitest';

const mail = vi.hoisted(() => ({ configured: true, send: vi.fn() }));
vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('nodemailer', () => ({ default: { createTransport: vi.fn() } }));
vi.mock('$lib/server/contact-mail', async (importOriginal) => ({
	...await importOriginal<typeof import('$lib/server/contact-mail')>(),
	hasContactMail: () => mail.configured,
	sendContactMail: mail.send
}));

import { actions } from './+page.server';

let address = 0;
const call = (fields: Record<string, string>, ip = `198.51.100.${++address}`) =>
	actions.default({
		request: new Request('https://mittpsyke.se/kontakt', {
			method: 'POST', body: new URLSearchParams(fields)
		}),
		getClientAddress: () => ip
	} as Parameters<typeof actions.default>[0]);
const valid = { email: 'test@example.com', message: 'En testfråga' };

beforeEach(() => {
	mail.configured = true;
	mail.send.mockReset().mockResolvedValue(true);
});

describe('kontaktformuläret', () => {
	it('bekräftar först när mejlet accepterats', async () => {
		expect(await call(valid)).toEqual({ sent: true });
		expect(mail.send).toHaveBeenCalledWith(valid.email, valid.message);
	});

	it('avvisar ogiltiga avsändare och för långa meddelanden', async () => {
		expect(await call({ email: 'test@example.com\r\nBcc: other@example.com', message: 'x'.repeat(2001) }))
			.toMatchObject({ status: 400, data: { fieldErrors: { email: expect.any(String), message: expect.any(String) } } });
		expect(mail.send).not.toHaveBeenCalled();
	});

	it('stoppar botfält och begränsar upprepade försök', async () => {
		expect(await call({ ...valid, website: 'bot.example' })).toMatchObject({ status: 400 });
		for (let n = 0; n < 5; n++) expect(await call(valid, '203.0.113.7')).toMatchObject({ sent: true });
		expect(await call(valid, '203.0.113.7')).toMatchObject({ status: 429 });
		expect(mail.send).toHaveBeenCalledTimes(5);
	});

	it('visar inget falskt kvitto om utskick saknas eller nekas', async () => {
		mail.send.mockResolvedValue(false);
		expect(await call(valid)).toMatchObject({ status: 502, data: { values: valid } });
		mail.configured = false;
		expect(await call(valid)).toMatchObject({ status: 503 });
		expect(mail.send).toHaveBeenCalledTimes(1);
	});
});
