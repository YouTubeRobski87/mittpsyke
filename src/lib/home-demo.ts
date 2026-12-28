// Påhittade exempel för startsidans produktpresentation (startsidan 2.0,
// docs/planning/startsida-produktpresentation.md). Allt här är fiktivt, skrivet
// för hand och märks "Fiktivt exempel" eller "Fiktivt samtal" där det visas.
// Inget kommer från ett AI-anrop eller från någon riktig användare.
//
// Texterna ska spegla produkten som den fungerar i dag: gästens skrivyta på
// /skriv (GuestQuickEntry) och chattens ton enligt AI-instruktionerna
// (bekräftande, en öppen fråga, inga råd om behandling och inga löften).

/** Gästens skrivyta: samma rubrik och platshållare som GuestQuickEntry. */
export const HOME_DIARY_DEMO = {
	heading: 'Skriv av dig',
	placeholder: 'Skriv fritt. En mening räcker.',
	text: 'Det var mycket i huvudet i dag. Promenaden efter jobbet gav lite utrymme att tänka.',
	status: 'Lokalt utkast'
} as const;

/** Kortare exempel i heron, med samma skrivyta. */
export const HOME_HERO_DIARY_TEXT =
	'I dag tog jag en promenad. Det var skönt att få en stund för mig själv.';

/** Samma valfria startfraser som gästens skrivyta erbjuder ("Vill du ha hjälp att börja?"). */
export const HOME_DIARY_STARTERS = ['Så här känns det just nu', 'Det som tar mest plats idag'] as const;

export type HomeChatLine = { speaker: 'person' | 'ai'; text: string };

/** Fiktivt samtal. Repliken från AI ställer en öppen fråga och ger inga råd. */
export const HOME_CHAT_DEMO: readonly HomeChatLine[] = [
	{ speaker: 'person', text: 'Jag känner mig stressad fast jag inte har så mycket att göra.' },
	{
		speaker: 'ai',
		text: 'Det kan vara förvirrande när stressen inte har en tydlig orsak. När brukar du märka den mest?'
	},
	{ speaker: 'person', text: 'Mest på kvällen, när det blir tyst.' }
];

/** Skärmläsaren får veta vem som talar, eftersom bubblornas placering inte hörs. */
export const HOME_CHAT_SPEAKER_LABEL: Record<HomeChatLine['speaker'], string> = {
	person: 'Exempelperson:',
	ai: 'AI:'
};
