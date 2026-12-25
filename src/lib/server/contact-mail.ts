import { env } from '$env/dynamic/private';
import nodemailer from 'nodemailer';
import { CONTACT_FORM_EMAIL } from '$lib/contact';

export const CONTACT_MESSAGE_MAX = 2_000;

export function isContactEmail(value: string) {
	return value.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(value);
}

function getSettings() {
	const host = env.CONTACT_SMTP_HOST?.trim();
	const port = Number(env.CONTACT_SMTP_PORT || '465');
	const user = env.CONTACT_SMTP_USER;
	const pass = env.CONTACT_SMTP_PASSWORD;
	const from = env.CONTACT_SMTP_FROM?.trim();
	if (!host || !user || !pass || !from || !isContactEmail(from) || !Number.isInteger(port) || port < 1 || port > 65_535) return null;
	return { host, port, user, pass, from };
}

export const hasContactMail = () => getSettings() !== null;

export async function sendContactMail(email: string, message: string) {
	const settings = getSettings();
	if (!settings) return false;
	const transport = nodemailer.createTransport({
		host: settings.host,
		port: settings.port,
		secure: settings.port !== 587,
		requireTLS: settings.port === 587,
		auth: { user: settings.user, pass: settings.pass },
		connectionTimeout: 5_000,
		greetingTimeout: 5_000,
		socketTimeout: 10_000,
		disableFileAccess: true,
		disableUrlAccess: true
	});
	try {
		const result = await transport.sendMail({
			from: settings.from,
			to: CONTACT_FORM_EMAIL,
			replyTo: email,
			subject: 'Nytt meddelande från MittPsykes kontaktformulär',
			text: message
		});
		return result.accepted.length === 1;
	} catch {
		// Provider errors may contain addresses or message data. Never log the payload.
		return false;
	}
}
