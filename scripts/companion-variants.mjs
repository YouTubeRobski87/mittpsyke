// Kör från projektroten med node scripts/companion-variants.mjs.
// Skapar mindre varianter av Balders porträtt (CompanionAvatar). Hela bildytan
// och alfakanalen behålls, så proportionerna är oförändrade. Originalet finns kvar
// och används som största kandidat i srcset.
// Ursprung: porträttdelen av PR #224; poserna i den PR:en hör till avvecklade ytor.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const root = 'static/images/avatars/presets';
await mkdir(`${root}/variants`, { recursive: true });

for (const width of [144, 288, 576]) {
	await sharp(`${root}/bear.png`)
		.resize({ width, withoutEnlargement: true })
		.png({ compressionLevel: 9 })
		.toFile(`${root}/variants/bear-${width}.png`);
}
