/**
 * Konverteringar till Rampify. Bara en fast etikett skickas, aldrig text,
 * e-post, användar-id eller vilken sida i appen besökaren var på utöver den
 * adress Rampify redan ser. Samtycke och känsliga sidor kontrolleras i
 * analytics.ts innan något här anropas.
 */

// Bara kontoskapande räknas. Chatten kan inte bli en konvertering: Rampify
// laddas aldrig där (se shouldLoadPageTracker i analytics.ts).
export type RampifyConversionLabel = 'signup';

type QueuedCall = [method: string, args: IArguments];

export interface RampifyApi {
	q?: QueuedCall[];
	trackConversion?: (options: { label: string }) => void;
	ready?: (callback: (rampify: RampifyApi) => void) => void;
	decorateUrl?: (url: string) => string;
}

export interface RampifyTarget {
	rampify?: RampifyApi;
}

/**
 * Kön från Rampifys dokumentation ("Calling the tracker before it loads").
 * Skriptet laddas med defer, så ett anrop direkt efter kontoskapandet kan
 * komma före skriptet. Anropen läggs i kön och skickas i ordning när
 * skriptet startar. Finns det riktiga skriptet redan rörs ingenting.
 */
export function installRampifyQueue(target: RampifyTarget): RampifyApi {
	const api: RampifyApi = target.rampify ?? { q: [] };
	target.rampify = api;

	if (typeof api.trackConversion !== 'function') {
		api.trackConversion = function () {
			(api.q ??= []).push(['trackConversion', arguments]);
		};
	}
	if (typeof api.ready !== 'function') {
		api.ready = function () {
			(api.q ??= []).push(['ready', arguments]);
		};
	}
	if (typeof api.decorateUrl !== 'function') {
		api.decorateUrl = (url: string) => url;
	}

	return api;
}

export function queueRampifyConversion(target: RampifyTarget, label: RampifyConversionLabel) {
	installRampifyQueue(target).trackConversion?.({ label });
}

/**
 * Tömmer kön när samtycket återkallas. Har skriptet redan startat är kön
 * ersatt av skriptets egen (inte en array) och lämnas orörd; då laddas sidan
 * om i stället.
 */
export function clearRampifyQueue(target: RampifyTarget) {
	const api = target.rampify;
	if (api && Array.isArray(api.q)) api.q.length = 0;
}
