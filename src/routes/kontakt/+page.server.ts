import { fail } from '@sveltejs/kit';
import { CONTACT_MESSAGE_MAX, hasContactMail, isContactEmail, sendContactMail } from '$lib/server/contact-mail';
import { RateLimiter } from '$lib/server/rate-limit';
import { resolveClientAddress } from '$lib/server/client-address';
import type { Actions, PageServerLoad } from './$types';

type ContactError = {
	notice: string;
	fieldErrors?: { email: string; message: string };
	values?: { email: string; message: string };
};

const limit = new RateLimiter(15 * 60_000, 5);
const noDelivery = 'Meddelandet skickades inte. Försök igen om en stund eller använd e-postadressen nedan.';

export const load: PageServerLoad = ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	return { available: hasContactMail() };
};

export const actions: Actions = {
	default: async (event) => {
		const { request } = event;
		if (!hasContactMail()) return fail<ContactError>(503, { notice: noDelivery });
		if (limit.consume(resolveClientAddress(event))) {
			return fail<ContactError>(429, { notice: 'Det har gjorts flera försök på kort tid. Vänta en stund och försök igen.' });
		}

		if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) {
			return fail<ContactError>(400, { notice: 'Det gick inte att läsa formuläret. Ladda om sidan och försök igen.' });
		}
		const body = await request.text();
		if (body.length > 32_000) return fail<ContactError>(413, { notice: 'Meddelandet är för långt.' });
		const data = new URLSearchParams(body);
		if (data.get('website')) return fail<ContactError>(400, { notice: 'Det gick inte att skicka formuläret.' });

		const email = (data.get('email') ?? '').trim();
		const message = (data.get('message') ?? '').trim();
		const fieldErrors = {
			email: isContactEmail(email) ? '' : 'Skriv en giltig e-postadress.',
			message: message.length && message.length <= CONTACT_MESSAGE_MAX
				? ''
				: 'Skriv ett meddelande på högst 2 000 tecken.'
		};
		const values = { email: email.slice(0, 254), message: message.slice(0, CONTACT_MESSAGE_MAX) };
		if (fieldErrors.email || fieldErrors.message) {
			return fail<ContactError>(400, { notice: 'Kontrollera fälten och försök igen.', fieldErrors, values });
		}
		if (!(await sendContactMail(email, message))) {
			return fail<ContactError>(502, { notice: noDelivery, values });
		}
		return { sent: true };
	}
};
