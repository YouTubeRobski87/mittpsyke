export type ProgressLowDataCopy = {
	heading: string;
	description: string;
};

// Bara texter som ingår i periodens analys, inte hela kontots historik.
export function getProgressLowDataCopy(textCount?: number): ProgressLowDataCopy {
	if (textCount === 0) {
		return {
			heading: 'Inga texter i periodens underlag',
			description: 'Du kan välja en annan period för att se om något återkommer där.'
		};
	}

	return {
		heading: 'Inget tydligt tema i den här perioden',
		description: textCount === undefined
			? 'Här kan du se teman som återkommer i dina sparade texter.'
			: textCount === 1
				? 'En anteckning med text ingår i återblicken för den valda perioden.'
				: `I återblicken för den valda perioden ingår ${textCount} anteckningar med text.`
	};
}
