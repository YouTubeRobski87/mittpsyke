import { afterEach, expect, it, vi } from 'vitest';
import { HEALTH_CONSENT_STORAGE_KEY } from './consent';
import { watchDiaryAccess } from './watch-diary-access';

let notify: (event: string) => void;
const unsubscribe = vi.fn();
vi.mock('$lib/supabase', () => ({
	supabase: { auth: { onAuthStateChange(callback: typeof notify) {
		notify = callback;
		return { data: { subscription: { unsubscribe } } };
	} } }
}));

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

it('tömmer före omhämtning och avbryter köad läsning vid utloggning, sidbyte och avmontering', () => {
	vi.useFakeTimers();
	const tab = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
	vi.stubGlobal('window', tab);
	const clear = vi.fn();
	const reload = vi.fn();
	const stop = watchDiaryAccess(clear, reload);
	notify('SIGNED_IN');
	expect(clear).toHaveBeenCalledTimes(1);
	expect(reload).not.toHaveBeenCalled();
	notify('SIGNED_OUT');
	vi.runAllTimers();
	expect(reload).not.toHaveBeenCalled();
	notify('USER_UPDATED');
	tab.dispatchEvent(new Event('pagehide'));
	vi.runAllTimers();
	expect(reload).not.toHaveBeenCalled();
	tab.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
	vi.runAllTimers();
	expect(reload).toHaveBeenCalledTimes(1);
	tab.dispatchEvent(Object.assign(new Event('storage'), { key: HEALTH_CONSENT_STORAGE_KEY }));
	expect(clear).toHaveBeenCalledTimes(6);
	vi.runAllTimers();
	expect(reload).toHaveBeenCalledTimes(2);
	tab.dispatchEvent(new Event('focus'));
	stop();
	tab.dispatchEvent(new Event('focus'));
	vi.runAllTimers();
	expect(reload).toHaveBeenCalledTimes(2);
	expect(unsubscribe).toHaveBeenCalledOnce();
});
