// Urvalet och godkännandet i "Det du har skrivit", i riktig Chromium.
//
// Syntetiska dagboksuppgifter och mockade svar: ingen riktig dagbok, ingen
// Supabase och inget AI-anrop. Varje förfrågan kortet gör registreras, och
// testet faller om en POST mot AI-endpointen skulle ske.
//
// Fixturen laddar appens riktiga src/app.css och sätter klassen dark på
// <html>, så färgtokens, fokusmarkeringen och .sr-only är appens egna och
// inte efterhärmade. Därför går kontrast att mäta på renderade pixlar.
//
// Det som mäts här går inte att mäta i en serverrendering: att den kompakta
// raden ligger kvar utan att täcka innehåll, akut hjälp eller tangentbords-
// fokus, att godkännandet går att nå utan att rulla förbi listan, att
// tryckytorna är 44 × 44 px, och att konturerna når 3:1.
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import tailwindcss from '@tailwindcss/vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build } from 'vite';
import { expect, it } from 'vitest';

const chrome = process.env.CHROME_BIN ?? (process.platform === 'win32'
	? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
	: '/usr/bin/google-chrome');

// Bredd, höjd och läge. 320 px är också WCAG:s omflödeskrav vid 400 % zoom på
// 1280 px. "kort" provar höjden under 520 px, "text200" provar 200 % textstorlek.
const CASES = [
	{ width: 320, height: 760, mode: 'full' },
	{ width: 390, height: 760, mode: 'full' },
	{ width: 768, height: 760, mode: 'full' },
	{ width: 1440, height: 760, mode: 'full' },
	{ width: 320, height: 480, mode: 'kort' },
	{ width: 390, height: 760, mode: 'text200' },
	// Kort skärm och 200 % text tillsammans. Raden är drygt 200 px hög vid den
	// textstorleken, så på en låg skärm skulle en fastnålad rad ta en
	// tredjedel av vyn. Kombinationen provas därför höjd för höjd, runt både
	// 30 %-gränsen och den gamla 520 px-brytpunkten.
	{ width: 390, height: 700, mode: 'text200rad' },
	{ width: 390, height: 667, mode: 'text200rad' },
	{ width: 390, height: 600, mode: 'text200rad' },
	{ width: 390, height: 521, mode: 'text200rad' },
	{ width: 390, height: 520, mode: 'text200rad' },
	{ width: 390, height: 480, mode: 'text200rad' },
	{ width: 320, height: 600, mode: 'text200rad' },
	{ width: 320, height: 480, mode: 'text200rad' },
	// Två fall som inte handlar om ett mått utan om ett beteende: att
	// fastnålningen följer vyn utan att fladdra, och att mätningen städar
	// efter sig när kortet avmonteras. Storlekarna är utgångsläget; de båda
	// ändrar vyn själva under körningen.
	{ width: 390, height: 760, mode: 'stabil' },
	{ width: 390, height: 760, mode: 'stadning' }
] as const;

