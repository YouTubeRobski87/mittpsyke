import { isPrivateLocation } from '$lib/analytics-boundary'
import { createServerClient } from '@supabase/ssr'
import { env as publicEnv } from '$env/dynamic/public'
import { isRedirect, redirect, type Handle } from '@sveltejs/kit'
import { sequence } from '@sveltejs/kit/hooks'
import { SIGN_UP_COMPLETED_COOKIE } from '$lib/sign-up-event'
import { getSessionUser } from '$lib/server/admin-auth'
import { getGuideBySlugs, getPillarBySlug } from '$lib/seo-kit/content'
import {
	getMisspelledUrlRedirect,
	legacyBlogRedirects,
	mergedGuideRedirects
} from '$lib/server/legacy-redirects'
import { normalizeStructuredDataSiteUrls } from '$lib/seo'
import { warnAboutUnexpectedPublicEnv } from '$lib/server/public-env'
import { requireHelpfulRemindersMigration } from '$lib/server/progress-helpful-reminders-readiness'

export const init = requireHelpfulRemindersMigration

const supabaseUrl = publicEnv.PUBLIC_SUPABASE_URL ?? ''
const supabaseAnonKey = publicEnv.PUBLIC_SUPABASE_ANON_KEY ?? ''

// Körs en gång när servern startar: okända PUBLIC_*-variabler syns annars i
// varje sidas HTML utan att någon märker det. Loggar bara namnen.
warnAboutUnexpectedPublicEnv(publicEnv)

