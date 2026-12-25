// Historiska värden för sparade kvällsincheckningar (evening_checkins).
// Incheckningsflödet och dess skrivväg är borttagna (renodling 2027 fas 2),
// men raderna finns kvar och visas i Framstegs "Kvällar över tid" och i
// kontoexporten. Id:n och etiketter måste därför förbli exakt som de var
// när värdena sparades - ett omdöpt id skulle ändra vad historiken betyder.

export const EVENING_THEMES = [
	{ id: 'racing_thoughts', label: 'Tankarna snurrar' },
	{ id: 'body_anxiety', label: 'Oro i kroppen' },
	{ id: 'loneliness', label: 'Känner mig ensam' },
	{ id: 'tomorrow', label: 'Orolig inför imorgon' },
	// Det här valet betyder inte "jag mår jättebra" utan är avsiktligt
	// mjukare, och det egna id:t skiljer det från de fyra som beskriver
	// något jobbigt.
	{ id: 'feeling_okay', label: 'Det är ändå okej' },
	{ id: 'other', label: 'Något annat' }
] as const;

export const EVENING_PARKING_BUCKETS = [
	{ id: 'tomorrow', label: 'Låta det vänta till imorgon' },
	{ id: 'small_step', label: 'Ta ett litet steg' },
	{ id: 'not_tonight', label: 'Inte lösa det ikväll' }
] as const;

// Samma steg, men för en kväll som inte bär på något att hantera. Egna id:n
// i stället för omdöpta etiketter, så att ett sparat värde betyder samma sak
// för alltid och historikvyn inte blandar ihop de två vägarna.
export const EVENING_CALM_PARKING_BUCKETS = [
	{ id: 'let_it_be', label: 'Låta kvällen vara som den är' },
	{ id: 'carry_it', label: 'Ta med mig det här till imorgon' },
	{ id: 'take_it_easy', label: 'Bara ta det lugnt' }
] as const;

export type EveningThemeId = (typeof EVENING_THEMES)[number]['id'];
export type EveningParkingBucket =
	| (typeof EVENING_PARKING_BUCKETS)[number]['id']
	| (typeof EVENING_CALM_PARKING_BUCKETS)[number]['id'];
