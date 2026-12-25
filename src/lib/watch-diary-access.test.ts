import { afterEach, expect, it, vi } from 'vitest';
import { createHealthConsentRecord, HEALTH_CONSENT_STORAGE_KEY } from './consent';
import { watchDiaryAccess } from './watch-diary-access';

let notify: (event: string) => void;
const unsubscribe = vi.fn();
const getUser = vi.hoisted(() => vi.fn());
vi.mock('$lib/supabase', () => ({
	supabase: { auth: { getUser, onAuthStateChange(callback: typeof notify) {
		notify = callback;
		return { data: { subscription: { unsubscribe } } };
	} } }
}));
const consenting = { data: { user: { id: 'u', user_metadata: { health_data_processing_consent: createHealthConsentRecord() } } }, error: null };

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
	getUser.mockResolvedValue(consenting);
	tab.dispatchEvent(new Event('focus'));
	stop();
	tab.dispatchEvent(new Event('focus'));
	vi.runAllTimers();
	expect(reload).toHaveBeenCalledTimes(2);
	expect(unsubscribe).toHaveBeenCalledOnce();
});

it('låter sidan vara orörd vid fokus så länge hälsosamtycket finns kvar', async () => {
	vi.useFakeTimers();
	const tab = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
	vi.stubGlobal('window', tab);
	const clear = vi.fn();
	const reload = vi.fn();
	const stop = watchDiaryAccess(clear, reload);
	getUser.mockResolvedValue(consenting);
	tab.dispatchEvent(new Event('focus'));
	await vi.runAllTimersAsync();
	expect(clear).not.toHaveBeenCalled();
	expect(reload).not.toHaveBeenCalled();
	stop();
});

it.each([
	['återkallat samtycke', { data: { user: { id: 'u', user_metadata: {} } }, error: null }],
	['utloggat konto', { data: { user: null }, error: null }],
	['anonymt konto', { data: { user: { ...consenting.data.user, is_anonymous: true } }, error: null }],
	['fel vid kontrollen', { data: { user: null }, error: new Error('nät') }]
])('tömmer och hämtar om vid fokus efter %s', async (_, result) => {
	vi.useFakeTimers();
	const tab = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
	vi.stubGlobal('window', tab);
	const clear = vi.fn();
	const reload = vi.fn();
	const stop = watchDiaryAccess(clear, reload);
	getUser.mockResolvedValue(result);
	tab.dispatchEvent(new Event('focus'));
	await vi.runAllTimersAsync();
	expect(clear).toHaveBeenCalledTimes(1);
	expect(reload).toHaveBeenCalledTimes(1);
	stop();
});

it('struntar i ett fokussvar som kommer efter avmontering eller utloggning', async () => {
	vi.useFakeTimers();
	const tab = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
	vi.stubGlobal('window', tab);
	const clear = vi.fn();
	const reload = vi.fn();
	let answer: (value: unknown) => void = () => {};
	getUser.mockReturnValue(new Promise(done => { answer = done; }));
	const stop = watchDiaryAccess(clear, reload);
	tab.dispatchEvent(new Event('focus'));
	notify('SIGNED_OUT');
	answer({ data: { user: null }, error: null });
	await vi.runAllTimersAsync();
	expect(reload).not.toHaveBeenCalled();
	expect(clear).toHaveBeenCalledTimes(1);
	stop();
});
