import { supabase } from '$lib/supabase';
import { HEALTH_CONSENT_STORAGE_KEY, hasHealthConsentInMetadata } from '$lib/consent';

// Rensa synkront även när fliken sparas i bakåt/framåt-cachen.
// Starta inte nya Auth-anrop inuti Supabases låsta callback.
export function watchDiaryAccess(clear: () => void, reload: () => void, signedOut = clear) {
	let timer: number | undefined;
	let focusCheck = 0;
	const reset = () => {
		window.clearTimeout(timer);
		focusCheck++;
		clear();
	};
	const refresh = () => {
		reset();
		timer = window.setTimeout(reload);
	};
	const storage = (event: StorageEvent) => {
		if (event.key === HEALTH_CONSENT_STORAGE_KEY || event.key === null) refresh();
	};
	const show = (event: PageTransitionEvent) => {
		if (event.persisted) refresh();
	};
	// Fokus kommer ofta från ett vanligt klick på sidan efter ett annat fönster.
	// Att tömma då fällde ihop öppna val och flyttade sidan. Töm därför bara om
	// kontot inte längre har kvar hälsosamtycket, eller om det inte går att se.
	const focus = async () => {
		const check = ++focusCheck;
		try {
			const { data: { user }, error } = await supabase.auth.getUser();
			if (check !== focusCheck) return;
			if (error || !user || user.is_anonymous || !hasHealthConsentInMetadata(user.user_metadata)) refresh();
		} catch {
			if (check === focusCheck) refresh();
		}
	};
	const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
		if (event === 'SIGNED_OUT') {
			window.clearTimeout(timer);
			focusCheck++;
			signedOut();
		}
		if (event === 'SIGNED_IN' || event === 'USER_UPDATED') refresh();
	});
	window.addEventListener('focus', focus);
	window.addEventListener('storage', storage);
	window.addEventListener('pagehide', reset);
	window.addEventListener('pageshow', show);
	return () => {
		reset();
		subscription.unsubscribe();
		window.removeEventListener('focus', focus);
		window.removeEventListener('storage', storage);
		window.removeEventListener('pagehide', reset);
		window.removeEventListener('pageshow', show);
	};
}
