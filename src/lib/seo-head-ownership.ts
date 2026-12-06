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
	'/kbt',
	'/samtalsstod-utan-vantetid/samtalsstod-vid-trauma'
]);

const standaloneSocialUrlHead = new Set([
	'/qr',
	'/tiktok'
]);

const descriptionHead = new Set([
	'/anonyma-berattelser',
	'/anonyma-berattelser/dela',
	'/ansvar',
	'/ansvarsfull-ai',
	'/artiklar/soro',
	'/avregistrera',
	'/blogg',
	'/blogg/ai-hjalper-dig-bearbeta-kanslor',
	'/blogg/kbt-dagbok-vs-fri-journalforing',
	'/blogg/vad-ar-journalterapi',
	'/cookies-och-leverantorer',
	'/feedback',
	'/for-organisationer',
	'/guider-seo',
	'/guider-seo/[pillar]/[guide]',
	'/integritet',
	'/kontakt',
	'/kontakt-och-villkor',
	'/om-skaparen',
	'/redaktionell-metod',
	'/sa-arbetar-vi-med-innehall',
	'/sa-fungerar-mittpsyke',
	'/sa-hanterar-chatten-kriser',
	'/tillganglighet'
]);

const titleOnlyHead = new Set([
	'/admin',
	'/admin/radar',
	'/admin/stories',
	'/aterstall-losenord',
	'/checkin',
	'/dagars-avtryck/checkin',
	'/dashboard/installningar',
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
	const summary = summaryCardHead.has(id);
	const ownUrl = standaloneSocialUrlHead.has(id);
	const ownSocialText = fullSocial || chat || summary || ownUrl || id === '/guider-seo/[pillar]';
	const description = (ownSocialText && id !== '/4-7-8-andning-ovning') || descriptionHead.has(id);
	return {
		title: description || ownSocialText || titleOnlyHead.has(id),
		description,
		ogText: ownSocialText,
		ogType: fullSocial || chat || summary || id === '/blogg',
		ogUrl: fullSocial || ownUrl,
		twitterCard: fullSocial || summary,
		twitterText: fullSocial || chat,
		robots: privateRobotsHead.has(id)
	};
}
