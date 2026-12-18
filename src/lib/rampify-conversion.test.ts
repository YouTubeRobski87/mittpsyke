import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
	clearRampifyQueue,
	installRampifyQueue,
	queueRampifyConversion,
	type RampifyTarget
} from './rampify-conversion';

// Konverteringen till Rampify får bara bära etiketten. Den skickas bara med
// analyssamtycke, aldrig från en känslig sida, och bara när servern har
// bekräftat ett nytt konto.

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('kön före Rampify-skriptet', () => {
	it('köar konverteringen med bara etiketten när skriptet inte laddats', () => {
		const target: RampifyTarget = {};
		queueRampifyConversion(target, 'signup');

		const queue = target.rampify?.q ?? [];
		expect(queue).toHaveLength(1);
		const [method, args] = queue[0];
		expect(method).toBe('trackConversion');
		expect(Array.from(args)).toEqual([{ label: 'signup' }]);
	});

	it('anropar det riktiga skriptet direkt när det redan körs', () => {
		const trackConversion = vi.fn();
		const target: RampifyTarget = { rampify: { trackConversion } };

		queueRampifyConversion(target, 'signup');

		expect(trackConversion).toHaveBeenCalledExactlyOnceWith({ label: 'signup' });
		expect(target.rampify?.q).toBeUndefined();
	});

	it('skriver aldrig över skriptets egna funktioner', () => {
		const real = { trackConversion: vi.fn(), ready: vi.fn(), decorateUrl: vi.fn((u: string) => `${u}?x`) };
		const target: RampifyTarget = { rampify: { ...real } };

		installRampifyQueue(target);

		expect(target.rampify?.trackConversion).toBe(real.trackConversion);
		expect(target.rampify?.ready).toBe(real.ready);
		expect(target.rampify?.decorateUrl).toBe(real.decorateUrl);
	});

	it('lämnar länkar orörda innan skriptet laddats', () => {
		const target: RampifyTarget = {};
		expect(installRampifyQueue(target).decorateUrl?.('/dagbok')).toBe('/dagbok');
	});
});

describe('var konverteringen skickas', () => {
	const analytics = read('src/lib/analytics.ts');
	const layout = read('src/routes/+layout.svelte');

	it('kräver samtycke och en sida där Rampify får köras', () => {
		expect(analytics).toMatch(
			/export function trackRampifyConversion\(label: RampifyConversionLabel\) \{\s*if \(!browser \|\| !ANALYTICS_ENABLED \|\| !hasAnalyticsConsent\(\) \|\| fullNavigationPending\) return;\s*if \(!shouldLoadPageTracker\(window\.location\.pathname\)\) return;/
		);
	});

	it('kön installeras före skripttaggen', () => {
		expect(analytics).toMatch(
			/function loadRampifyScript\(\) \{[\s\S]*?installRampifyQueue\(window as RampifyTarget\);[\s\S]*?document\.head\.appendChild\(script\)/
		);
	});

	it('skickas bara från layoutens serverbekräftade kontoskapande', () => {
		const calls = layout.match(/trackRampifyConversion\(/g) ?? [];
		expect(calls).toHaveLength(1);
		expect(layout).toMatch(
			/if \(!browser \|\| !data\?\.signUpCompleted \|\| signUpTracked\) return;[\s\S]*?trackSignUp\(\);[\s\S]*?trackRampifyConversion\('signup'\);/
		);
	});

	it('anropas ingen annanstans i koden', () => {
		const files = ['src/routes/register/+page.svelte', 'src/routes/dagbok/checkin/+page.svelte'];
		for (const file of files) {
			expect(read(file)).not.toContain('trackRampifyConversion');
			expect(read(file)).not.toContain('rampify.trackConversion');
		}
	});
});

describe('återkallat samtycke', () => {
	it('tömmer en kö som skriptet inte hunnit spela upp', () => {
		const target: RampifyTarget = {};
		queueRampifyConversion(target, 'signup');
		clearRampifyQueue(target);
		expect(target.rampify?.q).toEqual([]);
	});

	it('rör inte skriptets egen kö när det redan körs', () => {
		const running = { push: vi.fn() };
		const target = { rampify: { q: running } } as unknown as RampifyTarget;
		clearRampifyQueue(target);
		expect((target.rampify as unknown as { q: unknown }).q).toBe(running);
	});

	it('disableAnalytics tömmer kön och layouten laddar om sidan när skriptet körs', () => {
		const analytics = read('src/lib/analytics.ts');
		const layout = read('src/routes/+layout.svelte');
		expect(analytics).toMatch(/export function disableAnalytics\(\) \{[\s\S]*?clearRampifyQueue\(window as RampifyTarget\);/);
		expect(layout).toMatch(
			/if \(!analyticsEnabled\) \{[\s\S]*?disableAnalytics\(\);[\s\S]*?if \(isTrackerLoaded\(\)\) \{\s*markFullNavigationPending\(\);\s*window\.location\.reload\(\);\s*return;/
		);
	});

	it('navigering efter återkallat samtycke blir en hel sidladdning utan Rampify', () => {
		const analytics = read('src/lib/analytics.ts');
		expect(analytics).toMatch(
			/export function needsTrackerFreeNavigation[\s\S]*?\(!shouldLoadPageTracker\(target\.pathname\) \|\| !hasAnalyticsConsent\(\)\)/
		);
	});
});

describe('en konvertering per skapat konto', () => {
	function sourceFiles(dir: string): string[] {
		return readdirSync(join(root, dir)).flatMap((name) => {
			const path = `${dir}/${name}`;
			if (statSync(join(root, path)).isDirectory()) return sourceFiles(path);
			return /\.(ts|svelte)$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
		});
	}

	it('bara registreringen sätter engångsmarkören, inte inloggning eller e-postverifiering', () => {
		const setters = sourceFiles('src').filter((file) =>
			/cookies\.set\(\s*SIGN_UP_COMPLETED_COOKIE/.test(read(file))
		);
		expect(setters).toEqual(['src/routes/register/+page.server.ts']);
	});

	it('layouten förbrukar markören vid första laddningen', () => {
		expect(read('src/routes/+layout.server.ts')).toMatch(
			/if \(signUpCompleted\) \{\s*cookies\.delete\(SIGN_UP_COMPLETED_COOKIE, \{ path: '\/' \}\);/
		);
	});
});
