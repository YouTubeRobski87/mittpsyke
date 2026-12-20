import { browser, dev } from '$app/environment';
import { env } from '$env/dynamic/public';
import { CAMPAIGN_VALUES, isPrivateLocation, shouldLoadPageTracker } from '$lib/analytics-boundary';
export { shouldLoadPageTracker } from '$lib/analytics-boundary';
import { hasAnalyticsConsent } from '$lib/consent';
import {
	clearRampifyQueue,
	installRampifyQueue,
	queueRampifyConversion,
	type RampifyConversionLabel,
	type RampifyTarget
} from '$lib/rampify-conversion';
import type {
	ExerciseEndParams,
	ExerciseNextStepParams,
	ExerciseOpenedParams
} from '$lib/exercise-analytics';

type EventName =
	| 'page_view'
	| 'sign_up'
	| 'landing_page_view'
	| 'article_view'
	| 'guide_view'
	| 'sign_up_started'
	| 'sign_up_completed'
	| 'login_completed'
	| 'anonymous_write_started'
	| 'anonymous_write_completed'
	| 'diary_entry_created'
	| 'diary_entry_updated'
	| 'diary_entry_deleted'
	| 'forum_thread_created'
	| 'forum_reply_created'
	| 'chat_started'
	| 'chat_message_sent'
	| 'return_visit'
	| 'hero_cta_clicked'
	| 'internal_link_clicked'
	| 'search_used'
	| 'write_page_view'
	| 'write_started'
	| 'continue_from_write'
	| 'save_account_from_write'
	| 'temp_entry_saved'
	| 'register_cta_clicked'
	| 'continue_anonymous_clicked'
	| 'register_page_view'
	| 'temp_entry_preview_shown'
	| 'view_register_page'
	| 'registration_complete'
	| 'signup_completed'
	| 'first_diary_entry'
	| 'click_dagbok_cta'
	| 'horoscope_cta_clicked'
	| 'diary_page_opened_from_horoscope'
	| 'hero_cta_primary_click'
	| 'hero_cta_secondary_click'
	| 'view_chat_nudge'
	| 'click_chat_nudge'
	| 'home_cta_click'
	| 'click_start_anonymous'
	| 'scroll_to_how_it_works'
	| 'qr_landing_view'
	| 'qr_cta_primary_click'
	| 'qr_cta_secondary_click'
	| 'search_performed'
	| 'search_result_click'
	| 'diary_cta_click'
	| 'diary_guest_entry_started'
	| 'diary_guest_entry_saved'
	| 'account_offer_seen'
	| 'account_created_after_entry'
	| 'progress_view_opened'
	| 'returning_diary_user'
	| 'insight_opened'
	| 'chat_open'
	| 'first_message_sent'
	| 'starter_chip_clicked'
	| 'exercise_opened'
	| 'exercise_reached_end'
	| 'exercise_next_step_clicked';

type EventParams = Record<string, string | number | boolean>;
type ArticleViewParams = { article_slug: string; category: string };
type GuideViewParams = { guide_slug: string; category: string };
type LandingPageViewParams = { page_path: string; page_title: string };
type WordCountParams = { word_count: number };
type InternalLinkClickedParams = { destination: string };
type SearchUsedParams = { query_length: number };
type LandingPageEventParams = Record<string, string | number | boolean | null>;
type LandingPageEventPayload = {
	landingPageId: string;
	abTestId?: string | null;
	eventType: 'view' | 'conversion' | 'click';
	variant?: 'A' | 'B' | null;
	sessionId?: string | null;
	metadata?: LandingPageEventParams;
};

const PUBLIC_GA_MEASUREMENT_ID = env.PUBLIC_GA_MEASUREMENT_ID;
export const GA_MEASUREMENT_ID = PUBLIC_GA_MEASUREMENT_ID;
const PRODUCTION_HOSTS = new Set(['mittpsyke.se', 'www.mittpsyke.se']);
// Statistik körs bara i webbläsaren och bara på produktionsdomänen. På servern
// är den alltid avstängd; all spårning sker efter hydrering och samtycke.
export const ANALYTICS_ENABLED =
	Boolean(GA_MEASUREMENT_ID) && browser && PRODUCTION_HOSTS.has(window.location.hostname);
