// Framstegs flik och period i adressen, och länken tillbaka från Dagboken.

import { describe, expect, it } from 'vitest';
import {
	DEFAULT_PROGRESS_TAB,
	progressHref,
	progressReturnHref,
	readProgressPeriod,
	readProgressTab
} from '$lib/progress-url';

const params = (query: string) => new URLSearchParams(query);

describe('readProgressTab', () => {
	it('läser kända flikar', () => {
		expect(readProgressTab(params('tab=insights'))).toBe('insights');
		expect(readProgressTab(params('tab=mood'))).toBe('mood');
		expect(readProgressTab(params('tab=development'))).toBe('development');
	});

	it('låter gamla länkar till Min plats öppna standardfliken', () => {
		expect(readProgressTab(params('tab=place'))).toBeNull();
		expect(progressReturnHref(new URL('https://mittpsyke.se/framsteg?tab=place&period=90'))).toBe(
			'/framsteg?period=90'
		);
	});

	it('ger null för saknad eller okänd flik', () => {
		expect(readProgressTab(params(''))).toBeNull();
		expect(readProgressTab(params('tab=admin'))).toBeNull();
		expect(readProgressTab(null)).toBeNull();
	});
});

describe('readProgressPeriod', () => {
	it('läser perioder som går att välja', () => {
		expect(readProgressPeriod(params('period=30'))).toBe(30);
		expect(readProgressPeriod(params('period=90'))).toBe(90);
		expect(readProgressPeriod(params('period=180'))).toBe(180);
	});

	it('ger null för saknad eller ogiltig period', () => {
		expect(readProgressPeriod(params(''))).toBeNull();
		// 7 finns som typ men går inte att välja i Framsteg.
		expect(readProgressPeriod(params('period=7'))).toBeNull();
		expect(readProgressPeriod(params('period=90abc'))).toBeNull();
		expect(readProgressPeriod(undefined)).toBeNull();
	});
});

describe('progressHref', () => {
	it('utelämnar standardvärdena så att /framsteg betyder Mina insikter och 30 dagar', () => {
		expect(progressHref('insights', 30)).toBe('/framsteg');
	});

	it('skriver flik och period när de skiljer sig från standard', () => {
		expect(progressHref('mood', 30)).toBe('/framsteg?tab=mood');
		expect(progressHref('insights', 90)).toBe('/framsteg?period=90');
		expect(progressHref('development', 180)).toBe('/framsteg?tab=development&period=180');
	});
});

describe('DEFAULT_PROGRESS_TAB', () => {
	it('är Mina insikter för alla', () => {
		expect(DEFAULT_PROGRESS_TAB).toBe('insights');
	});
});

describe('progressReturnHref', () => {
	it('återskapar flik och period från Framstegs adress', () => {
		expect(progressReturnHref(new URL('https://mittpsyke.se/framsteg?tab=insights&period=90'))).toBe(
			'/framsteg?period=90'
		);
		expect(progressReturnHref(new URL('https://mittpsyke.se/framsteg?tab=development'))).toBe(
			'/framsteg?tab=development'
		);
	});

	it('ger vanliga /framsteg när användaren inte kom från Framsteg', () => {
		expect(progressReturnHref(null)).toBe('/framsteg');
		expect(progressReturnHref(new URL('https://mittpsyke.se/dagbok?tab=insights'))).toBe('/framsteg');
	});

	it('släpper aldrig igenom okända parametrar', () => {
		expect(
			progressReturnHref(new URL('https://mittpsyke.se/framsteg?tab=evil&period=999&next=https://x.se'))
		).toBe('/framsteg');
	});
});
