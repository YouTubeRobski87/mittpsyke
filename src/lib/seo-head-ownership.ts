// Route IDs identify the page that renders these fields in its own head block.
// The root layout supplies only the complementary fields. Use route IDs so
// parameter changes and query strings keep the same ownership during navigation.
const completeSocialHead = new Set([
	'/angst',
	'/anonym-chatt',
	'/anonymt-samtalstod-online',
	'/chatta-anonymt',
	'/chatta-anonymt-med-nagon',
	'/chattstod-psykisk-ohalsa',
	'/guider',
	'/guider/[pillar]',
	'/guider/[pillar]/[guide]',
	'/hjalp-mot-oro-online',
	'/hjalp-vid-depression-online',
	'/ovningar',
	'/ovningar-mot-angest-online',
	'/ovningar/[tool]',
	'/prata-anonymt-online',
	'/psykiskt-stod-online',
	'/samtalsstod-utan-vantetid',
	'/stod-vid-ptsd-online',
	'/stod-vid-stress-online',
	'/share'
]);

const summaryCardHead = new Set([
	'/4-7-8-andning-ovning',
	'/andningsovningar-mot-angest',
	'/anonym-dagbok-online',
	'/digital-dagbok-for-maende',
	'/exponering-ovningar-mot-angest',
	'/guider/anonym-dagbok-online',
	'/guider/dagbok-och-reflektion',
	'/hjalp-vid-angest-online',
	'/humorsparning',
	'/journalforing',
	'/samtalsstod-utan-vantetid/samtalsstod-vid-trauma'
]);

const standaloneSocialUrlHead = new Set([
	'/qr',
	'/tiktok'
]);

const pageSocialText = new Set([
	'/anonyma-berattelser',
	'/ansvar',
	'/ansvarsfull-ai',
	'/feedback',
	'/for-organisationer',
	'/integritet',
	'/om-skaparen',
	'/redaktionell-metod',
	'/sa-hanterar-chatten-kriser',
	'/tillganglighet'
]);

const descriptionHead = new Set([
	...pageSocialText,
	'/anonyma-berattelser/dela',
	'/artiklar/soro',
	'/avregistrera',
	'/blogg',
	'/blogg/ai-hjalper-dig-bearbeta-kanslor',
	'/blogg/kbt-dagbok-vs-fri-journalforing',
	'/blogg/vad-ar-journalterapi',
	'/cookies-och-leverantorer',
	'/guider-seo',
	'/guider-seo/[pillar]/[guide]',
	'/kontakt',
	'/kontakt-och-villkor',
	'/sa-arbetar-vi-med-innehall',
	'/sa-fungerar-mittpsyke',
]);

const titleOnlyHead = new Set([
	'/admin',
	'/admin/radar',
	'/admin/stories',
	'/aterstall-losenord',
	'/checkin',
	'/dagars-avtryck/checkin',
	'/dashboard',
	'/dashboard/installningar',
	'/dashboard/reflektioner',
	'/dashboard/kvallsstugan',
	'/dev/sovlage',
	'/dev/varldsstadier',
	'/editor',
	'/framsteg',
	'/login',
	'/notiser',
	'/register'
]);

const privateRobotsHead = new Set([
	'/dashboard',
	'/dashboard/kvallsstugan',
	'/dagbok/checkin',
	'/framsteg',
	'/login',
	'/register'
]);

export function getPageHeadOwnership(routeId: string | null) {
	const id = routeId ?? '';
	const fullSocial = completeSocialHead.has(id);
	const chat = id === '/chat' || id === '/chat/[category]';
	const summary = summaryCardHead.has(id) || id === '/kbt';
	const ownUrl = standaloneSocialUrlHead.has(id);
	const ownSocialText = fullSocial || chat || summary || ownUrl || id === '/guider-seo/[pillar]';
	const description = (ownSocialText && id !== '/4-7-8-andning-ovning') || descriptionHead.has(id);
	return {
		title: description || ownSocialText || titleOnlyHead.has(id),
		description,
		ogText: ownSocialText || pageSocialText.has(id),
		ogType: fullSocial || chat || summary || id === '/blogg',
		ogUrl: fullSocial || ownUrl,
		twitterCard: fullSocial || summary,
		twitterText: fullSocial || chat || pageSocialText.has(id) || summaryCardHead.has(id),
		robots: privateRobotsHead.has(id)
	};
}