const LANDING_SESSION_STORAGE_KEY = 'mittpsyke:landing-session-id';
const FUNNEL_LANDING_VIEW_SESSION_KEY = 'mittpsyke:funnel-landing-page-viewed';
const AUTH_FUNNEL_SESSION_KEY = 'mittpsyke:auth-funnel-started';
const RETURN_VISIT_STORAGE_KEY = 'mittpsyke:last-analytics-visit-at';
const DAY_MS = 24 * 60 * 60 * 1000;
const AUTH_FUNNEL_MAX_AGE_MS = 60 * 60 * 1000;
const GTAG_SCRIPT_ID = 'mittpsyke-gtag';
const RAMPIFY_SCRIPT_ID = 'mittpsyke-rampify';
const RAMPIFY_SCRIPT_SRC = 'https://www.rampify.dev/tracker.js';
const RAMPIFY_SITE_ID = 'a701c11a-3f96-4513-a7b2-812881c6ec8c';

let analyticsInitialized = false;
let analyticsInitPromise: Promise<boolean> | null = null;
let gtagScriptPromise: Promise<void> | null = null;
let consentDefaultSet = false;
// Senast satta, sanerade sidadress. Blir page_referrer vid nästa sidbyte.
let currentPageLocation: string | null = null;

function ensureGtag() {
	if (!browser || !ANALYTICS_ENABLED || privateDocument()) return null;

	const windowWithGtag = window as any;
	windowWithGtag.dataLayer = windowWithGtag.dataLayer || [];

	if (typeof windowWithGtag.gtag !== 'function') {
		windowWithGtag.gtag = function gtag() {
			windowWithGtag.dataLayer.push(arguments);
		};
	}

	return windowWithGtag.gtag as (...args: any[]) => void;
}

function setDefaultConsent(gtag: (...args: any[]) => void) {
	if (consentDefaultSet) return;

	gtag('consent', 'default', {
		analytics_storage: 'denied',
		ad_storage: 'denied',
		ad_user_data: 'denied',
		ad_personalization: 'denied'
	});
	consentDefaultSet = true;
}

function loadGtagScript(): Promise<void> {
	if (!browser || !ANALYTICS_ENABLED || !GA_MEASUREMENT_ID) return Promise.resolve();
	if (gtagScriptPromise) return gtagScriptPromise;

	const existingScript = document.getElementById(GTAG_SCRIPT_ID);
	if (existingScript) return Promise.resolve();

	const script = document.createElement('script');
	script.id = GTAG_SCRIPT_ID;
	script.async = true;
	script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;

	gtagScriptPromise = new Promise((resolve, reject) => {
		script.addEventListener('load', () => resolve(), { once: true });
		script.addEventListener('error', () => reject(new Error('Google Analytics gtag script failed to load')), {
			once: true
		});
	});

	document.head.appendChild(script);
	return gtagScriptPromise;
}

let sessionBlocked = false;
const sessionChannel = 'mittpsyke:stop-analytics';

// En annan flik kan redan ha startat båda skripten när en session skapas.
// Stoppa även leverantörernas egna anrop medan dokumentet byts ut.
function stopSessionTracking() {
	sessionBlocked = true;
	if (!isTrackerLoaded() && !document.getElementById(GTAG_SCRIPT_ID)) return;
	const navigating = fullNavigationPending;
	markFullNavigationPending();
	const policy = document.createElement('meta');
	policy.httpEquiv = 'Content-Security-Policy';
	policy.content = "connect-src 'self' https://*.supabase.co wss://*.supabase.co; img-src 'self' data: blob: https://*.supabase.co; script-src 'self' 'unsafe-inline'";
	document.head.append(policy);
	if (!navigating) window.location.reload();
}

export function blockSessionAnalytics() {
	if (!browser || sessionBlocked) return;
	if (typeof BroadcastChannel !== 'undefined') {
		const channel = new BroadcastChannel(sessionChannel);
		channel.postMessage('stop');
		channel.close();
	}
	stopSessionTracking();
}

function privateDocument() {
	if (!browser) return true;
	if (sessionBlocked || document.documentElement.hasAttribute('data-private-session')) return true;
	if (isPrivateLocation(new URL(window.location.href)) || /(?:^|;\s*)sb-[^=]+=/.test(document.cookie)) return true;
	// Rampify läser dokumentets ursprungliga referrer även vid senare sidbyten.
	if (document.referrer) {
		try {
			const ref = new URL(document.referrer);
			if (isPrivateLocation(ref)) return true;
		} catch { return true; }
	}
	return false;
}

