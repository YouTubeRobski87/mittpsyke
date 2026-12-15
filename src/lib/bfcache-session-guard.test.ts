// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

const invalidateAll = vi.fn(() => Promise.resolve());
vi.mock('$app/navigation', () => ({ invalidateAll }));

const { installBfcacheSessionGuard } = await import('./bfcache-session-guard');

function createPageShowEvent(persisted: boolean): PageTransitionEvent {
	return Object.assign(new Event('pageshow'), { persisted }) as PageTransitionEvent;
}

afterEach(() => {
	invalidateAll.mockClear();
	document.documentElement.style.visibility = '';
});

describe('BFCache-sessionguard', () => {
	it('döljer sidan synkront vid BFCache-återställning', () => {
		const stop = installBfcacheSessionGuard();
		window.dispatchEvent(createPageShowEvent(true));
		expect(document.documentElement.style.visibility).toBe('hidden');
		stop();
	});

	it('återställer synligheten efter invalidateAll()', async () => {
		let resolveInvalidate: () => void;
		invalidateAll.mockReturnValueOnce(new Promise<void>(r => { resolveInvalidate = r; }));
		const stop = installBfcacheSessionGuard();
		window.dispatchEvent(createPageShowEvent(true));
		expect(document.documentElement.style.visibility).toBe('hidden');
		resolveInvalidate!();
		await vi.waitFor(() => {
			expect(document.documentElement.style.visibility).toBe('');
		});
		stop();
	});

	it('återställer synligheten även vid misslyckad invalidateAll()', async () => {
		invalidateAll.mockReturnValueOnce(Promise.reject(new Error('nätverksfel')));
		const stop = installBfcacheSessionGuard();
		window.dispatchEvent(createPageShowEvent(true));
		expect(document.documentElement.style.visibility).toBe('hidden');
		await vi.waitFor(() => {
			expect(document.documentElement.style.visibility).toBe('');
		});
		stop();
	});

	it('ignorerar pageshow utan persisted (vanlig navigation)', () => {
		const stop = installBfcacheSessionGuard();
		window.dispatchEvent(createPageShowEvent(false));
		expect(document.documentElement.style.visibility).toBe('');
		expect(invalidateAll).not.toHaveBeenCalled();
		stop();
	});

	it('rensar lyssnaren vid avmontering', () => {
		const stop = installBfcacheSessionGuard();
		stop();
		window.dispatchEvent(createPageShowEvent(true));
		expect(invalidateAll).not.toHaveBeenCalled();
		expect(document.documentElement.style.visibility).toBe('');
	});

	it('anropar invalidateAll för omvalidering av sessionsdata', () => {
		const stop = installBfcacheSessionGuard();
		window.dispatchEvent(createPageShowEvent(true));
		expect(invalidateAll).toHaveBeenCalledOnce();
		stop();
	});
});
