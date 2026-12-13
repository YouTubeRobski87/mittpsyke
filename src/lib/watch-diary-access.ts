import { supabase } from '$lib/supabase';
import { HEALTH_CONSENT_STORAGE_KEY } from '$lib/consent';

// Rensa synkront även när fliken sparas i bakåt/framåt-cachen.
// Starta inte nya Auth-anrop inuti Supabases låsta callback.
export function watchDiaryAccess(clear: () => void, reload: () => void, signedOut = clear) {
	let timer: number | undefined;
	const reset = () => {
		window.clearTimeout(timer);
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
	const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
		if (event === 'SIGNED_OUT') {
			window.clearTimeout(timer);
			signedOut();
		}
		if (event === 'SIGNED_IN' || event === 'USER_UPDATED') refresh();
	});
	window.addEventListener('focus', refresh);
	window.addEventListener('storage', storage);
	window.addEventListener('pagehide', reset);
	window.addEventListener('pageshow', show);
	return () => {
		reset();
		subscription.unsubscribe();
		window.removeEventListener('focus', refresh);
		window.removeEventListener('storage', storage);
		window.removeEventListener('pagehide', reset);
		window.removeEventListener('pageshow', show);
	};
}