function loadRampifyScript() {
	if (!browser || !ANALYTICS_ENABLED || !hasAnalyticsConsent()) return;
	if (!shouldLoadPageTracker(window.location.pathname)) return;
	if (privateDocument()) return;
	if (document.getElementById(RAMPIFY_SCRIPT_ID)) return;

	// Skriptet läser data-site-id via document.currentScript och skickar sedan
	// en egen sidvisning direkt, och en ny vid varje sidbyte inom appen.
	// Kön måste finnas före skriptet, så att en konvertering som köats tidigare
	// skickas när skriptet startar.
	installRampifyQueue(window as RampifyTarget);

	const script = document.createElement('script');
	script.id = RAMPIFY_SCRIPT_ID;
	script.defer = true;
	script.src = RAMPIFY_SCRIPT_SRC;
	script.dataset.siteId = RAMPIFY_SITE_ID;
	document.head.appendChild(script);
}

/**
 * Registrerar en konvertering i Rampify. Samma gränser som för skriptet:
 * bara med analyssamtycke och aldrig på en känslig sida. Anropet köas om
 * skriptet inte hunnit laddas, och skriptet laddas av nästa trackPageView.
 */
export function trackRampifyConversion(label: RampifyConversionLabel) {
	if (!browser || !ANALYTICS_ENABLED || !hasAnalyticsConsent() || fullNavigationPending) return;
	if (!shouldLoadPageTracker(window.location.pathname)) return;

	if (privateDocument()) return;
	queueRampifyConversion(window as RampifyTarget, label);
	loadRampifyScript();
}

// Sätts när sidan byts med en hel sidladdning. Då ska inga event skickas från
// den SPA-rendering som hinner starta innan dokumentet lämnas (bakåt in i
// chatten gav annars dubbla page_view och chat_open).
let fullNavigationPending = false;

export function markFullNavigationPending() {
	fullNavigationPending = true;
}

/**
 * Sant när Rampify redan körs på sidan och målet är en känslig sida. Skriptet
 * kan inte stängas av, så navigeringen måste bli en hel sidladdning: då får
 * den känsliga sidan ett eget dokument där Rampify aldrig laddas.
 */
export function needsTrackerFreeNavigation(target: URL) {
	if (!browser) return false;
	if (target.origin !== window.location.origin) return false;
	if (!hasAnalyticsConsent() && !isTrackerLoaded() && !document.getElementById(GTAG_SCRIPT_ID)) return false;
	// Byt dokument i båda riktningarna så att rätt CSP gäller.
	if (isPrivateLocation(target) !== isPrivateLocation(new URL(window.location.href))) return true;
	if (isPrivateLocation(target) && document.getElementById(GTAG_SCRIPT_ID)) return true;
	return (
		target.origin === window.location.origin &&
		(isPrivateLocation(target) || !hasAnalyticsConsent()) &&
		document.getElementById(RAMPIFY_SCRIPT_ID) !== null
	);
}

/** Sant när Rampify har laddats i det här dokumentet. */
export function isTrackerLoaded() {
	return browser && document.getElementById(RAMPIFY_SCRIPT_ID) !== null;
}

/**
 * Sant när Rampify körs fast samtycket har återkallats. Skriptet kan inte
 * stängas av, så layouten laddar om sidan utan det. Fram till dess stoppas
 * skriptets egna händelser på samma sätt som på en känslig sida.
 */
export function isTrackerRunningWithoutConsent() {
	return isTrackerLoaded() && !hasAnalyticsConsent();
}

/** Sant när Rampify körs och adressen redan är en känslig sida. */
export function isTrackerOnSensitivePage() {
	if (!browser) return false;
	return (
		privateDocument() &&
		document.getElementById(RAMPIFY_SCRIPT_ID) !== null
	);
}

/**
 * Vid bakåt/framåt har adressen redan bytts till den känsliga sidan när
 * popstate skickas. Rampify lyssnar själv på popstate (ny sidvisning) och på
 * pagehide och visibilitychange (engagemang), och skickar då window.location.href,
 * alltså /chat/<ämne> eller /sok?q=<söktext>. Lyssnarna här ligger i
 * capture-fasen på samma mål som Rampifys och körs därför före dem. De stoppar
 * händelsen helt och laddar om sidan som ett nytt dokument, där Rampify aldrig
 * laddas. Det stoppar även SvelteKits popstate, men sidan laddas ju om.
 */
/**
 * Sant när GA4 redan finns i dokumentet och adressen är skyddad.
 * Rampify laddas inte alltid (t.ex. blockerat), men gtag kan finnas ändå.
 */
export function isAnalyticsOnReflectionPage() {
	if (!browser) return false;
	return privateDocument() && document.getElementById(GTAG_SCRIPT_ID) !== null;
}

