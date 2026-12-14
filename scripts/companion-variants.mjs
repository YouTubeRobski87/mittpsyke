// Kör från projektroten med node scripts/companion-variants.mjs.
// Behåll hela bildytan och alfakanalen så att poserna ligger kvar på samma plats.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const root = 'static/images/avatars/presets';
await mkdir(`${root}/variants`, { recursive: true });

for (const name of ['bear', 'bear-sitting', 'bear-standing', 'bear-stretching', 'bear-sleeping']) {
	for (const width of [144, 288, 576]) {
		await sharp(`${root}/${name}.png`)
			.resize({ width, withoutEnlargement: true })
			.png({ compressionLevel: 9 })
			.toFile(`${root}/variants/${name}-${width}.png`);
	}
}
