import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	getAnalyticsCampaignFields,
	getAnalyticsLandingPageParams,
	getAnalyticsPageFields,
	getAnalyticsQrParams,
	getAnalyticsPageTitle,
	sanitizeAnalyticsHref,
	sanitizeAnalyticsPath,
	sanitizeAnalyticsReferrer,
	shouldLoadPageTracker
} from './analytics';
import {
	consumeDiaryCheckinPrefill,
	consumeDiaryPromptHandoff,
	writeDiaryPromptHandoff
} from './diary-draft';

const projectFile = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

function memoryStorage() {
	const values = new Map<string, string>();
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => values.set(key, value),
		removeItem: (key: string) => values.delete(key)
	};
}

describe('privacy-safe navigation and analytics', () => {
	it('hands a legacy diary prefill over once without a URL, then clears it', () => {
		// Snabbincheckningen som skrev prefillen är avvecklad; en redan
		// lämnad text ska ändå nå dagboken en gång och sedan vara borta.
		const storage = memoryStorage();
		storage.setItem('mittpsyke_diary_checkin_prefill', '  Ofarlig testtext  ');
		expect(consumeDiaryCheckinPrefill(storage)).toBe('Ofarlig testtext');
		expect(consumeDiaryCheckinPrefill(storage)).toBe('');
	});

	it('hands a write prompt (Spegelvattnets fråga) over once, separate from prefill text', () => {
		const storage = memoryStorage();
		writeDiaryPromptHandoff('  Vad vill du ta med dig från veckan?  ', storage);
		expect(consumeDiaryPromptHandoff(storage)).toBe('Vad vill du ta med dig från veckan?');
		// Engångsvärde: en andra läsning ger inget.
		expect(consumeDiaryPromptHandoff(storage)).toBe('');
		// Skild nyckel från den fria textprefillen.
		expect(consumeDiaryCheckinPrefill(storage)).toBe('');
	});

	it('skriver aldrig en tom eller bara-blanksteg-fråga till prompt-handoffen', () => {
		const storage = memoryStorage();
		writeDiaryPromptHandoff('   ', storage);
		expect(consumeDiaryPromptHandoff(storage)).toBe('');
	});

	it('strips query strings and fragments from GA page fields', () => {
		const fields = getAnalyticsPageFields(
			new URL('https://mittpsyke.se/dagbok/checkin?prefill=privat#skriv-sjalv')
		);
		expect(fields).toEqual({
			page_path: '/dagbok/checkin',
			page_location: 'https://mittpsyke.se/dagbok/checkin'
		});
		expect(JSON.stringify(fields)).not.toContain('privat');
	});

	it('strips query strings and fragments from the GA referrer', () => {
		expect(
			sanitizeAnalyticsReferrer('https://mittpsyke.se/sok?q=privat-sokning#traff')
		).toBe('https://mittpsyke.se/sok');
		expect(sanitizeAnalyticsReferrer('')).toBe('');
		expect(sanitizeAnalyticsReferrer('inte-en-url')).toBe('');
	});

	it('sätter en sanerad sidkontext på gtag så dl/dr aldrig bär query eller hash', () => {
		// gtag bifogar annars window.location (med query/hash) som dl på varje
		// event. Söktext och samtals-id fick inte läcka den vägen. Kontexten
		// sätts både före page_view och före vanliga event.
		const analytics = projectFile('./analytics.ts');
		expect(analytics).toContain('function setSanitizedPageContext(');
		expect(analytics).toMatch(/setSanitizedPageContext\(gtag, url\);\s*gtag\('event', 'page_view'/);
		expect(analytics).toMatch(
			/setSanitizedPageContext\(gtag, new URL\(window\.location\.href\)\);\s*gtag\('event', eventName/
		);
		// Kontexten sätter både page_location och page_referrer, och referrern
		// saneras med samma funktion som testas ovan.
		expect(analytics).toMatch(/gtag\('set', \{\s*page_location,\s*page_referrer:/);
		expect(analytics).toContain('sanitizeAnalyticsReferrer(document.referrer)');
	});

	it('bevarar kampanjen som egna GA-fält när sidadressen saneras', () => {
		// Sedan page_location saneras (28d3d478) kom varje kampanjbesök fram som
		// (direct): utm_* försvann ur dl och gtag skickar inga cs/cm/cn själv.
		const url = new URL(
			'https://mittpsyke.se/tiktok?utm_source=tiktok&utm_medium=paid&utm_campaign=host&utm_term=angest&utm_content=video_a&utm_id=42&gclid=KLICKID&q=privat#frag'
		);

		expect(getAnalyticsPageFields(url).page_location).toBe('https://mittpsyke.se/tiktok');
		expect(getAnalyticsCampaignFields(url)).toEqual({
			campaign_source: 'tiktok',
			campaign_medium: 'paid',
			campaign_name: 'host',
			campaign_term: undefined,
			campaign_content: 'video_a',
			campaign_id: undefined
		});
		// Klick-id, övriga parametrar och fragment följer aldrig med.
		const sent = JSON.stringify(getAnalyticsCampaignFields(url));
		expect(sent).not.toMatch(/KLICKID|privat|frag/);
	});

	it('bevarar tillåtna QR-källor och utesluter råa och URL-kodade markörer', () => {
		expect(getAnalyticsQrParams(' flyer ')).toEqual({ src: 'flyer' });
		for (const src of ['f7syntheticmarker', 'person%40example.invalid', 'flyer/person']) {
			expect(getAnalyticsQrParams(src)).toEqual({});
			const url = new URL('https://mittpsyke.se/qr?src=' + src + '&utm_source=' + src);
			expect(getAnalyticsQrParams(url.searchParams.get('src'))).toEqual({});
			expect(getAnalyticsCampaignFields(url).campaign_source).toBeUndefined();
		}
		expect(shouldLoadPageTracker('/qr')).toBe(false);
	});

	it('nollställer kampanjfälten på sidor utan kampanj och släpper inget som liknar e-post', () => {
		// undefined (inte null eller '') är det som får gtag att ta bort ett
		// tidigare satt fält, så landningssidans kampanj inte följer med vidare.
		const empty = getAnalyticsCampaignFields(new URL('https://mittpsyke.se/guider'));
		expect(Object.keys(empty)).toHaveLength(6);
		expect(Object.values(empty).every((value) => value === undefined)).toBe(true);

		const unsafe = getAnalyticsCampaignFields(
			new URL(`https://mittpsyke.se/?utm_source=namn%40example.com&utm_campaign=${'x'.repeat(300)}`)
		);
		expect(unsafe.campaign_source).toBeUndefined();
		expect(unsafe.campaign_name).toBeUndefined();

		// Fälten sätts i samma 'set' som den sanerade sidkontexten, så även ett
		// event före page_view (chat_open på /chat) bär kampanjen.
		const analytics = projectFile('./analytics.ts');
		expect(analytics).toMatch(
			/gtag\('set', \{\s*page_location,\s*page_referrer:[^}]*\.\.\.getAnalyticsCampaignFields\(url\)\s*\}\)/
		);
	});

	describe('chattens hälsoämne når aldrig GA', () => {
		// /chat/angest bar tidigare en Google Ads-konvertering (ads_conversion_Ångest_1)
		// via en GA4-regel på sökvägen. GA ska bara se att chatten öppnades.
		const TOPIC_SLUGS = ['angest', 'depression', 'tvangstankar', 'stress', 'relationer', 'somn', 'Trauma'];
		const TOPIC_WORDS = /angest|ångest|depression|tvangstankar|tvångstankar|trauma|relationer|somn|sömn/i;
		const CHAT_TITLE = 'Samtalsstöd – chatta anonymt | MittPsyke';

		it('page_view: sökväg och sidadress blir /chat', () => {
			for (const slug of TOPIC_SLUGS) {
				const url = new URL(`https://mittpsyke.se/chat/${slug}?id=1#svar`);
				expect(sanitizeAnalyticsPath(url.pathname)).toBe('/chat');
				expect(getAnalyticsPageFields(url)).toEqual({
					page_path: '/chat',
					page_location: 'https://mittpsyke.se/chat'
				});
			}
		});

		it('referrer: en chattsida som föregående sida blir /chat', () => {
			for (const slug of TOPIC_SLUGS) {
				expect(sanitizeAnalyticsReferrer(`https://mittpsyke.se/chat/${slug}?id=1`)).toBe(
					'https://mittpsyke.se/chat'
				);
			}
		});

		it('sidtitel: dt och page_title bär inte ämnet', () => {
			// /chat/angest heter "Samtalsstöd för ångest – chatta anonymt".
			const topicTitle = 'Samtalsstöd för ångest – chatta anonymt | MittPsyke';
			expect(getAnalyticsPageTitle('/chat/angest', topicTitle)).toBe(CHAT_TITLE);
			expect(getAnalyticsPageTitle('/chat', 'Chatten')).toBe('Chatten');
			expect(getAnalyticsPageTitle('/guider/angest', 'Ångest | MittPsyke')).toBe('Ångest | MittPsyke');
		});

		it('landing_page_view: sökväg och titel saneras', () => {
			for (const slug of TOPIC_SLUGS) {
				const params = getAnalyticsLandingPageParams({
					page_path: `/chat/${slug}`,
					page_title: `Samtalsstöd för ${slug} | MittPsyke`
				});
				expect(params).toEqual({ page_path: '/chat', page_title: CHAT_TITLE });
				expect(JSON.stringify(params)).not.toMatch(TOPIC_WORDS);
			}
		});

		it('internal_link_clicked och home_cta_click: länkmålet blir /chat utan query', () => {
			for (const slug of TOPIC_SLUGS) {
				expect(sanitizeAnalyticsHref(`/chat/${slug}`)).toBe('/chat');
				expect(sanitizeAnalyticsHref(`/chat/${slug}?id=1#svar`)).toBe('/chat');
				expect(sanitizeAnalyticsHref(`https://mittpsyke.se/chat/${slug}`)).toBe('/chat');
				expect(sanitizeAnalyticsHref(`https://www.mittpsyke.se/chat/${slug}`)).toBe('/chat');
			}
			expect(sanitizeAnalyticsHref('/dagbok?action=new')).toBe('/dagbok');
			expect(sanitizeAnalyticsHref('https://stodlinjer.se/akut?x=1')).toBe('https://stodlinjer.se/akut');
		});

		it('lämnar andra sidor orörda, även de som liknar chattens adress', () => {
			expect(sanitizeAnalyticsPath('/chat')).toBe('/chat');
			expect(sanitizeAnalyticsPath('/chatta-anonymt')).toBe('/chatta-anonymt');
			expect(sanitizeAnalyticsPath('/guider/angest')).toBe('/guider/angest');
		});

		it('varje väg in i GA använder saneringen, och inget event bär ämne', () => {
			const analytics = projectFile('./analytics.ts');
			// Eventparametrar: inget topic-fält, inga ämnesbärande eventnamn.
			expect(analytics).not.toMatch(/\btopic\s*:/);
			expect(analytics).not.toMatch(/ai_chat_started_with_topic|ai_topic_shortcut_selected/);
			// dt/dl/dr: den globala sidkontexten sätter sanerad titel, adress och referrer.
			expect(analytics).toMatch(
				/gtag\('set', \{\s*page_location,\s*page_referrer:[^}]*page_title: getAnalyticsPageTitle\(url\.pathname, document\.title\)/
			);
			// page_view, landing_page_view, internal_link_clicked och home_cta_click.
			expect(analytics).toMatch(
				/gtag\('event', 'page_view', \{\s*\.\.\.getAnalyticsPageFields\(url\),\s*page_title: getAnalyticsPageTitle\(url\.pathname, document\.title\)/
			);
			expect(analytics).toContain("trackEvent('landing_page_view', getAnalyticsLandingPageParams(params))");
			expect(analytics).toContain('destination: sanitizeAnalyticsHref(params.destination)');
			expect(analytics).toContain('href: sanitizeAnalyticsHref(params.href)');
		});
	});

	describe('Rampify körs aldrig på chattens sidor', () => {
		// Rampify-skriptet skickar själv hela adressen vid laddning och vid varje
		// pushState och popstate, och läser document.referrer. Samma risk som
		// Ahrefs hade: i produktion fick Ahrefs /chat/angest som pageview.
		const analytics = projectFile('./analytics.ts');
		const layout = projectFile('../routes/+layout.svelte');

		it('laddas inte på /chat, /chat/angest eller /chat/depression', () => {
			for (const path of ['/chat', '/chat/angest', '/chat/depression', '/chat/tvangstankar', '/Chat/E']) {
				expect(shouldLoadPageTracker(path)).toBe(false);
			}
		});

		it('håller återblick och egna reflektioner fria från sidspårning', () => {
			for (const path of ['/framsteg', '/dashboard/reflektioner', '/dashboard/reflektioner/', '/dashboard/%72eflektioner']) {
				expect(shouldLoadPageTracker(path)).toBe(false);
			}
		});

		it('laddas fortfarande på publika innehållssidor', () => {
			for (const path of ['/', '/guider', '/guider/angest', '/blogg', '/om-mittpsyke', '/chatta-anonymt']) {
				expect(shouldLoadPageTracker(path)).toBe(true);
			}
		});

		it('skriptet laddas bara efter samtycke och kontroll av sökvägen', () => {
			expect(analytics).toMatch(
				/function loadRampifyScript\(\) \{\s*if \(!browser \|\| !ANALYTICS_ENABLED \|\| !hasAnalyticsConsent\(\)\) return;\s*if \(!shouldLoadPageTracker\(window\.location\.pathname\)\) return;[\s\S]*?document\.head\.appendChild\(script\)/
			);
			expect(analytics).toContain("script.src = RAMPIFY_SCRIPT_SRC;");
			// Skriptet laddas från trackPageView, som bara körs efter samtycke och
			// aldrig under en hel sidladdning till en känslig sida.
			expect(analytics).toMatch(
				/export function trackPageView[\s\S]*?\|\| fullNavigationPending\) return;\s*void sendPageView\(url\);[\s\S]*?loadRampifyScript\(\);/
			);
		});

		it('en sida där Rampify redan körs går till chatten med en hel sidladdning', () => {
			// Länkklick fångas i capture-fasen, före SvelteKits pushState.
			expect(layout).toContain("window.addEventListener('click', handleTrackerBoundaryClick, true)");
			expect(layout).toContain("window.addEventListener('auxclick', handleTrackerBoundaryClick, true)");
			expect(layout).toMatch(
				/if \(!needsTrackerFreeNavigation\(destination\)\) return;\s*event\.preventDefault\(\);/
			);
			expect(analytics).toMatch(
				/export function needsTrackerFreeNavigation[\s\S]*?document\.getElementById\(RAMPIFY_SCRIPT_ID\) !== null/
			);
			// goto(), formulär och bakåt/framåt. Analysen tystas under omladdningen,
			// annars ger bakåt in i chatten dubbla page_view.
			expect(layout).toMatch(
				/beforeNavigate\([\s\S]*?needsTrackerFreeNavigation\(to\.url\)\) return;\s*markFullNavigationPending\(\);/
			);
			expect(analytics).toMatch(/export function trackPageView[\s\S]*?\|\| fullNavigationPending\) return;/);
			expect(analytics).toMatch(/export function trackEvent[\s\S]*?\|\| fullNavigationPending\) return;/);
		});

		it('bakåt/framåt in på en känslig sida stoppar Rampifys egna händelser', () => {
			// Adressen är redan känslig när popstate, pagehide och visibilitychange
			// kommer. Capture-lyssnarna körs före Rampifys och stoppar händelsen.
			// Beteendet prövas i riktig Chromium i rampify-history-privacy.browser.test.ts.
			expect(analytics).toContain("window.addEventListener('popstate', onPopState, true)");
			expect(analytics).toContain("window.addEventListener('pagehide', onHide, true)");
			expect(analytics).toContain("document.addEventListener('visibilitychange', onHide, true)");
			expect(analytics).toMatch(
				/const onPopState = [\s\S]*?if \(!isTrackerOnSensitivePage\(\) && !isTrackerRunningWithoutConsent\(\) && !isAnalyticsOnReflectionPage\(\)\) return;\s*event\.stopImmediatePropagation\(\);\s*markFullNavigationPending\(\);\s*window\.location\.reload\(\);/
			);
			expect(layout).toContain('const removeTrackerPrivacyBoundary = installTrackerPrivacyBoundary();');
		});

		it('känsliga sidor ger nästa sida bara ursprunget som referrer', () => {
			expect(layout).toMatch(
				/\{#if !shouldLoadPageTracker\(page\.url\.pathname\)\}[\s\S]*?<meta name="referrer" content="strict-origin" \/>/
			);
		});
	});

	describe('ingen sökfråga från /sok når Rampify', () => {
		// I produktion fick Ahrefs /sok?q=<söktext> som pageview-adress, som
		// x-link-click-mål, vid bakåt och som referrer på nästa sida. Rampify
		// läser adressen på samma sätt och har samma gräns.
		const layout = projectFile('../routes/+layout.svelte');
		const pathOf = (href: string) => new URL(href, 'https://mittpsyke.se').pathname;

		it('laddas inte på /sok, oavsett query', () => {
			for (const href of ['/sok', '/sok?q=ångest', '/sok?q=testfras_ahrefs', '/sok?q=x&utm_source=y', '/SOK?q=x']) {
				expect(shouldLoadPageTracker(pathOf(href))).toBe(false);
			}
		});

		it('laddas fortfarande på publika sidor, även de som liknar /sok', () => {
			for (const href of ['/guider', '/guider/sovproblem', '/sokord', '/blogg?page=2']) {
				expect(shouldLoadPageTracker(pathOf(href))).toBe(true);
			}
		});

		it('publik sida → /sok: länkar och GET-formulär blir hel sidladdning före Rampify', () => {
			// Länkklick går via samma gräns som chatten (needsTrackerFreeNavigation
			// bygger på shouldLoadPageTracker). Sökfältet i headern är ett GET-formulär.
			expect(layout).toContain("window.addEventListener('submit', handleTrackerBoundarySubmit, true)");
			expect(layout).toMatch(
				/function handleTrackerBoundarySubmit[\s\S]*?form\.method\.toLowerCase\(\) !== 'get'[\s\S]*?if \(!needsTrackerFreeNavigation\(destination\)\) return;\s*event\.preventDefault\(\);/
			);
			expect(layout).toMatch(/<form class="mobile-search-panel" action="\/sok" method="GET">/);
		});

		it('/sok → publik sida: referrer bär aldrig sökfrågan', () => {
			// Meta-taggen gäller alla sidor där Rampify inte laddas, alltså även /sok.
			expect(shouldLoadPageTracker('/sok')).toBe(false);
			expect(layout).toMatch(
				/\{#if !shouldLoadPageTracker\(page\.url\.pathname\)\}[\s\S]*?<meta name="referrer" content="strict-origin" \/>/
			);
		});

		it('GA-fälten bär inte sökfrågan', () => {
			const url = new URL('https://mittpsyke.se/sok?q=testfras_ahrefs#traff');
			expect(getAnalyticsPageFields(url)).toEqual({
				page_path: '/sok',
				page_location: 'https://mittpsyke.se/sok'
			});
			expect(sanitizeAnalyticsReferrer(url.href)).toBe('https://mittpsyke.se/sok');
			expect(sanitizeAnalyticsHref('/sok?q=testfras_ahrefs')).toBe('/sok');
		});
	});

	it('keeps search text out of active URLs, caches, and analytics payloads', () => {
		const page = projectFile('../routes/sok/+page.svelte');
		const endpoint = projectFile('../routes/api/search/+server.ts');
		expect(page).toContain("fetch('/api/search', {");
		expect(page).not.toContain('/api/search?q=');
		expect(page).not.toMatch(/trackEvent\([\s\S]{0,160}query:\s*normalizedQuery/);
		expect(endpoint).not.toContain('TtlCache');
		expect(endpoint).toContain("'cache-control': 'no-store'");
	});

	it('does not build sensitive prefill query strings in active routes', () => {
		for (const path of ['../routes/spegelvattnet/+page.svelte']) {
			expect(projectFile(path)).not.toMatch(/checkin\?prefill=/);
		}
	});

	it('loads Rampify only through the consent-gated analytics code, and Ahrefs not at all', () => {
		const app = projectFile('../app.html');
		const analytics = projectFile('./analytics.ts');
		const hooks = projectFile('../hooks.server.ts');
		expect(app).not.toContain('rampify.dev/tracker.js');
		expect(app).not.toContain('analytics.ahrefs.com');
		expect(analytics).not.toContain('analytics.ahrefs.com');
		expect(hooks).not.toContain('analytics.ahrefs.com');
		expect(analytics).toContain('!hasAnalyticsConsent()');
	});
});

describe('det gamla forumet är inte publikt läsbart', () => {
	// Forumet finns inte längre, men trådar och svar gick att läsa via Supabase-API:t
	// med den publika nyckeln, inklusive user_id för inlägg som visats som anonyma.
	it('tar bort de publika läspolicyerna och all anon-behörighet', () => {
		const migration = projectFile('../../supabase/migrations/20260913120000_close_public_forum_access.sql');

		expect(migration).toContain('drop policy if exists "forum_threads_public_select" on public.forum_threads;');
		expect(migration).toContain('drop policy if exists "forum_replies_public_select" on public.forum_replies;');
		for (const table of ['forum_threads', 'forum_replies', 'forum_reports']) {
			expect(migration).toContain(`revoke all on table public.${table} from anon;`);
		}
		// Innehållet ska inte röras av migrationen.
		expect(migration).not.toMatch(/^\s*(delete|update|truncate)\b/im);
	});
});

describe('server-owned AI consent boundaries', () => {
	it('gates Spegelvattnet before diary content is loaded', () => {
		const source = projectFile('./server/spegelvattnet.ts');
		const consent = source.indexOf('hasWeeklySummaryAiConsent(supabase, userId)');
		const diaryRead = source.indexOf('await loadPosts(supabase, userId, weekStart)');
		expect(consent).toBeGreaterThan(-1);
		expect(diaryRead).toBeGreaterThan(consent);
	});

	it('does not accept privileged cron secrets from query strings', () => {
		for (const path of [
			'../routes/api/cron/guest-cleanup/+server.ts',
			'../routes/api/cron/reindex-search/+server.ts',
			'../routes/api/cron/spegelvattnet/+server.ts'
		]) {
			expect(projectFile(path)).not.toContain("searchParams.get('secret')");
		}
	});
});