export function installTrackerPrivacyBoundary() {
	if (!browser) return () => {};

	if (document.documentElement.hasAttribute('data-private-session')) blockSessionAnalytics();
	const channel = !sessionBlocked && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(sessionChannel) : null;
	if (channel) channel.onmessage = () => stopSessionTracking();
	const onRestore = (event: PageTransitionEvent) => {
		// En fryst flik kan ha missat en sessionsändring.
		if (event.persisted) stopSessionTracking();
	};
	window.addEventListener('pageshow', onRestore, true);
	const onPopState = (event: PopStateEvent) => {
		if (!isTrackerOnSensitivePage() && !isTrackerRunningWithoutConsent() && !isAnalyticsOnReflectionPage()) return;
		event.stopImmediatePropagation();
		markFullNavigationPending();
		window.location.reload();
	};
	const onHide = (event: Event) => {
		// Meddelanden till frysta dokument kan kasta ut dem ur bakåt-cachen.
		// Vid återkomst stoppar onRestore mätningen oberoende av kanalen.
		if (event.type === 'pagehide') channel?.close();
		if (isTrackerOnSensitivePage() || isTrackerRunningWithoutConsent() || isAnalyticsOnReflectionPage()) {
			event.stopImmediatePropagation();
		}
	};

	window.addEventListener('popstate', onPopState, true);
	window.addEventListener('pagehide', onHide, true);
	document.addEventListener('visibilitychange', onHide, true);

	return () => {
		channel?.close();
		window.removeEventListener('pageshow', onRestore, true);
		window.removeEventListener('popstate', onPopState, true);
		window.removeEventListener('pagehide', onHide, true);
		document.removeEventListener('visibilitychange', onHide, true);
	};
}

