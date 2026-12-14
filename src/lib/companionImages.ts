// Begränsa till de PNG-filer som byggs av scripts/companion-variants.mjs.
// Bakifrånposen har redan en egen WebP och ska inte få nya bildadresser.
export function companionSrcset(src: string): string | undefined {
	const match = /^\/images\/avatars\/presets\/(bear(?:-sitting|-standing|-sleeping|-stretching)?)\.png$/.exec(src);
	if (!match) return undefined;

	const name = match[1];
	const candidates = [144, 288, 576].map(
		(width) => `/images/avatars/presets/variants/${name}-${width}.png ${width}w`
	);
	return [...candidates, `${src} ${name === 'bear' ? 926 : 768}w`].join(', ');
}
