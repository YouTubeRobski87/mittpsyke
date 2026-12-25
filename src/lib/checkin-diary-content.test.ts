import { describe, expect, it } from 'vitest';
import { CHECKIN_REFLECTION_HEADING } from '$lib/checkin-diary-content';

// Den guidade incheckningen och dess AI-reflektion är borttagna (renodling
// 2027 fas 2). Kvar är bara den historiska rubriken: dagboksinlägg som
// sparades med reflektionen ska fortfarande kunna skiljas från användarens
// egna ord, t.ex. när period-summary läser dem.
describe('historisk checkin-reflektion', () => {
	it('behåller rubriken exakt som den sparades i dagboken', () => {
		expect(CHECKIN_REFLECTION_HEADING).toBe('MittPsyke-reflektion:');
	});
});
