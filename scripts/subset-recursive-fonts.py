#!/usr/bin/env python3
"""Skapar latinska delmängder av Recursive T/H och skriver @font-face-CSS.

Recursive är licensierat under SIL Open Font License 1.1, som tillåter
ändrade versioner (delmängder). Filerna i src/lib/assets/fonts/recursive/
genereras av det här skriptet från de fullständiga woff2-filerna, som finns i
git-historiken under static/assets/recursive/fonts/ (t.ex. commit 55e757b3).

  pip install fonttools brotli
  python3 scripts/subset-recursive-fonts.py <katalog med recursive-t/ och recursive-h/>

Teckenurvalet täcker svenska (åäö), övriga västeuropeiska språk (Latin-1),
Latin Extended-A (namn och lånord), typografisk interpunktion (– — ” … •),
euro, pilar, boxtecken och vanliga symboler som ✓ och ★. Tecken utanför
urvalet, t.ex. emojis, ritas med systemets typsnitt, precis som i dag.
Standardfunktionerna (kerning, ligaturer, diakritiska tecken, bråk) behålls.
Stilistiska alternativ (ss01–ss20) som sajten inte använder tas bort.
"""
import pathlib
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / 'src/lib/assets/fonts/recursive'
CSS_OUT = ROOT / 'src/lib/styles/recursive-fonts.css'

UNICODE_RANGE = (
	'U+0000-00FF, U+0100-017F, U+2000-206F, U+20AC, U+2122, U+2190-21FF, '
	'U+2212, U+2215, U+2500-25FF, U+2600-27BF, U+FEFF, U+FFFD'
)

# (familj, filprefix, [(vikt, stilnamn)])
FACES = [
	('Recursive T', 'RecursiveT', [
		(200, 'ExtraLight'), (300, 'Light'), (350, 'Book'), (400, 'Regular'), (500, 'Medium'),
		(600, 'SemiBold'), (700, 'Bold'), (800, 'ExtraBold'), (900, 'Black'), (950, 'ExtraBlack'),
	]),
	('Recursive H', 'RecursiveH', [
		(300, 'Light'), (400, 'Regular'), (500, 'Medium'), (600, 'SemiBold'), (700, 'Bold'),
		(800, 'ExtraBold'), (850, 'Heavy'), (900, 'Black'), (950, 'ExtraBlack'),
	]),
]


def parse_ranges(text: str) -> set[int]:
	codepoints: set[int] = set()
	for part in text.split(','):
		value = part.strip()[2:]
		if '-' in value:
			start, end = value.split('-')
			codepoints.update(range(int(start, 16), int(end, 16) + 1))
		else:
			codepoints.add(int(value, 16))
	return codepoints


def source_name(prefix: str, style: str, italic: bool) -> str:
	if not italic:
		return f'{prefix}-{style}.woff2'
	return f'{prefix}-{"Regular" if style == "Regular" else style}Italic.woff2'


def font_display(prefix, weight, italic):
	# Brödtexten (Recursive T, 400, rak) använder optional, som tidigare i
	# static/assets/recursive/fonts.css. Den förladdas i +layout.svelte och
	# används om den hinner fram före första målningen. Annars behålls
	# reservtypsnittet på den sidvisningen, så att texten inte bryts om (CLS).
	if prefix.endswith('T') and weight == 400 and not italic:
		return 'optional'
	return 'swap'


def main() -> None:
	if len(sys.argv) != 2:
		sys.exit(__doc__)
	source_dir = pathlib.Path(sys.argv[1])
	OUT_DIR.mkdir(parents=True, exist_ok=True)
	unicodes = parse_ranges(UNICODE_RANGE)
	css = [
		'/* Genererad av scripts/subset-recursive-fonts.py. Ändra inte för hand.',
		'   Recursive, SIL Open Font License 1.1. Latinsk delmängd, se skriptet. */',
		'',
	]
	for family, prefix, styles in FACES:
		folder = source_dir / ('recursive-t' if prefix.endswith('T') else 'recursive-h')
		for weight, style in styles:
			for italic in (False, True):
				name = source_name(prefix, style, italic)
				font = TTFont(folder / name)
				options = subset.Options()
				options.flavor = 'woff2'
				options.name_IDs = ['*']
				options.name_languages = ['*']
				subsetter = subset.Subsetter(options)
				subsetter.populate(unicodes=unicodes)
				subsetter.subset(font)
				font.flavor = 'woff2'
				font.save(OUT_DIR / name)
				css += [
					'@font-face {',
					f"\tfont-family: '{family}';",
					f"\tsrc: url('../assets/fonts/recursive/{name}') format('woff2');",
					f'\tfont-weight: {weight};',
					f"\tfont-style: {'italic' if italic else 'normal'};",
					f'\tfont-display: {font_display(prefix, weight, italic)};',
					f'\tunicode-range: {UNICODE_RANGE};',
					'}',
					'',
				]
	CSS_OUT.parent.mkdir(parents=True, exist_ok=True)
	CSS_OUT.write_text('\n'.join(css))


if __name__ == '__main__':
	main()
