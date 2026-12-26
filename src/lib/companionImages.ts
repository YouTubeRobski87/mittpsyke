// srcset för Balders porträtt. Varianterna byggs av scripts/companion-variants.mjs.
// Bara porträttet (bear.png) har varianter; andra bilder får ingen srcset.
const PORTRAIT_SRC = '/images/avatars/presets/bear.png';
const PORTRAIT_ORIGINAL_WIDTH = 926;
const PORTRAIT_VARIANT_WIDTHS = [144, 288, 576] as const;

export function companionSrcset(src: string): string | undefined {
	if (src !== PORTRAIT_SRC) return undefined;
	const candidates = PORTRAIT_VARIANT_WIDTHS.map(
		(width) => `/images/avatars/presets/variants/bear-${width}.png ${width}w`
	);
	return [...candidates, `${src} ${PORTRAIT_ORIGINAL_WIDTH}w`].join(', ');
}

// Bildens visade bredd i CSS: avatarens storlek * 1.27 (se CompanionAvatar).
// xl är som störst 5rem (Återblick, desktop) -> 6.35rem. Övriga storlekar är
// som störst 2.75rem -> 3.5rem.
export function companionPortraitSizes(size: 'xs' | 'sm' | 'md' | 'lg' | 'xl'): string {
	return size === 'xl' ? '6.5rem' : '3.5rem';
}