const metaDescriptionPattern = /<meta\s+name=(["'])description\1[^>]*>/gi
const jsonLdScriptPattern = /(<script\s+type=(["'])application\/ld\+json\2[^>]*>)([\s\S]*?)(<\/script>)/gi

// Ersätter dubbletten med en neutral meta i stället för att ta bort den.
// Svelte hydrerar sidhuvudet nod för nod efter position: saknas en nod som
// komponenten renderade glider resten ur fas, hydreringen ger upp
// (hydration_mismatch) och sidhuvudet byggs om i klienten, så att t.ex.
// brödsmulornas JSON-LD hamnar två gånger i DOM:en. Platshållaren har inget
// name och räknas därför inte som en metabeskrivning av sökmotorer.
export const DEDUPED_META_DESCRIPTION_PLACEHOLDER = '<meta data-deduped-description="">'

export function dedupeMetaDescriptions(html: string): string {
	const matches = [...html.matchAll(metaDescriptionPattern)]
	if (matches.length <= 1) return html

	const keepIndex = matches[matches.length - 1].index
	return html.replace(metaDescriptionPattern, (match: string, ...args: unknown[]) => {
		const offset = args[args.length - 2]
		return offset === keepIndex ? match : DEDUPED_META_DESCRIPTION_PLACEHOLDER
	})
}

function normalizeStructuredDataUrls(html: string): string {
	return html.replace(jsonLdScriptPattern, (_match, startTag: string, _quote: string, json: string, endTag: string) => {
		return `${startTag}${normalizeStructuredDataSiteUrls(json)}${endTag}`
	})
}

// Bloggens 301-karta och kvällsklustrets hopslagna guider delas med sitemapen
// ($lib/server/legacy-redirects), så att en omdirigerad adress aldrig annonseras
// som indexerbar. Tidigare fanns en egen kopia här som kunde glida isär.

// Exporterad (bara den här kartan, inte hela handlern) så att redirect-målen
// går att verifiera direkt i tester utan att mocka Supabase eller resolve-
// kedjan - se hooks.server.test.ts.
export const legacyPageRedirects: Record<string, string> = {
	'/hem': '/dashboard',
	// '/dashboard' är sedan renodling 2027 fas 2 en riktig enkel översikt
	// (dashboard/+page.svelte) och standardmål efter inloggning - ingen
	// redirect här. Underroutes matchar aldrig exakt-nycklar ovan.
	'/anonymt-samtalsstod-online': '/anonymt-samtalstod-online',
	'/guider-seo/nedstamdhet': '/guider/depression',
	'/guider-seo/somnproblem': '/guider/sovproblem',
	'/guider-seo/stress-och-overbelastning': '/guider/stress',
	'/samtalsstod-vid-trauma': '/samtalsstod-utan-vantetid/samtalsstod-vid-trauma',
	'/ai': '/skriv',
	'/b': '/chat/nedstamdhet',
	'/e': '/chat/trauma',
	// Vanlig gissning på villkorssidan. Villkoren finns på /kontakt-och-villkor.
	'/villkor': '/kontakt-och-villkor',
	// Renodling 2027 fas 1: döda ytor tas bort som routes, men adresserna
	// behålls som permanenta redirects så bokmärken/indexerade träffar
	// aldrig blir 404. Editorn var en avstängd platshållare, premium en
	// intressesida utan betalning.
	'/editor': '/dagbok',
	'/premium': '/',
	// Renodling 2027 fas 2: checkin-ingångarna är borttagna (snabb
	// check-in, guidad incheckning och kvällsincheckningens skrivväg).
	// Adresserna behålls som permanenta redirects till dagboken, så
	// bokmärken aldrig blir 404. Sparade kvällsincheckningar bevaras i
	// databasen, i historikvyn på Framsteg och i kontoexporten.
	'/checkin': '/dagbok',
	'/dagars-avtryck/checkin': '/dagbok',
	// Renodling 2027 fas 2: Kvällstugans gränssnitt är borttaget. Adressen
	// behålls som permanent redirect till den enkla översikten, så
	// bokmärken och gamla länkar aldrig blir 404. Sparade
	// kvällsincheckningar bevaras i databasen och i kontoexporten.
	'/dashboard/kvallsstugan': '/dashboard'
}

function getLegacyGuideRedirectTarget(pathname: string): string | null {
	const legacyPath = pathname.replace(/^\/guider-seo\/?/, '').replace(/\/$/, '')
	if (!legacyPath) return '/guider'

	const [pillarSlug, guideSlug, ...extraSegments] = legacyPath.split('/')
	if (!pillarSlug || extraSegments.length > 0) return null

	const pillar = getPillarBySlug(pillarSlug)
	if (!pillar) return null
	if (!guideSlug) return `/guider/${pillar.slug}`

	const guide = getGuideBySlugs(pillar.slug, guideSlug)
	return guide ? `/guider/${pillar.slug}/${guide.slug}` : null
}

// Exporterad av samma skäl som legacyPageRedirects ovan: sequence() kräver
// SvelteKits interna request store (satt upp av den riktiga request-hanteraren),
// så handlern testas direkt i stället för via den sammansatta `handle`.
export const legacyPathRedirects: Handle = async ({ event, resolve }) => {
	const { url } = event
	const normalizedPathname = url.pathname === '/' ? '/' : url.pathname.replace(/\/+$/, '')

	const legacyPageTarget = legacyPageRedirects[normalizedPathname]
	if (legacyPageTarget) {
		throw redirect(301, legacyPageTarget)
	}

	const legacyBlogTarget = legacyBlogRedirects[url.pathname]
	if (legacyBlogTarget) {
		throw redirect(301, legacyBlogTarget)
	}

	// Kvällsguider som slagits ihop: innehållet finns kvar på målsidan.
	const mergedGuideTarget = mergedGuideRedirects[normalizedPathname]
	if (mergedGuideTarget) {
		throw redirect(301, mergedGuideTarget)
	}

	// Felstavade adresser som Google har sett och som annars ger 404.
	const misspelledTarget = getMisspelledUrlRedirect(normalizedPathname)
	if (misspelledTarget) {
		throw redirect(301, misspelledTarget)
	}

	if (normalizedPathname === '/guider-seo' || normalizedPathname.startsWith('/guider-seo/')) {
		const target = getLegacyGuideRedirectTarget(normalizedPathname)
		if (target) throw redirect(301, target)

		return new Response('Sidan finns inte.', { status: 404 })
	}

	if (url.pathname === '/kbt') {
		throw redirect(301, '/guider/kbt')
	}

	if (url.pathname === '/guider/relationsproblem') {
		throw redirect(301, '/guider/sjalvkansla/gransen-och-sjalvkansla')
	}

	return resolve(event)
}

const seoHeadCleanup: Handle = async ({ event, resolve }) => {
	return resolve(event, {
		transformPageChunk: ({ html }) => normalizeStructuredDataUrls(dedupeMetaDescriptions(html))
	})
}

// --- Säkerhetsheaders ---
// Använd route-id även för SvelteKits __data.json. Roten växlar mellan
// publik startsida och Mitt Hem. Layouten kan ge personliga data på alla sidor.
const privateRoute = /^\/(?:api|admin|auth|analys|avregistrera|chat|checkin|dagbok|dashboard|framsteg|insikter|installningar|min-portal|notiser|portal|skriv|share|spegelvattnet)(?:\/|$)/

/**
 * Plockar ut nonce- och hashvärden ur script-src i SvelteKits egen policy.
 * Bara de formerna tas med; allt annat i ramverkets policy ersätts av vår.
 */
// Svelte 5 renderar onerror/onload="this.__e=event" på <img>, så att händelser
// före hydreringen inte tappas. Hashen gäller exakt den strängen och tillsammans
// med 'unsafe-hashes' tillåts bara den hanteraren (samma värde i svelte.config.js).
export const SVELTE_EVENT_REPLAY_SOURCES = ["'unsafe-hashes'", "'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I='"]

export function frameworkScriptSources(frameworkCsp: string | null): string[] {
	if (!frameworkCsp) return []
	const directive = frameworkCsp.split(';').map((part) => part.trim()).find((part) => part.startsWith('script-src '))
	if (!directive) return []
	return directive.split(/\s+/).filter((token) => /^'(?:nonce-[A-Za-z0-9+/=_-]+|sha(?:256|384|512)-[A-Za-z0-9+/=]+)'$/.test(token))
}

export const securityHeaders: Handle = async ({ event, resolve }) => {
	const route = event.route.id ?? event.url.pathname
	// Läs före resolve eftersom sessionen kan förnyas eller rensas under anropet.
	const sessionRequest = event.request.headers.has('authorization') ||
		event.cookies.getAll().some(({ name }) =>
			name.startsWith('sb-') || name === SIGN_UP_COMPLETED_COOKIE
		)
	const protectedDocument = sessionRequest || isPrivateLocation(event.url) || privateRoute.test(route)
	let response: Response
	try {
		response = await resolve(event, {
			// Även HttpOnly-sessioner måste stoppa klienten före första skriptförsöket.
			transformPageChunk: ({ html }) => sessionRequest || event.locals.privateLayout
				? html.replace(/<html(?=[\s>])/i, '<html data-private-session')
				: html
		})
	} catch (error) {
		// Äldre adresser kan omdirigeras innan SvelteKit skapar ett svar.
		// Behåll ramverkets egen hantering av siddata och formulär.
		if (!protectedDocument || event.isDataRequest || event.request.method !== 'GET' || !isRedirect(error)) throw error
		response = new Response(null, { status: error.status, headers: { location: error.location } })
	}

	// En tidigare anonym HTML-sida får inte återanvändas med en sessionscookie.
	if (response.headers.get('content-type')?.includes('text/html')) {
		response.headers.append('Vary', 'Cookie, Authorization')
	}

	if (route === '/' || protectedDocument || event.locals.privateLayout || response.headers.has('set-cookie')) {
		response.headers.set('cache-control', 'private, no-store')
	}

	// Strict-Transport-Security (HSTS)
	// Tvingar HTTPS i 1 år, inkl subdomains
	response.headers.set(
		'Strict-Transport-Security',
		'max-age=31536000; includeSubDomains; preload'
	)

	// Content-Security-Policy
	// Tillåter: self, Supabase, Google Analytics, inline för gtag
	const supabaseHost = supabaseUrl
		? new URL(supabaseUrl).host
		: '*.supabase.co'

	const blockAnalytics = protectedDocument || event.locals.privateLayout || response.status >= 400
	// SvelteKits egna inbäddade skript får en nonce (svelte.config.js). Den läses
	// ur ramverkets policy och läggs i vår, i stället för 'unsafe-inline'.
	const frameworkSources = frameworkScriptSources(response.headers.get('content-security-policy'))
	// Reserv: saknar ett HTML-svar ramverkets nonce (t.ex. om csp-inställningen
	// i svelte.config.js tappats) skulle all hydrering blockeras, även akutpanelen.
	// Då behålls det gamla 'unsafe-inline' och felet loggas, hellre än en trasig sida.
	const isHtml = response.headers.get('content-type')?.includes('text/html') ?? false
	if (isHtml && frameworkSources.length === 0) {
		console.error('[csp] ramverkets nonce saknas för', event.url.pathname, '- använder unsafe-inline som reserv')
	}
	const scriptSources = ["'self'", ...(isHtml && frameworkSources.length === 0 ? ["'unsafe-inline'"] : [...new Set([...frameworkSources, ...SVELTE_EVENT_REPLAY_SOURCES])])].join(' ')
	const csp = [
		// Standard
		"default-src 'self'",
		// Scripts: self + godkända analysleverantörer
		blockAnalytics ? `script-src ${scriptSources}` :
		`script-src ${scriptSources} https://www.googletagmanager.com https://www.google-analytics.com https://www.rampify.dev`,
		// Styles: self + unsafe-inline (Tailwind/Svelte)
		"style-src 'self' 'unsafe-inline'",
		// Bilder: GA4 skickar en del träffar som bildanrop till googletagmanager.com (/td, /a)
		blockAnalytics ? `img-src 'self' data: blob: https://${supabaseHost} https://*.supabase.co https://*.storage.supabase.co` :
		`img-src 'self' data: blob: https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.googletagmanager.com https://www.google.se https://*.google.com https://${supabaseHost} https://*.supabase.co https://*.storage.supabase.co`,
		// Fonts (lokala)
		"font-src 'self'",
		// Media (video): self + blob för inspelad förhandsvisning + Supabase storage för sparade videor
		`media-src 'self' blob: https://${supabaseHost} https://*.supabase.co https://*.storage.supabase.co`,
		// API-anrop
		blockAnalytics ? `connect-src 'self' https://${supabaseHost} wss://${supabaseHost}` :
		`connect-src 'self' https://${supabaseHost} wss://${supabaseHost} https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://region1.analytics.google.com https://region1.google-analytics.com https://www.googletagmanager.com https://*.googletagmanager.com https://stats.g.doubleclick.net https://www.rampify.dev`,
		// Frames
		"frame-src 'none'",
		// Objects
		"object-src 'none'",
		// Base URI
		"base-uri 'self'",
		// Form actions
		"form-action 'self'",
		// Frame ancestors (clickjacking-skydd)
		"frame-ancestors 'none'",
		// Upgrade insecure requests
		"upgrade-insecure-requests"
	].join('; ')

	response.headers.set('Content-Security-Policy', csp)

	// X-Content-Type-Options
	response.headers.set('X-Content-Type-Options', 'nosniff')

	// Referrer-Policy
	// Återställningssidan kan ha en engångstoken i adressen: ingen referrer alls.
	response.headers.set(
		'Referrer-Policy',
		/^\/aterstall-losenord(?:\/|$)/.test(event.url.pathname)
			? 'no-referrer'
			: blockAnalytics ? 'strict-origin' : 'strict-origin-when-cross-origin'
	)

	// Permissions-Policy
	// camera + microphone tillåts för egen origin (self) — krävs för videodagboken.
	response.headers.set(
		'Permissions-Policy',
		'camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()'
	)

	// X-Frame-Options (backup för äldre webbläsare)
	response.headers.set('X-Frame-Options', 'DENY')

	// X-DNS-Prefetch-Control
	response.headers.set('X-DNS-Prefetch-Control', 'on')

	return response
}

// --- Supabase auth ---
const supabaseAuth: Handle = async ({ event, resolve }) => {
	event.locals.supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
		cookies: {
			getAll: () => event.cookies.getAll(),
			setAll: (cookiesToSet) => {
				try {
					cookiesToSet.forEach(({ name, value, options }) =>
						event.cookies.set(name, value, { ...options, path: '/' })
					)
				} catch {
					// applyServerStorage kan anropas efter att responsen redan skickats
					// (t.ex. vid token-refresh på snabba API-routes).
					// Sessionen uppdateras korrekt på nästa request – detta kan ignoreras.
				}
			}
		}
	})

	event.locals.getSession = () => getSessionUser(event.locals.supabase)

	return resolve(event, {
		filterSerializedResponseHeaders(name) {
			return name === 'content-range' || name === 'x-supabase-api-version'
		}
	})
}

// Kör säkerhetsheaders först, sedan Supabase auth
export const handle = sequence(
	securityHeaders,
	legacyPathRedirects,
	seoHeadCleanup,
	supabaseAuth
)
