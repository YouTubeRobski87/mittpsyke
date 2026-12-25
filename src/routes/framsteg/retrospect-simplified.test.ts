// Återblick är en reflektionsyta, inte en plats att sköta om.
//
// Min plats, världens stadier, stugan, besökarna och relationsnivåerna är
// borta. Kvar finns Mina insikter som standardvy, Humör och mönster, Min
// utveckling, periodvalen och Balder som en stillsam figur utan mekanik.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');
const server = readFileSync(new URL('./+page.server.ts', import.meta.url), 'utf8');
const tabs = readFileSync(
	new URL('../../lib/components/progress/ProgressTabs.svelte', import.meta.url),
	'utf8'
);

describe('flikarna', () => {
	it('är tre: Mina insikter, Humör och mönster, Min utveckling', () => {
		expect(tabs).toContain("{ id: 'insights', label: 'Mina insikter' }");
		expect(tabs).toContain("{ id: 'mood', label: 'Humör och mönster' }");
		expect(tabs).toContain("{ id: 'development', label: 'Min utveckling' }");
		expect(tabs.match(/\{ id: '/g)).toHaveLength(3);
	});

	it('nämner inte Min plats', () => {
		expect(tabs).not.toContain('Min plats');
		expect(tabs).not.toContain("'place'");
	});

	it('har ingen panel för Min plats kvar i sidan', () => {
		expect(page).not.toContain('progress-panel-place');
		expect(page).not.toContain('progress-tab-place');
	});
});

describe('spelmekaniken', () => {
	it('finns inte i sidan: scen, stuga, värld, besökare och relationsnivåer', () => {
		for (const gone of [
			'AmbientWorld',
			'WorldMarks',
			'WorldReturnTraces',
			'CompanionPose',
			'CompanionPresenceTracker',
			'progressScene',
			'worldScene',
			'progressCompanionPlacement',
			'progressHumanPose',
			'companionRelationshipStage',
			'worldProgress',
			'companion-banner',
			'progress-cabin-link',
			'growthLevel',
			'livingWorld'
		]) {
			expect(page).not.toContain(gone);
		}
	});

	it('laddas inte heller på servern', () => {
		for (const gone of [
			'world-progress',
			'worldStage',
			'companion-presence',
			'companion-daily-question',
			'progressScene',
			'progressCompanionPlacement',
			'initialSceneBand',
			'companionRelationshipStage'
		]) {
			expect(server).not.toContain(gone);
		}
	});
});

describe('Balder', () => {
	it('står som en stillsam bild intill rubriken, utan pose- eller platslogik', () => {
		const hero = page.slice(page.indexOf('class="auth-hero"'), page.indexOf('</header>'));
		expect(hero).toContain('data-testid="balder-figure"');
		expect(hero).toContain('alt=""');
		expect(hero).toContain('aria-hidden="true"');
	});
});

describe('det som ska finnas kvar', () => {
	it('behåller periodvalen och de tre panelerna', () => {
		expect(page).toContain('<ProgressPeriodPicker');
		expect(page).toContain('id="progress-panel-insights"');
		expect(page).toContain('id="progress-panel-mood"');
		expect(page).toContain('id="progress-panel-development"');
	});
});
