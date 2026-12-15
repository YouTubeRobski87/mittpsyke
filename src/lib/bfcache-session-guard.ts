import { invalidateAll } from '$app/navigation';

/**
 * Döljer sidan synkront vid BFCache-återställning och validerar om sessionen.
 * Chrome 116+ tillåter no-store-sidor i BFCache. Safari kan återställa oavsett
 * Cache-Control. Utan guard kan personlig data vara synlig under omvalideringen.
 */
export function installBfcacheSessionGuard(): () => void {
	const onPageShow = (event: PageTransitionEvent) => {
		if (!event.persisted) return;
		document.documentElement.style.visibility = 'hidden';
		invalidateAll().catch(() => {}).finally(() => {
			document.documentElement.style.visibility = '';
		});
	};
	window.addEventListener('pageshow', onPageShow);
	return () => window.removeEventListener('pageshow', onPageShow);
}
