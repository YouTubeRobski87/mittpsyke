// Akuthänvisningarna som visas i panelen Akut hjälp. Samma kontaktvägar som
// sidfotens kolumn "Vid akut läge". Uppgifterna är kontrollerade mot officiella
// källor 2026-12-25: 112 (SOS Alarm), Mind Självmordslinjen 90101 (mind.se,
// öppen dygnet runt), 1177 sjukvårdsrådgivning (1177.se, dygnet runt).
// Statiska värden: inget hämtas utifrån och inget kräver inloggning eller AI.

export type CrisisContact = {
	label: string;
	description: string;
	href: string;
	external?: boolean;
};

export const CRISIS_CONTACTS: readonly CrisisContact[] = [
	{
		label: 'Ring 112',
		description: 'Vid akut fara för liv eller hälsa.',
		href: 'tel:112'
	},
	{
		label: 'Mind Självmordslinjen 90101',
		description: 'Om du har tankar på att ta ditt liv. Öppet dygnet runt.',
		href: 'tel:90101'
	},
	{
		label: 'Ring 1177',
		description: 'Sjukvårdsrådgivning dygnet runt.',
		href: 'tel:1177'
	},
	{
		label: 'Stödlinjer.se',
		description: 'Fler stödlinjer och jourer att prata med.',
		href: 'https://stodlinjer.se',
		external: true
	}
] as const;
