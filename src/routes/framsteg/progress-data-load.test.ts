import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const route = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');

describe('Framsteg laddar komplett progressdata', () => {
	it('startar den samlade progressladdningen för inloggade besökare', () => {
		const onMountBlock = route.slice(
			route.indexOf('onMount(() => {'),
			route.indexOf('\n\t});', route.indexOf('onMount(() => {'))
		);

		expect(onMountBlock).toContain('void loadProgressData();');
		expect(onMountBlock).not.toContain('void loadMoodTimeline();');
	});

	it('hämtar bara måendetidslinjen, och bara med samtycke', () => {
		const loader = route.slice(
			route.indexOf('async function loadProgressData()'),
			route.indexOf('function maybeLoadInsights()')
		);

		expect(loader.match(/fetch\(/g)).toHaveLength(1);
		expect(loader).toMatch(/hasSensitiveDataConsent\s*\? await fetch\('\/api\/diary\/stats-timeline'/);
		expect(loader).toContain('applyMoodTimeline(moodTimeline);');
	});
});