it('urvalet och godkännandet är två steg, och raden täcker ingenting', async () => {
	const result = await build({
		configFile: false,
		logLevel: 'error',
		resolve: { alias: { '$lib': resolve('src/lib') } },
		plugins: [{
			name: 'period-summary-selection-fixture',
			enforce: 'pre',
			resolveId(id) {
				if (id === 'period-summary-fixture') return '\0' + id;
				if (id.endsWith('/supabase')) return '\0supabase-stub';
			},
			load(id) {
				if (id === '\0supabase-stub') return `
					export const supabase = {
						auth: {
							getSession: async () => ({ data: { session: { user: { id: 'konto-1' }, access_token: 'syntetisk' } } }),
							onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
						}
					};`;
				if (id === '\0period-summary-fixture') return `
					import '/src/app.css';
					import { mount, unmount, tick } from 'svelte';
					import Card from '/src/lib/components/progress/PeriodSummaryCard.svelte';

					const mode = new URLSearchParams(location.search).get('mode') || 'full';
					// Lägena som slutar på "rad" provar den kompakta raden på kort skärm
					// vid 200 % text. De kör radens hela batteri — läge, höjd, andel,
					// synlighet, fokusöverlapp, tryckytor, horisontellt flöde och att
					// allt går att rulla fram — men inte stegen efter urvalet, som inte
					// beror på skärmens höjd och redan provas i de sex andra fallen.
					const rowOnly = mode.endsWith('rad');

					// 40 syntetiska anteckningar spridda över 19 månader, som serverns
					// jämna urval ger för en dagbok som sträcker sig långt bakåt.
					const COUNT = 40;
					const entries = Array.from({ length: COUNT }, (unused, index) => {
						const date = new Date(Date.UTC(2027, 0, 1));
						date.setUTCDate(date.getUTCDate() - (COUNT - 1 - index) * 14);
						return {
							ref: index + 1,
							entryId: 'post-' + (index + 1),
							date: date.toISOString().slice(0, 10),
							mood: index % 3 === 0 ? null : 5 + (index % 6),
							// Fyra textformer, alla syntetiska. De tre första täcker de fall
							// där teckenantal inte räcker som mått på om texten klipps:
							// kort text med egna radbrytningar, kort text som aldrig
							// klipps, och kort text som bryts förbi två rader på en smal
							// skärm eller vid 200 % text.
							text:
								index === 0
									? 'Sov dåligt.\\nJobbet var tungt.\\nSaknar familjen.'
									: index === 1
										? 'Bra dag.'
										: index === 2
											? 'Lugn kväll hemma med te och en bok i soffan.'
											: 'Syntetisk anteckning ' + (index + 1) + '. Skriven för testet och finns inte i någon dagbok. Den är lång nog för att klippas till två rader i urvalet och behöva knappen Visa hela.'
						};
					});
					const preview = {
						snapshotId: 'syntetisk-ogonblicksbild',
						entries,
						entryCount: COUNT,
						availableCount: COUNT,
						excludedCount: 0,
						skippedCount: 0,
						capped: false,
						truncated: false,
						firstDate: entries[0].date,
						lastDate: entries[entries.length - 1].date
					};

					// Svaret på POST styrs av testet: normalt sker ingen POST alls, men
					// 403-fallet behöver ett mockat svar utan att något lämnar sidan.
					let postAnswer = null;
					const calls = [];
					const posted = [];
					window.fetch = async (url, init) => {
						const method = (init && init.method) || 'GET';
						calls.push(method + ' ' + String(url));
						if (method === 'POST') {
							if (!postAnswer) throw new Error('oväntat AI-anrop i testet');
							posted.push(JSON.parse(String(init.body)));
							const answer = postAnswer;
							postAnswer = null;
							return new Response(JSON.stringify(answer.body), { status: answer.status });
						}
						return new Response(JSON.stringify(preview), { status: 200 });
					};

					const assert = (ok, message) => { if (!ok) throw new Error(message); };
					// Texten måste vara appens egen innan något mäts. Laddas inte
					// typsnittet blir varje mått ett mått på maskinens systemtypsnitt,
					// och samma test ger olika svar på Windows och Linux.
					//
					// Snitten hämtas först när någon text behöver dem, så enbart
					// document.fonts.ready räcker inte här: ingenting är renderat ännu,
					// och löftet infrias direkt med noll laddade snitt. Kortet hinner
					// då mätas med reservtypsnittet, och eftersom ResizeObserver inte
					// når in i en underram i den här ramen rättas aldrig beslutet när
					// snittet kommer. Linux-CI föll på just det: raden fastnade som
					// statisk vid 390 × 700 trots att den rymdes. Därför begärs snitten
					// uttryckligen före monteringen.
					await Promise.all(
						['Recursive T', 'Recursive H'].flatMap((familj) =>
							[300, 400, 500, 600, 700, 800].flatMap((vikt) =>
								['', 'italic '].map((stil) => document.fonts.load(stil + vikt + ' 17px "' + familj + '"'))
							)
						)
					);
					await document.fonts.ready;
					const settle = async () => { await tick(); await new Promise((done) => setTimeout(done, 40)); await tick(); };
					const root = document.querySelector('main');
					const help = document.querySelector('#akut-hjalp');
					const byText = (label) => [...root.querySelectorAll('button')].find((node) => node.textContent.trim().startsWith(label));
					const sticky = () => root.querySelector('.period-summary-sticky');
					const consent = () => root.querySelector('.period-summary-confirmation input');
					const setChecked = (box, value) => { box.checked = value; box.dispatchEvent(new Event('change', { bubbles: true })); };
					const overlaps = (a, b) => a.bottom > b.top && a.top < b.bottom && a.right > b.left && a.left < b.right;

					// Kontrast på renderade pixlar, ur getComputedStyle.
					const channel = (value) => (value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4));
					const luminance = (color) => {
						const parts = String(color).match(/[\\d.]+/g);
						assert(parts && parts.length >= 3, 'kunde inte läsa färgen ' + color);
						if (parts.length > 3 && Number(parts[3]) < 1) throw new Error('genomskinlig färg går inte att mäta: ' + color);
						const [r, g, b] = parts.slice(0, 3).map((value) => channel(Number(value) / 255));
						return 0.2126 * r + 0.7152 * g + 0.0722 * b;
					};
					const contrast = (front, back) => {
						const a = luminance(front);
						const b = luminance(back);
						return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
					};
					const ratios = {};
					const needContrast = (name, front, back, least) => {
						const value = contrast(front, back);
						ratios[name] = Math.round(value * 100) / 100;
						assert(value >= least, 'kontrast ' + name + ': ' + ratios[name] + ':1, krävs ' + least + ':1');
					};

					// Tryckytan är det som går att klicka: etiketten för en kryssruta,
					// knappen själv för en knapp. Båda riktningarna mäts.
					// Samtyckesgrindens etikett och godkännandeknapp ingår: de är
					// rättade i ConsentGate och ska hållas på plats av ett påstående,
					// inte bara av ett loggat mätvärde.
					const TARGETS = '.period-summary-month-pick, .period-summary-month-toggle, .period-summary-entry-toggle, .period-summary-link, .period-summary-sticky button, .period-summary-confirmation, .period-summary-actions button, .consent-check, .consent-actions button';
					const measureTargets = (where) => {
						for (const node of root.querySelectorAll(TARGETS)) {
							if (node.hidden || node.offsetParent === null) continue;
							const box = node.getBoundingClientRect();
							assert(
								box.height >= 44 && box.width >= 44,
								'tryckyta i ' + where + ' (' + node.className + '): ' + Math.round(box.width) + ' × ' + Math.round(box.height) + ' px'
							);
						}
					};

					const focusables = () => [...root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
						.filter((node) => node.offsetParent !== null || node === document.activeElement);

					const noOverflow = (where) => {
						const page = document.documentElement;
						if (page.scrollWidth <= page.clientWidth) return;
						let worst = null;
						for (const node of document.querySelectorAll('*')) {
							const box = node.getBoundingClientRect();
							if (box.right <= page.clientWidth + 0.5) continue;
							if (!worst || worst.node.contains(node)) worst = { node, box };
						}
						const culprit = worst ? worst.node.tagName + '.' + worst.node.className + ' slutar vid ' + Math.round(worst.box.right) : 'okänt element';
						throw new Error('horisontellt överflöde: ' + where + ' (' + page.clientWidth + 'px) - ' + culprit);
					};

					// Ber föräldern ändra ramens storlek och väntar tills den nya vyn
					// är målad. Ett barn kan inte ändra sin egen innerHeight.
					const satStorlek = (w, h) => new Promise((klar, fel) => {
						const pa = (handelse) => {
							if (handelse.data && handelse.data[0] === 'storlek-klar') {
								clearTimeout(klocka);
								removeEventListener('message', pa);
								klar();
							}
						};
						const klocka = setTimeout(() => {
							removeEventListener('message', pa);
							fel(new Error('föräldern svarade inte på storlek ' + w + 'x' + h));
						}, 4000);
						addEventListener('message', pa);
						parent.postMessage(['storlek', w, h], location.origin);
					}).then(() => {
						// Headless Chrome levererar inget resize-event till en ram som
						// föräldern ändrar storlek på — uppmätt noll händelser under
						// hela svepet, trots att innerHeight ändras. Händelsen sänds
						// därför här. Lyssnaren den väcker är komponentens egen, och
						// att den finns och tas bort provas i läget "stadning".
						dispatchEvent(new Event('resize'));
					});

					const lasRaden = () => {
						const rad = sticky();
						const box = rad.getBoundingClientRect();
						return { pos: getComputedStyle(rad).position, hojd: Math.round(box.height), vy: innerHeight };
					};

					try {
					huvud: {
						if (mode === 'stabil') {
							mount(Card, { target: root, props: { accountId: 'konto-1' } });
							await settle();
							byText('Sammanfatta mina anteckningar').click();
							await settle();

							// Regeln: ryms raden inom 30 % av vyn och skärmen inte är
							// låg, ska den vara fastnålad. Annars ligger den i flödet.
							const vantat = (hojd, vy) => (vy > 520 && hojd <= vy * 0.3 ? 'sticky' : 'static');
							const byten = [];
							let forra = null;
							const prova = async (vad) => {
								await settle();
								const ett = lasRaden();
								// Samma mätning två gånger med en målning emellan: ett
								// värde som ändrar sig av sig självt är ett fladder.
								await settle();
								const tva = lasRaden();
								assert(
									ett.pos === tva.pos && ett.hojd === tva.hojd,
									'läget står stilla vid ' + vad + ': ' + ett.pos + '/' + ett.hojd + ' sedan ' + tva.pos + '/' + tva.hojd
								);
								assert(
									tva.pos === vantat(tva.hojd, tva.vy),
									'rätt läge vid ' + vad + ': ' + tva.pos + ', rad ' + tva.hojd + 'px av ' + tva.vy
								);
								if (forra !== null && forra !== tva.pos) byten.push(vad + ' ' + forra + '->' + tva.pos);
								forra = tva.pos;
								return tva;
							};

							// Höjden svepas förbi gränsen och tillbaka igen. Samma höjd
							// ska ge samma läge oavsett från vilket håll man kommer.
							// Gränsen räknas ut ur radens uppmätta höjd i stället för att
							// skrivas in: med ett annat typsnitt ligger den någon
							// annanstans, och fasta tal gav noll passager i Linux-CI.
							document.documentElement.style.fontSize = '34px';
							await settle();
							const radhojd = sticky().offsetHeight;
							const grans = Math.ceil(radhojd / 0.3);
							assert(grans - 90 > 520, 'svepet håller sig ovanför 520 px-regeln: ' + (grans - 90));
							ratios['gräns för fastnålning'] = radhojd + 'px rad ger ' + grans + 'px vy';
							const hojder = [grans + 90, grans + 40, grans + 10, grans + 2, grans, grans - 1, grans - 10, grans - 40, grans - 90,
								grans - 40, grans - 10, grans - 1, grans, grans + 2, grans + 10, grans + 40, grans + 90];
							for (const h of hojder) {
								await satStorlek(390, h);
								await prova('höjd ' + h);
							}
							assert(byten.length === 2, 'ett byte ned och ett upp, inget fladder: ' + byten.join(', '));

							// Bredden svepas vid fast höjd. Raden blir högre på smal
							// skärm, så läget får byta — men bara en gång.
							const forreByten = byten.length;
							for (const w of [390, 360, 330, 320, 330, 360, 390]) {
								await satStorlek(w, 700);
								await prova('bredd ' + w);
							}
							assert(byten.length - forreByten <= 2, 'högst ett byte ned och ett upp över bredden: ' + byten.slice(forreByten).join(', '));

							// Textstorleken svepas vid en vy där raden hinner passera
							// gränsen: 68 px av 640 är 11 %, 203 px av 640 är 32 %.
							await satStorlek(390, 640);
							const forreText = byten.length;
							for (const storlek of [17, 20, 24, 28, 31, 34, 31, 28, 24, 20, 17]) {
								document.documentElement.style.fontSize = storlek + 'px';
								// I en riktig webbläsare väcks mätningen av iakttagaren på
								// raden. Den här ramen får inga ResizeObserver-anrop alls:
								// uppmätt noll, trots att radens höjd gick från 203 px till
								// 68 px. Mätningen väcks därför genom komponentens andra
								// väg, fönsterlyssnaren. Begränsningen står i rapporten.
								dispatchEvent(new Event('resize'));
								await prova('text ' + storlek + 'px');
							}
							assert(byten.length - forreText <= 2, 'högst ett byte ned och ett upp över textstorleken: ' + byten.slice(forreText).join(', '));
							ratios['lägesbyten'] = byten.join(' | ') || 'inga';
							// Tillbaka till fallets egen storlek, så rapportraden heter
							// det som CASES säger.
							await satStorlek(390, 760);
							break huvud;
						}

						if (mode === 'stadning') {
							// Mätningen lyssnar på fönstret och iakttar raden. Båda ska
							// vara borta när kortet avmonteras, annars läcker varje
							// besök på sidan en lyssnare.
							const riktigObserver = window.ResizeObserver;
							let levande = 0;
							window.ResizeObserver = class extends riktigObserver {
								observe(...argument) { levande += 1; return super.observe(...argument); }
								disconnect() { levande -= 1; return super.disconnect(); }
							};
							const lagg = window.addEventListener.bind(window);
							const ta = window.removeEventListener.bind(window);
							let lyssnare = 0;
							window.addEventListener = (typ, ...rest) => { if (typ === 'resize') lyssnare += 1; return lagg(typ, ...rest); };
							window.removeEventListener = (typ, ...rest) => { if (typ === 'resize') lyssnare -= 1; return ta(typ, ...rest); };

							const instans = mount(Card, { target: root, props: { accountId: 'konto-1' } });
							await settle();
							byText('Sammanfatta mina anteckningar').click();
							await settle();
							assert(levande === 1, 'kortet iakttar raden: ' + levande);
							assert(lyssnare === 1, 'kortet lyssnar på fönstret: ' + lyssnare);

							await unmount(instans);
							await settle();
							assert(levande === 0, 'iakttagaren kopplas ned vid avmontering: ' + levande);
							assert(lyssnare === 0, 'fönsterlyssnaren tas bort vid avmontering: ' + lyssnare);
							assert(!root.querySelector('.period-summary'), 'kortet är borta ur dokumentet');

							window.ResizeObserver = riktigObserver;
							window.addEventListener = lagg;
							window.removeEventListener = ta;
							ratios['städning'] = 'iakttagare 0, lyssnare 0';
							break huvud;
						}

						mount(Card, { target: root, props: { accountId: 'konto-1' } });
						await settle();
						noOverflow('utgångsläge');

						byText('Sammanfatta mina anteckningar').click();
						await settle();
						assert(root.textContent.includes('Välj vad texten får bygga på'), 'urvalssteget visas');
						noOverflow('urval');

						// Månadskorten är hopfällda, så listan är kort från början.
						const months = root.querySelectorAll('.period-summary-month');
						assert(months.length >= 3, 'månadskort: ' + months.length);
						assert(
							[...root.querySelectorAll('.period-summary-entries-nested')].every((list) => list.hidden),
							'alla månader hopfällda från början'
						);

						// Raden nålas fast när den får plats, annars ligger den kvar i
						// flödet. Vilket som gäller mäts, men friheten är inte fri: ryms
						// raden inom 30 % av vyn och skärmen inte är låg, MÅSTE den vara
						// fastnålad. Annars skulle en regression kunna gömma sig bakom
						// den statiska reservvägen.
						window.scrollTo(0, 0);
						await settle();
						const position = getComputedStyle(sticky()).position;
						const atTop = sticky().getBoundingClientRect();
						const share = Math.round((atTop.height / innerHeight) * 1000) / 10;
						const where = Math.round(atTop.top) + '-' + Math.round(atTop.bottom) + ' av ' + innerHeight;
						ratios['raden ' + mode + ' ' + innerWidth + 'x' + innerHeight] =
							position + ' ' + where + ', ' + Math.round(atTop.height) + 'px, ' + share + '%';
						assert(position === 'sticky' || position === 'static', 'radens position: ' + position);
						if (innerHeight > 520 && atTop.height <= innerHeight * 0.3) {
							assert(position === 'sticky', 'raden nålas fast när den ryms: ' + position + ', ' + share + '%');
						}

						if (position === 'sticky') {
							// Fastnålad: syns direkt och tar högst 30 % av skärmen.
							assert(atTop.top >= 0 && atTop.bottom <= innerHeight + 1, 'raden syns utan att rulla: ' + where);
							assert(
								atTop.height <= innerHeight * 0.3,
								'fastnålad rad tar högst 30 % av skärmen: ' + Math.round(atTop.height) + 'px av ' + innerHeight + ' = ' + share + '%'
							);
							// Rullmarginalen måste vara större än raden, annars hamnar ett
							// fokuserat element under den. Mäts i stället för att antas.
							const gap = parseFloat(getComputedStyle(root.querySelector('.period-summary-month')).scrollMarginBlockEnd);
							ratios['rullmarginal ' + mode + ' ' + innerHeight] = Math.round(gap) + 'px mot rad ' + Math.round(atTop.height) + 'px';
							assert(gap > atTop.height, 'rullmarginalen räcker: ' + Math.round(gap) + 'px mot radens ' + Math.round(atTop.height) + 'px');
						} else {
							// I flödet: 30 %-taket gäller inte, men raden måste gå att
							// rulla fram i sin helhet, och den får inte skymma något —
							// den ligger ju i flödet, så den kan bara ta sin egen plats.
							sticky().scrollIntoView({ block: 'end' });
							await settle();
							const reached = sticky().getBoundingClientRect();
							assert(
								reached.top >= -1 && reached.bottom <= innerHeight + 1,
								'den statiska raden går att rulla fram helt: ' + Math.round(reached.top) + '-' + Math.round(reached.bottom) + ' av ' + innerHeight
							);
							assert(
								!overlaps(reached, root.querySelector('.period-summary-select').getBoundingClientRect()) ||
									reached.top >= root.querySelector('.period-summary-select').getBoundingClientRect().bottom - 1,
								'den statiska raden ligger efter urvalet, inte ovanpå'
							);
						}
						if (!mode.startsWith('text200')) {
							assert(atTop.height <= 96, 'raden är kompakt: ' + Math.round(atTop.height) + 'px');
						}
						assert(sticky().textContent.includes('40 av 40 valda'), 'raden visar antalet');
						assert(!sticky().querySelector('input'), 'inget samtycke i raden');

						// Raden får aldrig täcka den akuta hjälpen.
						window.scrollTo(0, document.documentElement.scrollHeight);
						await settle();
						assert(!overlaps(sticky().getBoundingClientRect(), help.getBoundingClientRect()), 'raden täcker akut hjälp');

						// Tangentbordsfokus hamnar aldrig under raden, hela vägen genom
						// urvalet. Ordningen följer dokumentet, så Tab och Shift+Tab går
						// igenom samma element i var sin riktning.
						const order = focusables();
						assert(order.length > 3, 'det finns något att tabba igenom: ' + order.length);
						assert(
							[...root.querySelectorAll('[tabindex]')].every((node) => node.getAttribute('tabindex') === '-1'),
							'inget positivt tabindex, så ordningen är dokumentets'
						);
						for (const node of order) {
							// Radens egna knappar ligger förstås i raden. De mäts för sig.
							if (sticky().contains(node)) continue;
							node.focus();
							assert(document.activeElement === node, 'gick att fokusera: ' + (node.className || node.tagName));
							node.scrollIntoView({ block: 'nearest' });
							await settle();
							const row = sticky().getBoundingClientRect();
							assert(!overlaps(row, node.getBoundingClientRect()), 'raden täcker fokus på ' + (node.className || node.tagName));
						}
						// Samma lista baklänges är Shift+Tab-ordningen.
						const backwards = [...order].reverse();
						backwards[0].focus();
						assert(document.activeElement === backwards[0], 'sista elementet går att nå');

						// Synlig fokusmarkering, mätt på appens egna stilar.
						const marker = byText('Granska urval');
						marker.focus();
						await settle();
						const focusStyle = getComputedStyle(marker);
						assert(marker.matches(':focus-visible'), 'fokusmarkeringen gäller för tangentbordsfokus');
						assert(parseFloat(focusStyle.outlineWidth) >= 2, 'fokusringen är minst 2 px: ' + focusStyle.outlineWidth);
						assert(focusStyle.outlineStyle !== 'none', 'fokusringen ritas: ' + focusStyle.outlineStyle);

						// Tryckytor och kontrast i urvalet.
						window.scrollTo(0, 0);
						await settle();
						measureTargets('urval');
						// Radfallen rapporterar här. Resten av batteriet gäller stegen
						// efter urvalet och provas i de sex ursprungliga fallen.
						if (!rowOnly) {
						const card = root.querySelector('.period-summary-month');
						const behind = getComputedStyle(root).backgroundColor;
						needContrast('månadskortets kontur', getComputedStyle(card).borderTopColor, behind, 3);
						needContrast('radens överkant', getComputedStyle(sticky()).borderTopColor, getComputedStyle(sticky()).backgroundColor, 3);
						needContrast('månadens antal', getComputedStyle(root.querySelector('.period-summary-month-toggle')).color, behind, 4.5);
						needContrast('radens antal', getComputedStyle(root.querySelector('.period-summary-sticky-count')).color, getComputedStyle(sticky()).backgroundColor, 4.5);

						// En månad går att fälla ut, läsa och välja i.
						const toggle = root.querySelector('.period-summary-month-toggle');
						toggle.click();
						await settle();
						assert(toggle.getAttribute('aria-expanded') === 'true', 'månaden är utfälld');
						const open = root.querySelector('.period-summary-entries-nested:not([hidden])');
						// Första månaden rymmer de två kortaste textformerna.
						assert(open && open.textContent.includes('Sov dåligt.'), 'anteckningen läsbar');
						measureTargets('utfälld månad');
						needContrast('anteckningens text', getComputedStyle(open.querySelector('.period-summary-entry-text')).color, behind, 4.5);
						const monthBox = root.querySelector('.period-summary-month-pick input');
						assert(monthBox.checked && !monthBox.indeterminate, 'hela månaden vald från början');
						setChecked(open.querySelector('input[type="checkbox"]'), false);
						await settle();
						assert(monthBox.indeterminate, 'månaden hamnar i mellanläge');
						assert(sticky().textContent.includes('39 av 40 valda'), 'antalet räknas ned');

						// Markera och avmarkera alla, och spärren vid minimigränsen.
						byText('Markera alla').click();
						await settle();
						assert(sticky().textContent.includes('40 av 40 valda'), 'alla markerade igen');
						byText('Avmarkera alla').click();
						await settle();
						assert(sticky().textContent.includes('0 av 40 valda'), 'alla avmarkerade');
						assert(byText('Granska urval').disabled, 'Granska urval låst under minimigränsen');
						byText('Markera alla').click();
						await settle();
						assert(sticky().textContent.includes('40 av 40 valda'), 'alla markerade');

						// Hela förhandsvisningen går att läsa. Texten klipps vid två rader
						// i urvalet, och teckenantal säger ingenting om när det händer:
						// en kort anteckning med egna radbrytningar klipps på varje
						// skärm, och vid 320 px och 200 % text rymmer två rader ett
						// tjugotal tecken. Svepet går igenom de fyra textformerna i de
						// två första månaderna, i varje skärmfall.
						const manader = [...root.querySelectorAll('.period-summary-month-toggle')];
						manader[1].click();
						await settle();
						const poster = [...root.querySelectorAll('.period-summary-entries-nested:not([hidden]) li')];
						assert(poster.length >= 4, 'de fyra textformerna syns: ' + poster.length);
						const urvalFore = sticky().textContent;
						let klippta = 0;
						for (const post of poster) {
							const text = post.querySelector('.period-summary-entry-text');
							const knapp = post.querySelector('button.period-summary-link');
							const vilken = text.textContent.trim().slice(0, 18);
							assert(knapp, 'varje anteckning har en knapp: ' + vilken);
							assert(knapp.getAttribute('aria-controls') === text.id && text.id, 'knappen pekar ut texten: ' + vilken);
							assert(knapp.getAttribute('aria-expanded') === 'false', 'hopfälld från början: ' + vilken);
							if (text.scrollHeight > text.clientHeight + 1) klippta += 1;
							knapp.focus();
							assert(document.activeElement === knapp, 'knappen nås med tangentbord: ' + vilken);
							const yta = knapp.getBoundingClientRect();
							assert(yta.height >= 44 && yta.width >= 44, 'knappens tryckyta ' + Math.round(yta.width) + 'x' + Math.round(yta.height) + ': ' + vilken);
							knapp.click();
							await settle();
							assert(knapp.getAttribute('aria-expanded') === 'true', 'utfälld: ' + vilken);
							assert(text.scrollHeight <= text.clientHeight + 1, 'hela texten syns utfälld: ' + text.scrollHeight + ' mot ' + text.clientHeight + ', ' + vilken);
							noOverflow('utfälld anteckning');
							knapp.click();
							await settle();
							assert(knapp.getAttribute('aria-expanded') === 'false', 'hopfälld igen: ' + vilken);
						}
						assert(klippta > 0, 'minst en av texterna klipps hopfälld, annars prövar svepet ingenting');
						ratios['klippta texter ' + mode] = klippta + ' av ' + poster.length;
						assert(sticky().textContent === urvalFore, 'utfällningen ändrade inte urvalet: ' + sticky().textContent);
						assert(!calls.some((anrop) => anrop.startsWith('POST')), 'ingen AI startade av utfällningen');
						manader[1].click();
						await settle();

						// Godkännandet nås utan att rulla förbi listan.
						const listBottom = root.querySelector('.period-summary-months').getBoundingClientRect().bottom + scrollY;
						byText('Granska urval').click();
						await settle();
						assert(root.textContent.includes('Det här skickas till OpenAI'), 'godkännandesteget visas');
						noOverflow('godkännande');
						assert(!sticky(), 'ingen kompakt rad i godkännandesteget');
						assert(!root.querySelector('.period-summary-month'), 'listan visas inte i godkännandet');
						const consentTop = consent().getBoundingClientRect().top + scrollY;
						assert(consentTop < listBottom, 'godkännandet ligger före listans slut: ' + Math.round(consentTop) + ' vs ' + Math.round(listBottom));
						const knappar = root.querySelector('.period-summary-actions').getBoundingClientRect();
						const knapparTop = knappar.top + scrollY;
						assert(consentTop < knapparTop, 'godkännandet ligger före knapparna: ' + Math.round(consentTop) + ' vs ' + Math.round(knapparTop));
						// Avståndet mäts mot listan, inte i pixlar och inte mot
						// dokumentet. Ett pixeltak mäter typsnittet: samma sida är
						// 2 823 px med Segoe UI, 3 146 px med appens eget Recursive och
						// 3 341 px med Linux reservtypsnitt. En andel av dokumentet går
						// att förbättra genom att lägga till innehåll efter flödet.
						// Kvoten mot listan kan inte det: täljaren ligger i
						// godkännandesteget, nämnaren är listans egen botten i
						// urvalssteget, och båda mäts i samma typsnitt. Kravet den
						// prövar är själva poängen med två steg — att godkännandet nås
						// med klart mindre rullning än listan kräver.
						//
						// Taket är två tredjedelar. Uppmätt 28,6–52,3 % över Windows och
						// Linux, 320–1440 px bredd och 100–200 % text. Marginalen är
						// tilltagen med flit: plattformarna bryter rader något olika
						// även med samma typsnittsfil — Linux lägger till upp till fem
						// enheter — och ett tak på hälften föll på den skillnaden i CI.
						const del = Math.round((consentTop / listBottom) * 1000) / 10;
						ratios['godkännandets läge ' + mode] = Math.round(consentTop) + 'px mot listans ' + Math.round(listBottom) + ' = ' + del + '%';
						assert(del <= 66, 'godkännandet nås inom två tredjedelar av listans rullning: ' + del + '%');
						measureTargets('godkännande');
						needContrast('samtyckestexten', getComputedStyle(root.querySelector('.period-summary-confirmation')).color, behind, 4.5);

						// Datumen i godkännandet gäller det markerade urvalet, inte hela
						// förhandsvisningen. Hela urvalet är med här.
						const processing = () => document.querySelector('#period-summary-processing').textContent.replace(/\\s+/g, ' ');
						const firstLabel = '4 juli 2025';
						const lastLabel = '1 januari 2027';
						assert(processing().includes(firstLabel), 'första datumet: ' + processing());
						assert(processing().includes(lastLabel), 'sista datumet: ' + processing());
						assert(processing().includes('de 40 anteckningar du har markerat'), 'antalet: ' + processing());

						// Listan med det som skickas är hopfälld och oföränderlig.
						const collapsed = () => document.querySelector('#period-summary-confirm-list');
						assert(collapsed().hidden, 'listan är hopfälld');
						byText('Visa de markerade anteckningarna').click();
						await settle();
						assert(!collapsed().hidden, 'listan går att öppna');
						assert(collapsed().querySelectorAll('li').length === 40, 'listan visar de markerade');
						assert(collapsed().querySelectorAll('input').length === 0, 'listan går inte att ändra i');
						byText('Dölj de markerade anteckningarna').click();
						await settle();

						// Skriv texten är låst utan samtycke.
						assert(byText('Skriv texten').disabled, 'Skriv texten låst utan samtycke');
						setChecked(consent(), true);
						await settle();
						assert(!byText('Skriv texten').disabled, 'samtycket öppnar knappen');

						// Bortval av båda yttersta anteckningarna: datum, antal, listan och
						// POST-ens omit ska alla gälla exakt det som är kvar.
						byText('Tillbaka till urvalet').click();
						await settle();
						assert(document.activeElement === byText('Granska urval'), 'fokus tillbaka på Granska urval');
						const cards = [...root.querySelectorAll('.period-summary-month')];
						const ensureOpen = async (card) => {
							const button = card.querySelector('.period-summary-month-toggle');
							if (button.getAttribute('aria-expanded') !== 'true') { button.click(); await settle(); }
						};
						await ensureOpen(cards[0]);
						await ensureOpen(cards[cards.length - 1]);
						const firstBoxes = cards[0].querySelectorAll('.period-summary-entries-nested input[type="checkbox"]');
						const lastBoxes = cards[cards.length - 1].querySelectorAll('.period-summary-entries-nested input[type="checkbox"]');
						setChecked(firstBoxes[0], false);
						setChecked(lastBoxes[lastBoxes.length - 1], false);
						await settle();
						assert(sticky().textContent.includes('38 av 40 valda'), 'två bortvalda: ' + sticky().textContent.trim());
						byText('Granska urval').click();
						await settle();
						assert(processing().includes('de 38 anteckningar du har markerat'), 'antalet efter bortval: ' + processing());
						assert(!processing().includes(firstLabel), 'första datumet borta: ' + processing());
						assert(!processing().includes(lastLabel), 'sista datumet borta: ' + processing());
						assert(processing().includes('18 juli 2025'), 'nytt första datum: ' + processing());
						assert(processing().includes('18 december 2026'), 'nytt sista datum: ' + processing());
						byText('Visa de markerade anteckningarna').click();
						await settle();
						assert(collapsed().querySelectorAll('li').length === 38, 'listan visar 38');
						assert(!collapsed().textContent.includes(firstLabel), 'bortvald post syns inte i listan');
						assert(!collapsed().textContent.includes(lastLabel), 'bortvald post syns inte i listan');
						byText('Dölj de markerade anteckningarna').click();
						await settle();
						assert(consent().checked === false, 'ändrat urval nollställer godkännandet');
						assert(byText('Skriv texten').disabled, 'knappen låst igen');

						// 403 ai-consent: vägarna ut finns kvar, inget godkännande ligger
						// kvar, och ingen ny generering startar av sig själv.
						setChecked(consent(), true);
						await settle();
						postAnswer = { status: 403, body: { reason: 'ai-consent' } };
						byText('Skriv texten').click();
						await new Promise((done) => setTimeout(done, 120));
						await settle();
						assert(posted.length === 1, 'exakt ett anrop gjordes: ' + posted.length);
						assert(posted[0].omit.length === 2, 'omit innehåller de två bortvalda: ' + JSON.stringify(posted[0].omit));
						assert(posted[0].omit.includes('post-1') && posted[0].omit.includes('post-40'), 'rätt id:n i omit: ' + JSON.stringify(posted[0].omit));
						assert(posted[0].confirmed === true, 'godkännandet skickades med');
						assert(typeof posted[0].snapshotId === 'string' && posted[0].snapshotId.length > 0, 'snapshotId skickades med');
						assert(root.textContent.includes('Innan AI skriver om dina anteckningar'), 'samtyckesgrinden visas');
						assert(byText('Tillbaka till urvalet'), 'tillbakavägen finns kvar vid 403');
						assert(byText('Avbryt'), 'avbrytvägen finns kvar vid 403');
						assert(!byText('Skriv texten'), 'ingen generering går att starta bakom grinden');
						assert(document.activeElement === document.querySelector('#period-summary-review-heading'), 'fokus flyttades till rubriken');
						assert(!root.querySelector('.period-summary-confirmation'), 'godkännandet visas inte bakom grinden');
						measureTargets('samtyckesgrind');
						// ConsentGate är en delad komponent som sju ställen använder.
						// measureTargets ovan har redan krävt 44 × 44 px av etiketten och
						// godkännandeknappen. Här mäts de dessutom ut i siffror, så att
						// marginalen till kravet går att läsa av i efterhand.
						const gate = root.querySelector('.consent-actions');
						const gateCheck = gate && gate.querySelector('.consent-check');
						const gateButton = gate && [...gate.querySelectorAll('button')].pop();
						const size = (node) => {
							const box = node.getBoundingClientRect();
							return Math.round(box.width) + '×' + Math.round(box.height);
						};
						assert(gateCheck && gateButton, 'hittade samtyckesgrindens ytor');
						ratios['grindens kryssrad ' + mode] = size(gateCheck);
						ratios['grindens knapp ' + mode] = size(gateButton);
						ratios['pekarläge'] = matchMedia('(pointer: coarse)').matches ? 'grov' : 'fin';
						// Texten ska vara appens egen. Laddas inte typsnittet mäter
						// testet maskinens systemtypsnitt i stället, och samma kod ger
						// olika svar på Windows och Linux. Det var orsaken till att
						// Linux-CI föll medan Windows var grönt.
						// Snitten laddas efter behov, så det räcker inte att fråga efter
						// en viss vikt: bara de vikter sidan faktiskt använder hämtas.
						const laddade = (familj) => [...document.fonts].filter((snitt) => snitt.family === familj && snitt.status === 'loaded').length;
						const fel = [...document.fonts].filter((snitt) => snitt.status === 'error').length;
						ratios['typsnitt'] = 'Recursive T ' + laddade('Recursive T') + ', Recursive H ' + laddade('Recursive H') + ', fel ' + fel;
						assert(laddade('Recursive T') > 0, 'appens brödtypsnitt är laddat, inte maskinens: ' + ratios['typsnitt']);
						assert(laddade('Recursive H') > 0, 'appens rubriktypsnitt är laddat: ' + ratios['typsnitt']);
						assert(fel === 0, 'inget typsnitt misslyckades: ' + ratios['typsnitt']);
						noOverflow('samtyckesgrind');
						await new Promise((done) => setTimeout(done, 150));
						assert(posted.length === 1, 'ingen ny generering startade av sig själv');

						// Grinden går att lämna utan att ge samtycket.
						byText('Tillbaka till urvalet').click();
						await settle();
						assert(root.textContent.includes('Välj vad texten får bygga på'), 'gick tillbaka utan samtycke');
						byText('Granska urval').click();
						await settle();
						assert(root.textContent.includes('Innan AI skriver om dina anteckningar'), 'grinden står kvar');
						byText('Avbryt').click();
						await settle();
						assert(byText('Sammanfatta mina anteckningar'), 'Avbryt lämnar flödet');

						// Escape går tillbaka till urvalet.
						byText('Sammanfatta mina anteckningar').click();
						await settle();
						byText('Granska urval').click();
						await settle();
						assert(root.textContent.includes('Det här skickas till OpenAI'), 'i godkännandet igen');
						document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
						await settle();
						assert(root.textContent.includes('Välj vad texten får bygga på'), 'Escape går tillbaka');

						// Inga tekniska tillstånd syns, och bara det väntade anropet skedde.
						for (const leak of ['syntetisk-ogonblicksbild', 'snapshotId', 'Testläge', 'confirmed=', 'omit=']) {
							assert(!root.textContent.includes(leak), 'läcker ' + leak);
						}
						assert(calls.filter((call) => call.startsWith('POST ')).length === 1, 'bara det mockade anropet: ' + calls.join(', '));

						}
					}
					parent.postMessage([innerWidth + 'x' + innerHeight + ' ' + mode, 'PASS ' + JSON.stringify(ratios)], location.origin);
					} catch (error) {
						parent.postMessage([innerWidth + 'x' + innerHeight + ' ' + mode, error.message], location.origin);
					}
				`;
			}
		}, tailwindcss(), svelte()],
		build: {
			write: false,
			target: 'esnext',
			rollupOptions: { input: 'period-summary-fixture', output: { inlineDynamicImports: true } }
		}
	});
	const output = Array.isArray(result) ? result[0] : result;
	if (!('output' in output)) throw new Error('Missing browser bundle');
	const js = output.output.find((entry) => entry.type === 'chunk')?.code;
	const cssAsset = output.output.find((entry) => entry.type === 'asset' && entry.fileName.endsWith('.css'));
	const css = cssAsset?.type === 'asset' ? cssAsset.source : undefined;
	if (!js || !css) throw new Error('Missing browser fixture assets');
	// Appens CSS pekar ut sina egna typsnittsfiler. Utan dem faller texten
	// tillbaka på det systemtypsnitt maskinen råkar ha — Segoe UI på Windows,
	// något bredare på Linux — och varje mått blir plattformsberoende. Filerna
	// ligger i bygget; de serveras nu på samma väg som CSS:en ber om.
	const fonts = new Map<string, Buffer>();
	for (const entry of output.output) {
		if (entry.type !== 'asset' || !entry.fileName.endsWith('.woff2')) continue;
		const data = entry.source;
		fonts.set('/' + entry.fileName, Buffer.isBuffer(data) ? data : Buffer.from(data as Uint8Array));
	}
	if (fonts.size === 0) throw new Error('Missing browser fixture fonts');
	const server = createServer((request, response) => {
		const path = request.url;
		if (path === '/fixture.js') return response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(js);
		if (path === '/fixture.css') return response.writeHead(200, { 'Content-Type': 'text/css' }).end(css);
		const font = path ? fonts.get(path) : undefined;
		if (font) return response.writeHead(200, { 'Content-Type': 'font/woff2' }).end(font);
		response.setHeader('Content-Type', 'text/html; charset=utf-8');
		response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; frame-src 'self'; connect-src 'self'");
		if (path?.startsWith('/component')) {
			// Appens egen uppsättning: klassen dark på <html>, appens CSS, och en
			// panel på --surface precis som kortet sitter på /framsteg.
			const big = path.includes('mode=text200');
			return response.end(`<!doctype html><html class="dark"><head><meta charset="utf-8">
				<link rel="stylesheet" href="/fixture.css">
				<style>
					/* Appens egen rotstorlek är 17px (app.css). 200 % är alltså 34px,
					   inte 32px: med 16px mätte fixturen en app som inte finns. */
					html { font-size: ${big ? '34px' : '17px'}; }
					body { margin: 0; background: hsl(var(--background)); color: hsl(var(--foreground)); }
					main { padding: 1rem; background: hsl(var(--surface)); }
					#akut-hjalp { margin: 1rem; font-size: 0.82rem; color: hsl(var(--muted-foreground)); }
				</style></head><body>
				<main></main>
				<p id="akut-hjalp">Vid akut fara ring 112. Mind Självmordslinjen 90101. Vårdråd 1177.</p>
				<script type="module" src="/fixture.js"></script></body></html>`);
		}
		if (path !== '/') return response.writeHead(404).end();
		return response.end(`<!doctype html><meta charset="utf-8"><output></output><script>
			const cases = ${JSON.stringify(CASES)};
			const frame = document.createElement('iframe');
			let index = 0;
			function nextCase() {
				frame.width = cases[index].width;
				frame.height = cases[index].height;
				frame.src = '/component?mode=' + cases[index].mode + '&n=' + index;
			}
			addEventListener('message', ({ origin, source, data }) => {
				if (origin !== location.origin || source !== frame.contentWindow) return;
				if (data[0] === 'storlek') {
					// Bara ramen ändras; sidan inuti behåller sitt tillstånd, så
					// stabilitetsprovet mäter samma monterade kort hela vägen.
					frame.width = data[1];
					frame.height = data[2];
					setTimeout(() => source.postMessage(['storlek-klar'], location.origin), 60);
					return;
				}
				document.querySelector('output').append(data.join(': ') + ' | ');
				if (++index < cases.length) nextCase();
			});
			nextCase();
			document.body.append(frame);
		</script>`);
	});
	const profile = await mkdtemp(join(tmpdir(), 'mittpsyke-period-summary-browser-'));
	try {
		await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
		const address = server.address();
		if (!address || typeof address === 'string') throw new Error('Missing browser test server address');
		const { stdout } = await promisify(execFile)(chrome, [
			'--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--no-default-browser-check',
			'--disable-background-networking', `--user-data-dir=${profile}`,
			'--dump-dom', '--timeout=90000', '--virtual-time-budget=85000', `http://127.0.0.1:${address.port}/`
		], { timeout: 180000 });
		// Mätvärdena skrivs ut. De är halva poängen med testet: kontrast,
		// radens läge och höjd, rullmarginalen och tryckytorna ska gå att läsa
		// av i efterhand utan att någon kör om det för hand.
		for (const line of stdout.split('\n')) if (line.includes(': PASS ')) console.log(line.trim());
		for (const item of CASES) expect(stdout).toContain(`${item.width}x${item.height} ${item.mode}: PASS`);
	} finally {
		await new Promise<void>((done) => {
			server.close(() => done());
			server.closeAllConnections();
		});
		if (dirname(resolve(profile)) !== resolve(tmpdir())) throw new Error('Unexpected browser profile path');
		await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
	}
}, 300000);
