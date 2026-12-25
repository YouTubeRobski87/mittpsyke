/**
 * Validerar en ?redirect=-parameter innan den används som destination efter
 * inloggning.
 *
 * Bara interna sökvägar accepteras. Utan den här kontrollen blir
 * `/login?redirect=...` en open redirect: en angripare kan länka till en
 * inloggningssida på vår egen domän som skickar användaren vidare till sin
 * egen sajt direkt efter att lösenordet skrivits in.
 *
 * Avvisas: absoluta URL:er, protokollrelativa (`//evil.tld`), backslash-varianter
 * som vissa webbläsare normaliserar till `//`, och kontrolltecken.
 */
const DEFAULT_DESTINATION = '/dashboard';

// Renodling 2027 fas 2: Kvällsstugan är inte längre ett return-mål efter
// inloggning. Gamla länkar med ?redirect=/dashboard/kvallsstugan (t.ex.
// från startsidan eller bokmärken) landar på den enkla dashboarden i
// stället, så avvecklingen av stugans gränssnitt inte kan stranda någon.
const RETIRED_DESTINATIONS = ['/dashboard/kvallsstugan'];

// Kontrolltecken (inkl. radbrytningar) hör inte hemma i en sökväg och kan
// användas för injektion i Location-headern. Kontrolleras via teckenkod i
// stället för regex, så källkoden inte behöver innehålla literala styrbytes.
function hasControlCharacter(value: string): boolean {
	for (let index = 0; index < value.length; index += 1) {
		const code = value.charCodeAt(index);
		if (code < 0x20 || code === 0x7f) return true;
	}
	return false;
}

export function safeInternalRedirect(
	value: string | null | undefined,
	fallback: string = DEFAULT_DESTINATION
): string {
	if (typeof value !== 'string') return fallback;

	const trimmed = value.trim();
	if (!trimmed) return fallback;

	// Måste vara en rot-relativ sökväg.
	if (!trimmed.startsWith('/')) return fallback;

	// `//host` och `/\host` tolkas som protokollrelativa URL:er.
	if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;

	if (hasControlCharacter(trimmed)) return fallback;

	const pathname = trimmed.split(/[?#]/, 1)[0].replace(/\/+$/, '');
	if (RETIRED_DESTINATIONS.includes(pathname)) return DEFAULT_DESTINATION;

	return trimmed;
}

/**
 * Bär en giltig ?redirect= vidare mellan inloggning och registrering, så att
 * den som skickades till /login från en skyddad sida (t.ex. reflektioner) och
 * väljer "Registrera dig" hamnar på samma ställe efter att kontot skapats.
 * Ogiltiga värden tas bort i stället för att föras vidare.
 */
export function withSafeRedirect(path: string, value: string | null | undefined): string {
	const destination = safeInternalRedirect(value, '');
	return destination ? `${path}?redirect=${encodeURIComponent(destination)}` : path;
}