export function disableAnalytics() {
	if (!browser) return;

	// Meddela GA att analytics-lagring nekas
	const gtag = ensureGtag();
	if (gtag) {
		gtag('consent', 'update', { analytics_storage: 'denied' });
	}

	// Köade Rampify-anrop som skriptet ännu inte hunnit spela upp får aldrig skickas.
	clearRampifyQueue(window as RampifyTarget);

	// Rensa GA-cookies (_ga, _gid, _ga_XXXXX, _gat_*)
	const hostname = window.location.hostname;
	const domainParts = hostname.split('.');
	const rootDomain = domainParts.length > 1 ? '.' + domainParts.slice(-2).join('.') : hostname;

	document.cookie.split(';').forEach((cookie) => {
		const name = cookie.split('=')[0].trim();
		if (name === '_ga' || name === '_gid' || name.startsWith('_ga_') || name.startsWith('_gat_')) {
			document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${rootDomain}`;
			document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
		}
	});

	analyticsInitialized = false;
	analyticsInitPromise = null;
	currentPageLocation = null;
}

export async function initializeAnalytics() {
	if (fullNavigationPending || privateDocument()) return false;
	if (!browser || !ANALYTICS_ENABLED || !hasAnalyticsConsent() || !GA_MEASUREMENT_ID) return false;
	if (analyticsInitialized) return true;
	if (analyticsInitPromise) return analyticsInitPromise;

	const gtag = ensureGtag();
	if (!gtag) return false;

	setDefaultConsent(gtag);

	analyticsInitPromise = loadGtagScript()
		.then(() => {
			if (!hasAnalyticsConsent() || fullNavigationPending || privateDocument()) return false;
			gtag('consent', 'update', {
				analytics_storage: 'granted'
			});
			gtag('js', new Date());
			setSanitizedPageContext(gtag, new URL(window.location.href));
			gtag('config', GA_MEASUREMENT_ID, { send_page_view: false });
			analyticsInitialized = true;
			return true;
		})
		.catch((error) => {
			analyticsInitPromise = null;
			if (dev) console.warn('Google Analytics init failed:', error);
			return false;
		});

	return analyticsInitPromise;
}

export function trackPageView(url: URL) {
	if (privateDocument() || isPrivateLocation(url)) return;
	if (!browser || !ANALYTICS_ENABLED || !hasAnalyticsConsent() || fullNavigationPending) return;
	void sendPageView(url);
	// Ett besök som började på en känslig sida laddar Rampify först på den
	// första publika sidan. Därefter skickar skriptet sidvisningarna själv.
	loadRampifyScript();
}

/**
 * Chattens ämnesadresser (/chat/angest, /chat/depression …) avslöjar vilket
 * hälsoämne besökaren valt. GA får bara veta att chatten öppnades. En regel i
 * GA4 byggde tidigare en Google Ads-konvertering på just /chat/a-sökvägen.
 */
export function sanitizeAnalyticsPath(pathname: string) {
	return /^\/chat\/./i.test(pathname) ? '/chat' : pathname;
}

// Samma titel som /chat har, så att GA räknar alla chattsidor som en sida.
const ANALYTICS_CHAT_TITLE = 'Samtalsstöd – chatta anonymt | MittPsyke';

/**
 * Sidtiteln följer med som dt på varje event och som page_title. /chat/angest
 * har titeln "Samtalsstöd för ångest …", så titeln saneras på samma sidor som
 * sökvägen.
 */
export function getAnalyticsPageTitle(pathname: string, title: string) {
	return sanitizeAnalyticsPath(pathname) === pathname ? title : ANALYTICS_CHAT_TITLE;
}

/** Känslig fritext och identifierare i query/hash får aldrig skickas till GA. */
export function getAnalyticsPageFields(url: URL) {
	const pagePath = sanitizeAnalyticsPath(url.pathname);
	return {
		page_path: pagePath,
		page_location: `${url.origin}${pagePath}`
	};
}

/** Referrer saneras likadant: bara origin och sökväg, aldrig query, hash eller chattämne. */
export function sanitizeAnalyticsReferrer(referrer: string) {
	if (!referrer) return '';

	try {
		const url = new URL(referrer);
		return `${url.origin}${sanitizeAnalyticsPath(url.pathname)}`;
	} catch {
		return '';
	}
}

// utm-parameter -> GA4:s eget kampanjfält (skickas som cs/cm/cn/ck/cc/ci).
// Klick-id som gclid räknas som identifierare och skickas inte.
const CAMPAIGN_FIELD_BY_PARAM = {
	utm_source: 'campaign_source',
	utm_medium: 'campaign_medium',
	utm_campaign: 'campaign_name',
	utm_term: 'campaign_term',
	utm_content: 'campaign_content',
	utm_id: 'campaign_id'
} as const;
// Värdena definieras här. Lägg bara till godkända, icke-personliga kampanjkoder.
const QR_SOURCES = ['qr', 'flyer', 'poster', 'kort', 'affisch', 'visitkort', 'event'] as const;

export function getAnalyticsQrParams(src?: string | null): { src?: string } {
	const value = src?.trim().toLowerCase();
	const approved = QR_SOURCES.find((source) => source === value);
	return approved ? { src: approved } : {};
}

type CampaignField = (typeof CAMPAIGN_FIELD_BY_PARAM)[keyof typeof CAMPAIGN_FIELD_BY_PARAM];

/**
 * Eftersom sidadressen skickas utan query kan GA4 inte läsa utm_* ur den, och
 * varje kampanjbesök hamnade som (direct). Kampanjen följer i stället med som
 * GA4:s egna kampanjfält. Bara godkända etiketter skickas. undefined tar
 * bort ett tidigare satt värde i gtag.
 */
export function getAnalyticsCampaignFields(url: URL): Record<CampaignField, string | undefined> {
	const fields = {} as Record<CampaignField, string | undefined>;

	for (const [param, field] of Object.entries(CAMPAIGN_FIELD_BY_PARAM) as [keyof typeof CAMPAIGN_FIELD_BY_PARAM, CampaignField][]) {
		const value = url.searchParams.get(param)?.trim().toLowerCase();
		const allowed: readonly string[] = CAMPAIGN_VALUES[param];
		fields[field] = allowed.find((candidate) => candidate === value);
	}

	return fields;
}

/**
 * gtag bifogar annars webbläsarens fulla adress som dl/dr på VARJE event, även
 * när page_view skickar en sanerad page_location. Det läckte t.ex. söktext
 * (/sok?q=…) och samtals-id (/chat/…?id=…) via search_used, chat_open och
 * internal_link_clicked. Ett 'set' gäller för alla efterföljande event.
 *
 * Kampanjfälten sätts här och inte bara på page_view, eftersom sessionens
 * första event kan komma före sidvisningen (chat_open på /chat). De gäller
 * landningssidans event och nollställs vid nästa sidbyte.
 */
function setSanitizedPageContext(gtag: (...args: any[]) => void, url: URL) {
	const { page_location } = getAnalyticsPageFields(url);
	if (page_location === currentPageLocation) return;

	gtag('set', {
		page_location,
		page_referrer: currentPageLocation ?? sanitizeAnalyticsReferrer(document.referrer),
		page_title: getAnalyticsPageTitle(url.pathname, document.title),
		...getAnalyticsCampaignFields(url)
	});
	currentPageLocation = page_location;
}

async function sendPageView(url: URL) {
	if (!(await initializeAnalytics()) || !hasAnalyticsConsent()) return;

	const gtag = ensureGtag();
	if (!gtag) {
		if (dev) console.warn('gtag not found');
		return;
	}

	setSanitizedPageContext(gtag, url);
	gtag('event', 'page_view', {
		...getAnalyticsPageFields(url),
		page_title: getAnalyticsPageTitle(url.pathname, document.title)
	});
}

export function trackEvent(eventName: EventName, params: EventParams = {}) {
	if (!browser || !ANALYTICS_ENABLED || !hasAnalyticsConsent() || fullNavigationPending) return;

	void sendEvent(eventName, params);
}

export function countWords(value: string) {
	const normalized = value.trim();
	if (!normalized) return 0;
	return normalized.split(/\s+/).filter(Boolean).length;
}

function readSessionValue(key: string) {
	if (!browser) return null;

	try {
		return window.sessionStorage.getItem(key);
	} catch {
		return null;
	}
}

function writeSessionValue(key: string, value: string) {
	if (!browser) return;

	try {
		window.sessionStorage.setItem(key, value);
	} catch {
		// Storage can fail in private mode. Analytics must stay best effort.
	}
}

function removeSessionValue(key: string) {
	if (!browser) return;

	try {
		window.sessionStorage.removeItem(key);
	} catch {
		// Storage can fail in private mode. Analytics must stay best effort.
	}
}

function markAuthFunnelStarted(type: 'signup' | 'login') {
	writeSessionValue(AUTH_FUNNEL_SESSION_KEY, JSON.stringify({ type, at: Date.now() }));
}

export function clearPendingAuthFunnel() {
	removeSessionValue(AUTH_FUNNEL_SESSION_KEY);
}

export function trackLandingPageViewOnce(url: URL, pageTitle = browser ? document.title : '') {
	if (!browser || readSessionValue(FUNNEL_LANDING_VIEW_SESSION_KEY)) return;

	writeSessionValue(FUNNEL_LANDING_VIEW_SESSION_KEY, '1');
	trackLandingPageView({
		page_path: url.pathname,
		page_title: pageTitle
	});
}

export function trackReturnVisitIfNeeded(now = Date.now()) {
	if (!browser) return;

	let lastVisitAt = 0;
	try {
		lastVisitAt = Number(window.localStorage.getItem(RETURN_VISIT_STORAGE_KEY) ?? '0');
		window.localStorage.setItem(RETURN_VISIT_STORAGE_KEY, String(now));
	} catch {
		return;
	}

	if (Number.isFinite(lastVisitAt) && lastVisitAt > 0 && now - lastVisitAt >= DAY_MS) {
		trackReturnVisit();
	}
}

export function trackAuthCompletedFromPendingState(onSignUpCompleted?: () => void) {
	if (!browser) return;

	const raw = readSessionValue(AUTH_FUNNEL_SESSION_KEY);
	if (!raw) return;

	removeSessionValue(AUTH_FUNNEL_SESSION_KEY);

	try {
		const parsed = JSON.parse(raw) as { type?: unknown; at?: unknown };
		const age = Date.now() - Number(parsed.at);
		if (!Number.isFinite(age) || age < 0 || age > AUTH_FUNNEL_MAX_AGE_MS) return;

		if (parsed.type === 'signup') {
			trackSignUpCompleted();
			onSignUpCompleted?.();
		} else if (parsed.type === 'login') {
			trackLoginCompleted();
		}
	} catch {
		// Ignore malformed funnel markers.
	}
}

/** Landningssidans sökväg och titel saneras som page_view, så chattämnet aldrig följer med. */
export function getAnalyticsLandingPageParams(params: LandingPageViewParams): LandingPageViewParams {
	return {
		page_path: sanitizeAnalyticsPath(params.page_path),
		page_title: getAnalyticsPageTitle(params.page_path, params.page_title)
	};
}

export function trackLandingPageView(params: LandingPageViewParams) {
	trackEvent('landing_page_view', getAnalyticsLandingPageParams(params));
}

export function trackArticleView(params: ArticleViewParams) {
	trackEvent('article_view', params);
}

export function trackGuideView(params: GuideViewParams) {
	trackEvent('guide_view', params);
}

export function trackSignUpStarted() {
	markAuthFunnelStarted('signup');
	trackEvent('sign_up_started');
}

export function markLoginStarted() {
	markAuthFunnelStarted('login');
}

export function trackSignUpCompleted() {
	trackEvent('sign_up_completed');
}

export function trackSignUp() {
	trackEvent('sign_up');
}

export function trackLoginCompleted() {
	trackEvent('login_completed');
}

export function trackAnonymousWriteStarted() {
	trackEvent('anonymous_write_started');
}

export function trackAnonymousWriteCompleted(params: WordCountParams) {
	trackEvent('anonymous_write_completed', params);
}

export function trackAnonymousWriteCompletedFromText(text: string) {
	trackAnonymousWriteCompleted({ word_count: countWords(text) });
}

export function trackDiaryEntryCreated(params: WordCountParams) {
	trackEvent('diary_entry_created', params);
}

export function trackDiaryEntryUpdated() {
	trackEvent('diary_entry_updated');
}

export function trackDiaryEntryDeleted() {
	trackEvent('diary_entry_deleted');
}

export function trackForumThreadCreated() {
	trackEvent('forum_thread_created');
}

export function trackForumReplyCreated() {
	trackEvent('forum_reply_created');
}

export function trackChatStarted() {
	trackEvent('chat_started');
}

export function trackChatMessageSent() {
	trackEvent('chat_message_sent');
}

export function trackReturnVisit() {
	trackEvent('return_visit');
}

export function trackHeroCtaClicked() {
	trackEvent('hero_cta_clicked');
}

/**
 * Länkmål i event (internal_link_clicked, home_cta_click) saneras som
 * sidadressen: bara sökvägen, utan query och hash, och chattämnet blir /chat.
 */
export function sanitizeAnalyticsHref(href: string) {
	try {
		const url = new URL(href, 'https://mittpsyke.se');
		const path = sanitizeAnalyticsPath(url.pathname);
		return PRODUCTION_HOSTS.has(url.hostname) ? path : `${url.origin}${path}`;
	} catch {
		return '';
	}
}

export function trackInternalLinkClicked(params: InternalLinkClickedParams) {
	trackEvent('internal_link_clicked', { destination: sanitizeAnalyticsHref(params.destination) });
}

export function trackSearchUsed(params: SearchUsedParams) {
	trackEvent('search_used', params);
}

async function sendEvent(eventName: EventName, params: EventParams) {
	if (!(await initializeAnalytics()) || !hasAnalyticsConsent()) return;

	const gtag = ensureGtag();
	if (!gtag) {
		if (dev) console.warn('gtag not found');
		return;
	}

	try {
		setSanitizedPageContext(gtag, new URL(window.location.href));
		gtag('event', eventName, params);
	} catch (error) {
		if (dev) console.error('trackEvent error:', error);
	}
}

export function trackWritePageView() {
	trackEvent('write_page_view');
}

export function trackWriteStarted() {
	trackAnonymousWriteStarted();
}

export function trackContinueFromWrite() {
	trackEvent('continue_from_write');
}

export function trackSaveAccountFromWrite() {
	trackEvent('save_account_from_write');
}

export function trackTempEntrySaved() {
	trackEvent('temp_entry_saved');
}

export function trackRegisterCtaClicked() {
	trackEvent('register_cta_clicked');
}

export function trackContinueAnonymousClicked() {
	trackEvent('continue_anonymous_clicked');
}

export function trackRegisterPageView(hasTempEntry: boolean) {
	trackEvent('register_page_view', { has_temp_entry: hasTempEntry });
}

export function trackTempEntryPreviewShown() {
	trackEvent('temp_entry_preview_shown');
}

export function trackViewRegisterPage() {
	trackEvent('view_register_page');
}

export function trackSignupCompleted() {
	trackSignUpCompleted();
}

export function trackRegistrationComplete() {
	trackSignUpCompleted();
}

export function trackFirstDiaryEntry(params?: { hasMood?: boolean; tagCount?: number }) {
	const eventParams: EventParams = {};
	if (params?.hasMood !== undefined) eventParams.has_mood = params.hasMood;
	if (params?.tagCount !== undefined) eventParams.tag_count = params.tagCount;
	trackEvent('first_diary_entry', eventParams);
}

export function trackDagbokCtaClick() {
	trackEvent('click_dagbok_cta');
}

export function trackDiaryPageOpenedFromHoroscope() {
	trackEvent('diary_page_opened_from_horoscope');
}

export function trackHoroscopeCTAClick() {
	trackEvent('horoscope_cta_clicked');
}

export function trackHeroCTAPrimaryClick() {
	trackHeroCtaClicked();
}

export function trackHeroCTASecondaryClick() {
	trackHeroCtaClicked();
}

export function trackHeroCtaPrimaryClick() {
	trackHeroCTAPrimaryClick();
}

export function trackHeroCtaSecondaryClick() {
	trackHeroCTASecondaryClick();
}

export function trackHomeCtaClick(params: { section: string; cta: string; href: string }) {
	trackEvent('home_cta_click', {
		section: params.section,
		cta: params.cta,
		href: sanitizeAnalyticsHref(params.href)
	});
}

export function trackClickStartAnonymous() {
	trackAnonymousWriteStarted();
}

export function trackScrollToHowItWorks() {
	trackEvent('scroll_to_how_it_works');
}

export function trackQrLandingView(src?: string | null) {
	trackEvent('qr_landing_view', getAnalyticsQrParams(src));
}

export function trackQrCtaPrimaryClick(src?: string | null) {
	trackEvent('qr_cta_primary_click', getAnalyticsQrParams(src));
}

export function trackQrCtaSecondaryClick(src?: string | null) {
	trackEvent('qr_cta_secondary_click', getAnalyticsQrParams(src));
}

export function trackDiaryCtaClick(variant: string) {
	trackEvent('diary_cta_click', { variant });
}

export function trackDiaryGuestEntryStarted() {
	trackAnonymousWriteStarted();
}

export function trackDiaryGuestEntrySaved(wordCount: number) {
	trackAnonymousWriteCompleted({ word_count: wordCount });
}

// ── Dagboksfunneln ──────────────────────────────────────────────────────────
// Samtliga händelser nedan skickar enbart fasta enums, booleaner och
// aggregerade tal. Aldrig dagbokstext, teman, humörvärden eller annan fritext.

/** Var kontoerbjudandet visades. Fast lista, inte fri text. */
type AccountOfferSurface = 'guest_diary';

/** Var Framsteg öppnades ifrån. Fast lista. */
type InsightType = 'diary_insights';

export function trackAccountOfferSeen(surface: AccountOfferSurface) {
	trackEvent('account_offer_seen', { surface });
}

export function trackAccountCreatedAfterEntry() {
	trackEvent('account_created_after_entry');
}

export function trackProgressViewOpened(params: { signed_in: boolean }) {
	trackEvent('progress_view_opened', { signed_in: params.signed_in });
}

export function trackReturningDiaryUser(params: { days_since_last: number | null }) {
	// Saknas tidpunkt skickas ingen parameter alls hellre än ett påhittat värde.
	if (params.days_since_last === null) {
		trackEvent('returning_diary_user');
		return;
	}

	trackEvent('returning_diary_user', { days_since_last: params.days_since_last });
}

export function trackInsightOpened(params: { insight_type: InsightType }) {
	trackEvent('insight_opened', { insight_type: params.insight_type });
}

// ── Övningsdelen ────────────────────────────────────────────────────────────
// Parametrarna byggs och valideras i exercise-analytics.ts. Bara fasta värden,
// aldrig fritext, svar, skattningar eller inloggat tillstånd.

export function trackExerciseOpened(params: ExerciseOpenedParams) {
	trackEvent('exercise_opened', { exercise_id: params.exercise_id, source: params.source });
}

export function trackExerciseReachedEnd(params: ExerciseEndParams) {
	trackEvent('exercise_reached_end', { exercise_id: params.exercise_id });
}

export function trackExerciseNextStepClicked(params: ExerciseNextStepParams) {
	trackEvent('exercise_next_step_clicked', { exercise_id: params.exercise_id, target: params.target });
}

function getLandingSessionId() {
	if (!browser) return null;

	const existing = window.localStorage.getItem(LANDING_SESSION_STORAGE_KEY);
	if (existing) return existing;

	const generated =
		typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
			? crypto.randomUUID()
			: `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;

	window.localStorage.setItem(LANDING_SESSION_STORAGE_KEY, generated);
	return generated;
}

export async function saveLandingPageEvent(payload: LandingPageEventPayload) {
	if (!browser || !ANALYTICS_ENABLED || !hasAnalyticsConsent() || privateDocument()) {
		return { ok: false, skipped: true as const };
	}

	const body = JSON.stringify({
		landingPageId: payload.landingPageId,
		abTestId: payload.abTestId ?? null,
		eventType: payload.eventType,
		variant: payload.variant ?? null,
		sessionId: payload.sessionId ?? getLandingSessionId(),
		metadata: payload.metadata ?? {}
	});

	try {
		const response = await fetch('/api/analytics', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body,
			keepalive: true
		});

		if (!response.ok && dev) {
			console.warn('Landing page analytics request failed', response.status);
		}

		return { ok: response.ok };
	} catch (error) {
		if (dev) {
			console.error('Landing page analytics error:', error);
		}

		return { ok: false };
	}
}
