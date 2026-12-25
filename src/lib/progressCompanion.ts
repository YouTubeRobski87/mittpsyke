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

/**
 * Solnedgångsscenen vid sjön på den publika startsidan: solen står lågt över
 * bergen, stugan är tänd och en person sitter vid lägerelden nere till
 * höger.
 */
export const PROGRESS_CABIN_LAKESIDE_SUNSET_SCENE_FALLBACK =
	'/images/scenes/progress-cabin-lakeside-afternoon-800.webp';
export const PROGRESS_CABIN_LAKESIDE_SUNSET_SCENE_SRCSET = [
	'/images/scenes/progress-cabin-lakeside-afternoon-800.webp 800w',
	'/images/scenes/progress-cabin-lakeside-afternoon-1200.webp 1200w',
	'/images/scenes/progress-cabin-lakeside-afternoon.webp 1672w'
].join(', ');

/**
 * Frilagd, bakåtvänd sittpose av Balder för den publika lägereldsscenen.
 * Den separata posen låter björnen följa personens blick ut över sjön utan
 * att ändra companion-preseten som används i den inloggade upplevelsen.
 */
export const PROGRESS_COMPANION_BEAR_BACK_SITTING_IMAGE =
	'/images/avatars/presets/bear-sitting-back.webp';

/** Frilagt porträttfoto av Balder för profilkorten. */
export const COMPANION_PORTRAIT_IMAGE = '/images/avatars/presets/bear.png';
