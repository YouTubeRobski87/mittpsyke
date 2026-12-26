/**
 * MittPsykes enda följeslagare. Björnen Balder är en bild, inget system: han har
 * inga nivåer, inget tillstånd och läser ingen användardata. Det finns inget val
 * att spara; ett äldre sparat val i user_metadata läses inte längre.
 */
export const COMPANION = {
	id: 'bear',
	name: 'Balder',
	speciesName: 'Björn',
	temperament: 'Lugn och stadig'
} as const;

/** Frilagt porträttfoto av Balder för profilkorten. */
export const COMPANION_PORTRAIT_IMAGE = '/images/avatars/presets/bear.png';
