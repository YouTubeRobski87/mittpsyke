// Delad av klienten och serverns CSP. Även om samtycke finns ska leverantörernas
// skript inte kunna läsa formulär, en privat adress eller en personlig sida.
const privatePath = /^\/(?:api|admin|hem|ai|b|e|anonyma-berattelser\/dela|dataintrang|nar-familjen-ar-i-kris|auth|login|register|registrera|aterstall-losenord|avregistrera|analys|chat|checkin|dagars-avtryck|dagbok|dashboard|editor|feedback|framsteg|inlagg|insikter|installningar|kontakt|min-portal|notiser|portal|qr|share|skriv|sok|spegelvattnet)(?:\/|$)/i;

export function shouldLoadPageTracker(pathname: string) {
	try {
		const path = decodeURIComponent(pathname).replace(/[/\\]+/g, '/');
		return !privatePath.test(path) && !/[%@?#]|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i.test(path);
	} catch {
		return false;
	}
}

export function isPrivateLocation(url: URL) {
	if (!shouldLoadPageTracker(url.pathname)) return true;
	// OAuth kan återvända till en publik adress. Tillåt endast vanliga ankare.
	if (url.hash && (!/^#[\p{L}\d_-]+$/u.test(url.hash) || !shouldLoadPageTracker(url.hash.slice(1)))) return true;
	for (const [key, value] of url.searchParams) {
		if (key === 'page' && /^\d{1,4}$/.test(value)) continue;
		if (!Object.hasOwn(CAMPAIGN_VALUES, key)) return true;
		const allowed: readonly string[] = CAMPAIGN_VALUES[key as keyof typeof CAMPAIGN_VALUES];
		if (!allowed.includes(value)) return true;
	}
	return false;
}

export const CAMPAIGN_VALUES = {
	utm_source: ['qr', 'tiktok', 'instagram', 'facebook', 'google', 'newsletter'],
	utm_medium: ['qr', 'paid', 'social', 'email', 'print'],
	utm_campaign: ['host'],
	utm_term: [],
	utm_content: ['video_a'],
	utm_id: []
} as const;
