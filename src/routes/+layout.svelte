<script lang="ts">
	import '../app.css';
	// Brödtextens vanligaste vikt förladdas. Filen hashas av Vite och cachas länge.
	import bodyFontRegular from '$lib/assets/fonts/recursive/RecursiveT-Regular.woff2';
	import { browser } from '$app/environment';
	import { setContext } from 'svelte';
	import { DIARY_LEAVE_CONTEXT, type DiaryLeaveContext } from '$lib/diary-leave-context';
	import { isPrivateLocation } from '$lib/analytics-boundary';
	import { afterNavigate, beforeNavigate, onNavigate } from '$app/navigation';
	import {
		ANALYTICS_ENABLED,
		markFullNavigationPending,
		needsTrackerFreeNavigation,
		installTrackerPrivacyBoundary,
		isTrackerLoaded,
		shouldLoadPageTracker,
		trackAuthCompletedFromPendingState,
		trackInternalLinkClicked,
		trackLandingPageViewOnce,
		trackRampifyConversion,
		trackSignUp,
		blockSessionAnalytics,
		initializeAnalytics,
		trackReturnVisitIfNeeded,
		trackPageView,
		disableAnalytics
	} from '$lib/analytics';
	import CookieBanner from '$lib/components/CookieBanner.svelte';
	import UserAvatar from '$lib/components/UserAvatar.svelte';
	import AkutHjalpPanel from '$lib/components/AkutHjalpPanel.svelte';
	import { ChevronRight, Menu, PenLine, Search, X } from 'lucide-svelte';
	import { PAGE_NAMES, currentPageName, pageHref } from '$lib/navigation/page-names';
	import { DIARY_ENTRIES_CHANGED_EVENT } from '$lib/diary-events';
	import {
		ANALYTICS_CONSENT_EVENT,
		getAnalyticsConsent,
		hasAnalyticsConsent,
		cookieBannerOpen
	} from '$lib/consent';
	import { PUBLIC_CONTACT_EMAIL, PUBLIC_CONTACT_MAILTO, PUBLIC_CONTACT_PATH } from '$lib/contact';
	import { GENERAL_SAFETY_COPY } from '$lib/safety-copy';
	import { canonicalUrl } from '$lib/seo';
	import { getPageHeadOwnership } from '$lib/seo-head-ownership';
	import { buildSiteJsonLd, serializeJsonLd } from '$lib/site-structured-data';
	import { clearAccountChatHistory, getLocalStorageSafely } from '$lib/state/chat-memory';
	import { page } from '$app/state';
	import type { SupabaseClient, User } from '@supabase/supabase-js';

	const UNDER_CONSTRUCTION = false;

	type NavItem = {
		href: string;
		label: string;
		description?: string;
		external?: boolean;
	};

	type ProfilePanelData = {
		diaryEntryCount: number;
		chatSessionCount: number;
	} | null;

	const memberSinceFormatter = new Intl.DateTimeFormat('sv-SE', {
		month: 'long',
		year: 'numeric'
	});

	const primaryNavItems: NavItem[] = [
		{ href: '/dagbok', label: 'Dagbok' },
		{ href: '/framsteg', label: 'Återblick' },
		{ href: '/chat', label: 'Chatta med AI' },
		{ href: '/guider', label: 'Läs' },
		{ href: '/sa-fungerar-mittpsyke', label: 'Så fungerar det' }
	];

	const guideNavItems: NavItem[] = [
		{ href: '/guider', label: 'Guider', description: 'Förstå besvär och känslor' },
		{ href: '/blogg', label: 'Artiklar', description: 'Läs kunskap och perspektiv' },
		{ href: '/anonyma-berattelser', label: 'Berättelser', description: 'Ta del av andras ord' },
		{ href: '/ovningar', label: 'Övningar', description: 'Prova lugna verktyg' }
	];

	// Navigationen följer kärnprodukten: att skriva är den tydliga
	// direktingången, Framsteg kommer därefter och chatten finns kvar utan att
	// dominera. Det övriga läsbara ligger samlat under "Läs" och i sidfoten.
	const GUEST_WRITE_NAV_ITEM: NavItem = { href: '/dagbok?action=new', label: 'Skriv' };
	const MOBILE_READ_NAV_ITEM: NavItem = { href: '/guider', label: 'Läs' };
	const MOBILE_ABOUT_NAV_ITEM: NavItem = { href: '/om-mittpsyke', label: 'Om MittPsyke' };

	const MOBILE_HOW_NAV_ITEM: NavItem = { href: '/sa-fungerar-mittpsyke', label: 'Så fungerar det' };

	const mobileGuestPrimaryNavItems: NavItem[] = [
		GUEST_WRITE_NAV_ITEM,
		{ href: '/framsteg', label: 'Återblick' },
		{ href: '/chat', label: 'Chatta med AI' },
		MOBILE_READ_NAV_ITEM,
		MOBILE_HOW_NAV_ITEM
	];

	// Inloggad navigation (produktspecifikation 2027, avsnitt 6): headern har
	// logotyp, Min sida, Akut hjälp, menyn och profilmenyn. Menyn börjar med
	// Startsidan och Min sida (beslut 2026-12-27) och har sedan de fem
	// huvudingångarna, samma som korten på Min sida. Samma meny på desktop och mobil.
	// Namn och länkar kommer från den centrala route-mappningen.
	const navItem = (label: (typeof PAGE_NAMES)[keyof typeof PAGE_NAMES]): NavItem => ({ href: pageHref(label), label });

	const signedInMenuItems: NavItem[] = [
		navItem(PAGE_NAMES.start),
		navItem(PAGE_NAMES.minSida),
		navItem(PAGE_NAMES.dagbok),
		navItem(PAGE_NAMES.chat),
		navItem(PAGE_NAMES.aterblick),
		navItem(PAGE_NAMES.hittaStod),
		navItem(PAGE_NAMES.artiklar)
	];

	// Sidindikatorn bredvid logotypen visar var den inloggade befinner sig.
	const currentPageLabel = $derived(currentPageName(page.url.pathname));

	const mobileReadSubNavItems: NavItem[] = [
		{ href: '/blogg', label: 'Artiklar' },
		{ href: '/anonyma-berattelser', label: 'Berättelser' },
		{ href: '/ovningar', label: 'Övningar' }
	];


	function isActive(href: string): boolean {
		const path = page.url.pathname;
		// Ett ankare på startsidan är en genväg till ett avsnitt, inte en egen sida.
		if (href.startsWith('/#')) return false;
		const normalizedHref = href.split('#')[0].split('?')[0];

		if (normalizedHref === '/dashboard/installningar') {
			return path === '/dashboard/installningar';
		}

		// Min sida är exakt /dashboard - undersidorna har egna punkter
		// och ska inte markera Min sida som aktiv.
		if (normalizedHref === '/dashboard') {
			return path === '/dashboard';
		}

		if (normalizedHref === '/framsteg') return path === '/framsteg';

		if (normalizedHref === '/dagbok/checkin') {
			return path === '/dagbok' || path.startsWith('/dagbok/') || path === '/journalforing';
		}

		return normalizedHref === '/'
			? path === '/'
			: path === normalizedHref || path.startsWith(normalizedHref + '/');
	}

	function normalizeText(value: unknown): string | null {
		if (typeof value !== 'string') return null;
		const trimmed = value.trim();
		return trimmed.length > 0 ? trimmed : null;
	}

	const fallbackDescription =
		'Digitalt stöd för att skriva, reflektera och se mönster över tid. Skriv lokalt utan konto eller använd AI-chatten.';
	const ogDescription = $derived(page.data?.description || fallbackDescription);
	const ogImage = $derived(page.data?.ogImage ?? canonicalUrl('/og-image.png'));
	const pageCanonical = $derived(page.data?.canonical ?? canonicalUrl(page.url.pathname));
	const pageHead = $derived(getPageHeadOwnership(page.error ? null : page.route.id));

	function getProfileName(profileDisplayName: string | null, sessionUser: User | null) {
		const metadata = sessionUser?.user_metadata as Record<string, unknown> | undefined;
		return (
			profileDisplayName ??
			normalizeText(metadata?.display_name) ??
			normalizeText(metadata?.full_name) ??
			normalizeText(metadata?.name) ??
			'Du'
		);
	}

	function getMemberSinceLabel(createdAt: string | undefined) {
		if (!createdAt) return 'okänd';
		const parsed = new Date(createdAt);
		if (Number.isNaN(parsed.getTime())) return 'okänd';
		return memberSinceFormatter.format(parsed);
	}

	let { children, data } = $props();
	// Organization, WebApplication och (bara på startsidan) WebSite i ett @graph.
	const siteJsonLd = $derived(
		buildSiteJsonLd({
			includeWebSite: page.url.pathname === '/',
			contactEmail: PUBLIC_CONTACT_EMAIL
		})
	);

	const isChat = $derived(page.url.pathname === '/chat' || page.url.pathname.startsWith('/chat/'));
	const isPrivateOrUtilityPage = $derived(
		Boolean(
			page.route.id &&
			(
				page.route.id.includes('/dashboard') ||
				page.route.id.includes('/framsteg') ||
				page.route.id.includes('/login') ||
				page.route.id.includes('/register')
			)
		)
	);
	const isProductPage = $derived(
		page.url.pathname.startsWith('/dashboard/') ||
		page.url.pathname === '/framsteg'
	);

	let user = $state<User | null>(null);
	let displayName = $state<string | null>(null);
	let mobileMenuOpen = $state(false);
	let mobileMenuButtonRef = $state<HTMLButtonElement | null>(null);
	let mobileMenuRef = $state<HTMLDivElement | null>(null);
	let mobileSearchOpen = $state(false);
	let profilePanelOpen = $state(false);
	let analyticsEnabled = $state(false);
	let signUpTracked = $state(false);
	let lastTrackedPagePath = $state('');
	let profileRequestVersion = 0;
	let layoutSummaryRequestVersion = 0;
	let seededServerUserId = '';
	let syncedProfileUserId = '';
	let loadedLayoutSummaryUserId = '';
	let profileButtonRef = $state<HTMLButtonElement | null>(null);
	let profilePanelRef = $state<HTMLDivElement | null>(null);
	let resourcesMenuRef = $state<HTMLDetailsElement | null>(null);
	let mobileSearchInputRef = $state<HTMLInputElement | null>(null);
	let profilePanelData = $state<ProfilePanelData>(null);
	let layoutSummaryLoading = $state(false);
	let layoutSummaryError = $state<string | null>(null);
	let supabaseClientPromise: Promise<SupabaseClient> | null = null;

	const serverUser = $derived(data?.authenticatedUser ?? null);

	// Sätts först när syncUser() faktiskt kört, alltså när klienten läst
	// sessionen. Dessförinnan säger `user` bara "vet inte än", inte "utloggad".
	let clientAuthResolved = $state(false);

	// Headerns enda auth-källa. `user` är $state(null) och fylls först av en
	// $effect som kräver browser + en dynamisk import av supabase-klienten -
	// under SSR och hela hydreringen är den alltså null även för en inloggad
	// användare, och headern renderade då "Logga in"/"Registrera" för alla.
	// Serverns getUser() vet redan svaret vid SSR, så den gäller tills klienten
	// tagit över (som behövs för in- och utloggning utan omladdning).
	const currentUser = $derived(clientAuthResolved ? user : serverUser);
	// Mobilens direktingång Skriv finns bara för gäster. Inloggade når dagboken
	// via Min sida och menyn.
	const mobileWriteNavItem = GUEST_WRITE_NAV_ITEM;

	const profileName = $derived(getProfileName(displayName, currentUser));
	const memberSinceLabel = $derived(getMemberSinceLabel(currentUser?.created_at));
	const diaryEntryTooltip = $derived(
		layoutSummaryLoading
			? 'Hämtar dagboksinlägg'
			: `${profilePanelData?.diaryEntryCount ?? 0} dagboksinlägg`
	);
	const shouldUseClientAuth = $derived(Boolean(serverUser || isPrivateOrUtilityPage));

	function getSupabaseClient() {
		if (!browser) return null;
		supabaseClientPromise ??= import('$lib/supabase').then(({ supabase }) => supabase);
		return supabaseClientPromise;
	}

	async function syncUser(sessionUser: User | null) {
		if (sessionUser) blockSessionAnalytics();
		// Chatthistorik som ligger kvar lokalt från ett annat konto, eller från en
		// session som har tagit slut, tas bort. Den inloggades egen historik
		// behålls. Körs vid start, inloggning, utloggning och kontobyte, och i
		// andra öppna flikar via Supabase-klientens auth-händelser.
		clearAccountChatHistory(getLocalStorageSafely(), sessionUser?.id ?? null);
		user = sessionUser;
		clientAuthResolved = true;
		const requestVersion = ++profileRequestVersion;

		if (!sessionUser) {
			displayName = null;
			profilePanelOpen = false;
			profilePanelData = null;
			syncedProfileUserId = '';
			loadedLayoutSummaryUserId = '';
			return;
		}

		if (loadedLayoutSummaryUserId !== sessionUser.id) {
			loadedLayoutSummaryUserId = sessionUser.id;
			void loadLayoutSummary();
		}
		trackAuthCompletedFromPendingState();
		if (syncedProfileUserId === sessionUser.id) return;
		syncedProfileUserId = sessionUser.id;

		const supabase = await getSupabaseClient();
		if (!supabase) return;

		const { data, error } = await supabase
			.from('profiles')
			.select('display_name')
			.eq('id', sessionUser.id)
			.maybeSingle();

		if (requestVersion !== profileRequestVersion) return;

		if (error) {
			displayName = null;
			return;
		}

		const nextName = typeof data?.display_name === 'string' ? data.display_name.trim() : '';
		displayName = nextName.length > 0 ? nextName : null;
	}

	async function loadLayoutSummary() {
		if (!browser) return;
		const requestVersion = ++layoutSummaryRequestVersion;
		layoutSummaryLoading = true;
		layoutSummaryError = null;

		try {
			const response = await fetch('/api/layout-summary', { cache: 'no-store' });
			if (!response.ok) throw new Error('Kunde inte hämta profilöversikt.');
			const summary = (await response.json()) as {
				profilePanel: ProfilePanelData;
			};
			if (requestVersion !== layoutSummaryRequestVersion) return;
			profilePanelData = summary.profilePanel ?? null;
		} catch (error) {
			if (requestVersion !== layoutSummaryRequestVersion) return;
			layoutSummaryError = error instanceof Error ? error.message : 'Kunde inte hämta profilöversikt.';
		} finally {
			if (requestVersion === layoutSummaryRequestVersion) layoutSummaryLoading = false;
		}
	}

	$effect(() => {
		if (!browser || !shouldUseClientAuth) return;

		let cancelled = false;
		let unsubscribe: (() => void) | undefined;

		void getSupabaseClient()?.then((supabase) => {
			if (cancelled) return;

			// Endast en av servern verifierad användare får användas för första UI-renderingen.
			if (serverUser) {
				if (seededServerUserId !== serverUser.id) {
					seededServerUserId = serverUser.id;
					void syncUser(serverUser);
				} else if (user?.id !== serverUser.id) {
					void syncUser(serverUser);
				}
			} else {
				seededServerUserId = '';
				supabase.auth.getSession().then(({ data: sessionData }) => {
					void syncUser(sessionData.session?.user ?? null);
				});
			}

			const {
				data: { subscription }
			} = supabase.auth.onAuthStateChange((_event, session) => {
				void syncUser(session?.user ?? null);
			});
			unsubscribe = () => subscription.unsubscribe();
		});

		return () => {
			cancelled = true;
			unsubscribe?.();
		};
	});

	let logoutPending = $state(false);
	let logoutError = $state('');
	const diaryLeave = setContext<DiaryLeaveContext>(DIARY_LEAVE_CONTEXT, {
		get logoutPending() { return logoutPending; }
	});

	function logout() {
		if (logoutPending) return;
		const leave = () => void finishLogout();
		if (diaryLeave.confirmLeave) diaryLeave.confirmLeave(leave);
		else leave();
	}

	async function finishLogout() {
		if (logoutPending) return;
		logoutPending = true;
		logoutError = '';
		profilePanelOpen = false;
		mobileMenuOpen = false;
		try {
			const supabase = await getSupabaseClient();
			if (!supabase) throw new Error('Missing auth client');
			const { error } = await supabase.auth.signOut();
			if (error) throw error;
			// Rensas även här, så att det sker innan sidan lämnas oavsett i vilken
			// ordning auth-händelsen hinner köras.
			clearAccountChatHistory(getLocalStorageSafely());
			window.location.href = '/login';
		} catch {
			logoutPending = false;
			logoutError = 'Utloggningen kunde inte bekräftas. Försök igen.';
		}
	}

	function toggleProfilePanel() {
		profilePanelOpen = !profilePanelOpen;
		if (profilePanelOpen) mobileMenuOpen = false;
	}

	function closeProfilePanel() {
		profilePanelOpen = false;
	}

	function openMobileSearch() {
		mobileSearchOpen = true;
		mobileMenuOpen = false;
		profilePanelOpen = false;
	}

	function closeMobileSearch() {
		mobileSearchOpen = false;
	}

	function closeResourcesMenu() {
		if (resourcesMenuRef) resourcesMenuRef.open = false;
	}

	function pageKey(url: URL) {
		return `${url.pathname}${url.search}`;
	}

	function trackCurrentPage(url?: URL) {
		if (!url) return;

		const nextPageKey = pageKey(url);
		if (analyticsEnabled && lastTrackedPagePath !== nextPageKey) {
			trackPageView(url);
			trackLandingPageViewOnce(url);
			trackReturnVisitIfNeeded();
			lastTrackedPagePath = nextPageKey;
		}

	}

	function handleInternalLinkClick(event: MouseEvent) {
		if (!analyticsEnabled || !browser) return;

		const target = event.target;
		if (!(target instanceof Element)) return;

		const anchor = target.closest('a[href]');
		if (!(anchor instanceof HTMLAnchorElement)) return;

		const href = anchor.getAttribute('href');
		if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;

		let destination: URL;
		try {
			destination = new URL(href, window.location.href);
		} catch {
			return;
		}

		if (destination.origin !== window.location.origin || isPrivateLocation(destination)) return;

		trackInternalLinkClicked({
			destination: destination.pathname
		});
	}

	// Lyssnaren körs i capture-fasen, före både Rampify och SvelteKit, så att en
	// länk till en känslig sida (chatten, sökningen) blir en hel sidladdning och
	// Rampify aldrig ser den känsliga adressen via pushState.
	function handleTrackerBoundaryClick(event: MouseEvent) {
		if (event.defaultPrevented) return;
		if (event.type === 'auxclick' && event.button !== 1) return;

		const target = event.target;
		if (!(target instanceof Element)) return;
		const anchor = target.closest('a[href]');
		if (!(anchor instanceof HTMLAnchorElement)) return;

		let destination: URL;
		try {
			destination = new URL(anchor.href);
		} catch {
			return;
		}
		if (!needsTrackerFreeNavigation(destination)) return;

		event.preventDefault();
		const opensNewTab =
			event.type === 'auxclick' ||
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			(anchor.target !== '' && anchor.target !== '_self');
		if (opensNewTab) {
			window.open(destination.href, '_blank', 'noopener');
		} else {
			// Ingen SPA-rendering startar eftersom klicket är förhindrat, så GA:s
			// internal_link_clicked får fortfarande skickas för klicket.
			window.location.assign(destination.href);
		}
	}

	// Samma gräns för GET-formulär, t.ex. sökfältet i headern (/sok?q=…).
	// SvelteKit tar inte över ett förhindrat submit.
	function handleTrackerBoundarySubmit(event: SubmitEvent) {
		if (event.defaultPrevented) return;
		const form = event.target;
		if (!(form instanceof HTMLFormElement) || form.method.toLowerCase() !== 'get') return;

		let destination: URL;
		try {
			destination = new URL(form.action);
		} catch {
			return;
		}
		const params = new URLSearchParams();
		for (const [name, value] of new FormData(form, event.submitter)) {
			if (typeof value === 'string') params.append(name, value);
		}
		destination.search = params.toString();
		if (!needsTrackerFreeNavigation(destination)) return;
		event.preventDefault();
		markFullNavigationPending();
		window.location.assign(destination.href);
	}

	function syncAnalyticsConsent() {
		if (!browser) return;

		const consentStatus = getAnalyticsConsent();
		const hasConsent = hasAnalyticsConsent();
		analyticsEnabled = ANALYTICS_ENABLED && hasConsent;

		if (!analyticsEnabled) {
			lastTrackedPagePath = '';
			disableAnalytics();
			// Rampify kan inte stängas av när det väl körs. Ett återkallat samtycke
			// laddar därför om sidan, och det nya dokumentet laddar aldrig skriptet.
			if (isTrackerLoaded()) {
				markFullNavigationPending();
				window.location.reload();
				return;
			}
		} else {
			initializeAnalytics();
		}

		trackCurrentPage(new URL(window.location.href));
	}

	$effect(() => {
		if (!browser) return;

		syncAnalyticsConsent();

		const handleConsentChange = () => {
			syncAnalyticsConsent();
		};

		window.addEventListener(ANALYTICS_CONSENT_EVENT, handleConsentChange);
		document.addEventListener('click', handleInternalLinkClick);
		window.addEventListener('click', handleTrackerBoundaryClick, true);
		window.addEventListener('auxclick', handleTrackerBoundaryClick, true);
		window.addEventListener('submit', handleTrackerBoundarySubmit, true);
		const removeTrackerPrivacyBoundary = installTrackerPrivacyBoundary();

		return () => {
			window.removeEventListener(ANALYTICS_CONSENT_EVENT, handleConsentChange);
			document.removeEventListener('click', handleInternalLinkClick);
			window.removeEventListener('click', handleTrackerBoundaryClick, true);
			window.removeEventListener('auxclick', handleTrackerBoundaryClick, true);
			window.removeEventListener('submit', handleTrackerBoundarySubmit, true);
			removeTrackerPrivacyBoundary();
		};
	});

	$effect(() => {
		if (!browser || !data?.signUpCompleted || signUpTracked) return;

		signUpTracked = true;
		trackSignUp();
		// Servern har bekräftat ett nytt konto (före e-postverifieringen, som
		// öppnar en ny session). Bara etiketten skickas.
		trackRampifyConversion('signup');
	});

	$effect(() => {
		if (!browser) return;

		const handleDiaryEntriesChanged = () => {
			if (user) void loadLayoutSummary();
		};

		window.addEventListener(DIARY_ENTRIES_CHANGED_EVENT, handleDiaryEntriesChanged);

		return () => {
			window.removeEventListener(DIARY_ENTRIES_CHANGED_EVENT, handleDiaryEntriesChanged);
		};
	});

	// MittPsyke har en enda marinblå färgpalett (beslut 2026-12-26). Tidigare
	// valda färgteman sparades i webbläsaren; nyckeln tas bort så att ingen
	// gammal färg kan ligga kvar. Valet i kontots metadata (profile_theme) rörs
	// inte och följer med i dataexporten som en historisk uppgift.
	$effect(() => {
		if (!browser) return;
		try {
			localStorage.removeItem('mittpsyke:theme');
		} catch {
			// Lagringen kan vara avstängd; då finns inget att ta bort.
		}
	});

	// Samma gräns för goto(), formulär och bakåt/framåt: kör Rampify redan på
	// sidan laddas den känsliga sidan som ett nytt dokument, där Rampify aldrig laddas.
	beforeNavigate(({ to, type, cancel }) => {
		if (!to?.url || type === 'leave' || !needsTrackerFreeNavigation(to.url)) return;

		markFullNavigationPending();
		if (type === 'popstate') {
			// Adressen har redan bytts vid popstate. En omladdning behåller historiken.
			window.location.reload();
			return;
		}

		cancel();
		window.location.assign(to.url.href);
	});

	// Låt SvelteKit återställa scroll direkt vid sidbyte och back/forward.
	onNavigate(() => {
		delete document.documentElement.dataset.smoothScroll;
	});

	afterNavigate(({ to }) => {
		document.documentElement.dataset.smoothScroll = '';
		mobileMenuOpen = false;
		mobileSearchOpen = false;
		profilePanelOpen = false;
		closeResourcesMenu();
		if (to?.url) {
			trackCurrentPage(to.url);
		}
	});

	$effect(() => {
		if (!browser) return;

		const onPointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (!resourcesMenuRef?.open || !(target instanceof Node)) return;
			if (resourcesMenuRef.contains(target)) return;
			closeResourcesMenu();
		};

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') closeResourcesMenu();
		};

		document.addEventListener('pointerdown', onPointerDown);
		document.addEventListener('keydown', onKeyDown);

		return () => {
			document.removeEventListener('pointerdown', onPointerDown);
			document.removeEventListener('keydown', onKeyDown);
		};
	});

	// Mobilmenyn stängs med Escape som profilpanelen, och fokus går tillbaka
	// till menyknappen så tangentbordet inte hamnar i ingenstans.
	$effect(() => {
		if (!browser || !mobileMenuOpen) return;

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return;
			mobileMenuOpen = false;
			mobileMenuButtonRef?.focus();
		};

		// Klick utanför menyn och menyknappen stänger menyn. Fokus flyttas inte,
		// så den som klickar någon annanstans hamnar där den klickade.
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (!(target instanceof Node)) return;
			if (mobileMenuRef?.contains(target) || mobileMenuButtonRef?.contains(target)) return;
			mobileMenuOpen = false;
		};

		document.addEventListener('keydown', onKeyDown);
		document.addEventListener('pointerdown', onPointerDown);
		return () => {
			document.removeEventListener('keydown', onKeyDown);
			document.removeEventListener('pointerdown', onPointerDown);
		};
	});

	$effect(() => {
		if (!browser || !profilePanelOpen) return;

		const onPointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (!(target instanceof Node)) return;
			if (profilePanelRef?.contains(target) || profileButtonRef?.contains(target)) return;
			profilePanelOpen = false;
		};

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') profilePanelOpen = false;
		};

		document.addEventListener('pointerdown', onPointerDown);
		document.addEventListener('keydown', onKeyDown);

		return () => {
			document.removeEventListener('pointerdown', onPointerDown);
			document.removeEventListener('keydown', onKeyDown);
		};
	});

	$effect(() => {
		if (!browser || !mobileSearchOpen) return;

		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		const focusFrame = requestAnimationFrame(() => mobileSearchInputRef?.focus());
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') closeMobileSearch();
		};

		document.addEventListener('keydown', onKeyDown);

		return () => {
			cancelAnimationFrame(focusFrame);
			document.body.style.overflow = previousOverflow;
			document.removeEventListener('keydown', onKeyDown);
		};
	});

</script>

<svelte:head>
	<link rel="preload" href={bodyFontRegular} as="font" type="font/woff2" crossorigin="anonymous" />
    <meta name="seobility" content="071531d0f6c0c987d277990fe526c5d4" />
	{#if !shouldLoadPageTracker(page.url.pathname)}
		<!-- Nästa sida som laddas från en känslig sida får bara ursprunget som
		     referrer, aldrig /chat/<ämne> eller /sok?q=<söktext>. Rampify läser
		     document.referrer oförändrad. -->
		<meta name="referrer" content="strict-origin" />
	{/if}
	{#if UNDER_CONSTRUCTION}
		<title>MittPsyke - Under konstruktion</title>
		<meta
			name="description"
			content="MittPsyke är tillfälligt under konstruktion medan vi arbetar med förbättringar."
		/>
	{:else}
		{#if !page.error && !pageHead.title}
			<title>{page.data?.title ? `${page.data.title} | MittPsyke` : 'Psykiskt stöd online | Verktyg mot ångest | MittPsyke'}</title>
		{/if}

		{#if !pageHead.description}
			<meta name="description" content={ogDescription} />
		{/if}

		{#if !pageHead.robots && (isPrivateOrUtilityPage || page.data?.noindex)}
			<meta name="robots" content="noindex, nofollow" />
		{/if}
		<meta name="author" content="MittPsyke" />

		{#if !pageHead.ogText}
			<meta property="og:title" content={page.data?.title ? `${page.data.title} | MittPsyke` : 'MittPsyke – Psykiskt stöd online'} />
			<meta
				property="og:description"
				content={ogDescription}
			/>
		{/if}
		{#if !pageHead.ogType}
			<meta property="og:type" content={page.data?.ogType ?? 'website'} />
		{/if}
		<meta property="og:site_name" content="MittPsyke" />

		{#if !pageHead.ogUrl}
			<meta property="og:url" content={pageCanonical} />
		{/if}
		<meta property="og:image" content={ogImage} />

		<link rel="alternate" hreflang="sv" href={pageCanonical} />

		{#if !pageHead.twitterCard}
			<meta name="twitter:card" content="summary_large_image" />
		{/if}
		{#if !pageHead.twitterText}
			<meta name="twitter:title" content={page.data?.title ? `${page.data.title} | MittPsyke` : 'MittPsyke – Psykiskt stöd online'} />
			<meta
				name="twitter:description"
				content={ogDescription}
			/>
		{/if}
		<meta name="twitter:image" content={ogImage} />
		{@html `<script type="application/ld+json">${serializeJsonLd(siteJsonLd)}<\/script>`}
	{/if}
</svelte:head>

{#if UNDER_CONSTRUCTION}
	<main class="maintenance-screen">
		<section class="maintenance-card" aria-label="Under konstruktion">
			<h1>MittPsyke</h1>
			<p class="subtitle">Sidan är tillfälligt under konstruktion.</p>
			<p class="details">
				Vi arbetar lugnt och metodiskt med förbättringar. Tack för ditt tålamod.
			</p>
		</section>
	</main>
{:else}
	<a href="#main-content" class="skip-link">Hoppa till innehåll</a>
		<header
			class="site-header sticky top-0 z-30 bg-[hsl(var(--background)/0.94)] supports-[backdrop-filter]:backdrop-blur"
			class:chat-header={isChat}
		>
		<div class="site-header-inner flex items-center justify-between gap-2 px-5 py-3.5 md:gap-3">
			<div class="flex min-w-0 flex-1 items-center gap-2 md:gap-4 lg:gap-0 lg:flex-none">
				<a
					href="/"
					class="brand-link min-w-0 self-center opacity-95 hover:opacity-100 transition-opacity"
					aria-label="MittPsyke startsida"
					data-sveltekit-reload
				>
					<span class="brand-wordmark">MittPsyke</span>
				</a>
				{#if currentUser}
					<!-- Sidindikator, ingen länk: Min sida och övriga sidor nås via menyn.
					     Visas bara när sidan har ett namn i den centrala mappningen. -->
					{#if currentPageLabel}
						<p class="page-indicator text-sm" data-testid="page-indicator">
							<ChevronRight class="page-indicator-chevron" size={16} aria-hidden="true" />
							<span class="sr-only">Du är på: </span>
							<span class="page-indicator-label" title={currentPageLabel}>{currentPageLabel}</span>
						</p>
					{/if}
				{:else}
				<nav class="product-nav hidden lg:flex items-center gap-3" aria-label="Navigering">
					{#each primaryNavItems as item}
						{#if item.href === '/guider'}
							<details bind:this={resourcesMenuRef} class="resources-dropdown">
								<summary class="text-sm transition-opacity {isActive(item.href) || guideNavItems.some((guideItem) => isActive(guideItem.href)) ? 'opacity-100 underline' : 'opacity-80 hover:opacity-100 hover:underline'}">{item.label}</summary>
								<div class="resources-dropdown-menu">
									{#each guideNavItems as guideItem}
										<a href={guideItem.href} class="resources-dropdown-link" onclick={closeResourcesMenu} aria-current={isActive(guideItem.href) ? 'page' : undefined}>
											<span class="resources-dropdown-label">{guideItem.label}</span>
											<span class="resources-dropdown-description">{guideItem.description}</span>
										</a>
									{/each}
								</div>
							</details>
						{:else}
							<a
								href={item.href}
								class="text-sm transition-opacity {isActive(item.href) ? 'opacity-100 underline' : 'opacity-80 hover:opacity-100 hover:underline'}"
								target={item.external ? '_blank' : undefined}
								rel={item.external ? 'noopener noreferrer' : undefined}
								aria-current={isActive(item.href) ? 'page' : undefined}
							>
								{item.label}
							</a>
						{/if}
					{/each}
				</nav>
				{/if}
			</div>

			<div class="flex shrink-0 items-center gap-1 md:gap-3">
				<!-- Gästens enda direktingång i mobil är kärnhandlingen Skriv. Övriga
				     vägar ligger i menyn i produktens ordning. -->
				{#if !currentUser}
				<nav class="mobile-quick-nav" aria-label="Snabbnavigering">
					<a
						href={mobileWriteNavItem.href}
						class="mobile-quick-link mobile-quick-link-write"
						onclick={() => {
							mobileMenuOpen = false;
							profilePanelOpen = false;
						}}
						aria-current={isActive(mobileWriteNavItem.href) ? 'page' : undefined}
					>
						<PenLine size={15} aria-hidden="true" />
						<span class="mobile-quick-label">{mobileWriteNavItem.label}</span>
					</a>
				</nav>
				<a
					href="/sok"
					class="search-nav-link hidden lg:inline-flex text-sm transition-opacity {isActive('/sok') ? 'opacity-100 underline' : 'opacity-85 hover:opacity-100 hover:underline'}"
					aria-label="Sök på MittPsyke"
					aria-current={isActive('/sok') ? 'page' : undefined}
				>
					<Search size={16} aria-hidden="true" />
				</a>
				{/if}
				<!-- Akut hjälp syns alltid, för gäster och inloggade, utan att någon
				     meny behöver öppnas (produktspecifikation 2027, avsnitt 9). -->
				<AkutHjalpPanel />
				{#if !currentUser}
					<div class="hidden lg:flex items-center gap-3">
						<a href={PUBLIC_CONTACT_PATH} class="text-sm opacity-80 hover:opacity-100 hover:underline transition-opacity" aria-current={isActive(PUBLIC_CONTACT_PATH) ? 'page' : undefined}>Kontakt</a>
						<a href="/login" class="text-sm opacity-85 hover:opacity-100 hover:underline transition-opacity">Logga in</a>
						<a href="/register" class="text-sm opacity-85 hover:opacity-100 hover:underline transition-opacity">Registrera</a>
					</div>
				{/if}

					{#if currentUser}
						<div class="relative">
							<div class="profile-trigger">
								<button
									type="button"
									bind:this={profileButtonRef}
									class="profile-avatar-link"
									aria-label="Öppna profilmeny"
									aria-haspopup="dialog"
									aria-expanded={profilePanelOpen}
									aria-controls={profilePanelOpen ? 'header-profile-panel' : undefined}
									aria-describedby="diary-count-tooltip"
									onclick={toggleProfilePanel}
								>
									<UserAvatar
										name={profileName}
										seed={currentUser?.id ?? profileName}
										size="md"
										label={`${profileName} profilbild`}
										decorative
									/>
									<span id="diary-count-tooltip" class="profile-avatar-tooltip" role="tooltip">
										{diaryEntryTooltip}
									</span>
								</button>
							</div>

							{#if profilePanelOpen}
								<div
									id="header-profile-panel"
									bind:this={profilePanelRef}
									role="dialog"
									aria-label="Din profil"
									class="profile-panel"
								>
									<div class="profile-panel-header">
										<UserAvatar
											name={profileName}
											seed={currentUser?.id ?? profileName}
											size="lg"
											label={`${profileName} profilbild`}
											decorative
										/>
										<div class="min-w-0">
											<p class="text-sm font-medium leading-tight">{profileName}</p>
											<p class="text-xs opacity-65">Medlem sedan {memberSinceLabel}</p>
										</div>
									</div>

									<div class="profile-panel-stats" aria-label="Din statistik">
										<p class="profile-panel-stat">
											<span>Dagboksinlägg</span>
											<strong>{layoutSummaryLoading ? '...' : (profilePanelData?.diaryEntryCount ?? 0)}</strong>
										</p>
										<p class="profile-panel-stat">
											<span>Chattsessioner</span>
											<strong>{layoutSummaryLoading ? '...' : (profilePanelData?.chatSessionCount ?? 0)}</strong>
										</p>
									</div>
									{#if layoutSummaryError}
										<p class="profile-panel-error">{layoutSummaryError}</p>
									{/if}

									<div class="profile-panel-links" aria-label="Konto">
										<a href="/dashboard/installningar" class="profile-panel-link" onclick={closeProfilePanel}>Inställningar och konto</a>
										<button type="button" class="profile-panel-link" onclick={logout} disabled={logoutPending}>Logga ut</button>
									</div>
								</div>
							{/if}
						</div>
					{/if}


				<!-- Menyn är en flytande panel under knappen, ovanpå innehållet, så att
				     sidan inte flyttas när den öppnas. Panelen ligger direkt efter knappen
				     så att tabbordningen går från knappen in i menyn. -->
				<div class="mobile-menu-anchor {currentUser ? '' : 'lg:hidden'}">
				<button
					type="button"
					bind:this={mobileMenuButtonRef}
					class="mobile-menu-button inline-flex items-center justify-center rounded-md px-2.5 py-2 text-sm opacity-80 hover:opacity-100 transition-opacity"
					aria-label={mobileMenuOpen ? 'Stäng meny' : 'Öppna meny'}
					aria-expanded={mobileMenuOpen}
					aria-controls={mobileMenuOpen ? 'mobile-menu' : undefined}
						onclick={() => {
							profilePanelOpen = false;
							mobileMenuOpen = !mobileMenuOpen;
						}}
				>
					{#if mobileMenuOpen}
						<X class="mobile-menu-icon" size={24} aria-hidden="true" />
					{:else}
						<Menu class="mobile-menu-icon" size={24} aria-hidden="true" />
					{/if}
				</button>
				{#if mobileMenuOpen}
					<div id="mobile-menu" bind:this={mobileMenuRef} class="mobile-menu-panel" role="navigation" aria-label={currentUser ? 'Meny' : 'Mobilmeny'}>
						{#snippet mobileMenuLink(item: NavItem, extraClass: string)}
							<a
								href={item.href}
								class="mobile-menu-link {extraClass} text-sm transition-opacity {isActive(item.href) ? 'opacity-100 underline' : 'opacity-80 hover:opacity-100 hover:underline'}"
								target={item.external ? '_blank' : undefined}
								rel={item.external ? 'noopener noreferrer' : undefined}
								onclick={() => (mobileMenuOpen = false)}
								aria-current={isActive(item.href) ? 'page' : undefined}
							>
								{item.label}
							</a>
						{/snippet}
						{#if currentUser}
							<!-- Inloggad: Startsidan, Min sida och de fem huvudingångarna. Inställningar och
							     utloggning ligger i profilmenyn, akut hjälp i headern. -->
							{#each signedInMenuItems as item}
								{@render mobileMenuLink(item, '')}
							{/each}
						{:else}
						<!-- Huvudvägarna först, i kärnproduktens ordning. Det läsbara ligger
						     indraget under Läs. Efter strecket kommer det som är sekundärt. -->
						{#each mobileGuestPrimaryNavItems as item}
							{@render mobileMenuLink(item, item === mobileWriteNavItem ? 'mobile-menu-link-write' : '')}
							{#if item === MOBILE_READ_NAV_ITEM}
								{#each mobileReadSubNavItems as subItem}
									{@render mobileMenuLink(subItem, 'mobile-menu-sub-link')}
								{/each}
							{/if}
						{/each}
						<a href="/sok" class="mobile-menu-link mobile-menu-search-link text-sm transition-opacity mobile-menu-group-start {isActive('/sok') ? 'opacity-100 underline' : 'opacity-80 hover:opacity-100 hover:underline'}" onclick={() => (mobileMenuOpen = false)} aria-label="Sök på MittPsyke" aria-current={isActive('/sok') ? 'page' : undefined}>
							<Search size={16} aria-hidden="true" />
							<span>Sök</span>
						</a>
							<a href="/login" class="mobile-menu-link text-sm opacity-85 hover:opacity-100 hover:underline transition-opacity" onclick={() => (mobileMenuOpen = false)}>Logga in</a>
							<a href="/register" class="mobile-menu-link text-sm opacity-85 hover:opacity-100 hover:underline transition-opacity" onclick={() => (mobileMenuOpen = false)}>Registrera</a>
						{@render mobileMenuLink({ href: PUBLIC_CONTACT_PATH, label: 'Kontakt' }, '')}
						<p class="mobile-menu-help pt-1 text-xs opacity-60">Vid akut fara: ring 112</p>
						{/if}
					</div>
				{/if}
				</div>
			</div>
		</div>

		{#if mobileSearchOpen}
			<div
				class="mobile-search-overlay"
				role="dialog"
				aria-modal="true"
				aria-label="Sök"
				tabindex="-1"
				onclick={(event) => {
					if (event.target === event.currentTarget) closeMobileSearch();
				}}
				onkeydown={(event) => {
					if (event.key === 'Escape') closeMobileSearch();
				}}
			>
				<form class="mobile-search-panel" action="/sok" method="GET">
					<input
						bind:this={mobileSearchInputRef}
						class="mobile-search-input"
						type="search"
						name="q"
						autocomplete="off"
						placeholder="Sök guider, artiklar..."
						aria-label="Sök guider och artiklar"
					/>
					<button type="button" class="mobile-search-close" aria-label="Stäng sök" onclick={closeMobileSearch}>
						×
					</button>
				</form>
			</div>
		{/if}

		<p class="logout-message" role="status">{logoutPending ? 'Loggar ut…' : ''}</p>
		<p class="logout-message" role="alert">{logoutError}</p>
		</header>

	<div class="app-shell" class:is-chat-page={isChat}>
		<main id="main-content" class={isProductPage ? 'app-shell-main' : 'mt-6'} class:chat-main={isChat}>
			{@render children()}
		</main>

		{#if !isProductPage && !isChat}
	<footer class="site-footer mt-12">
		<div class="footer-inner">
			<div class="footer-grid">
				<!-- Sidfoten visar bara det som behöver synas på varje sida. Övriga
					 sidor nås via huvudmenyn ("Läs", "Så fungerar det", sök-ikonen) och
					 via Om MittPsyke, som samlar Om skaparen, Redaktionell metod,
					 Ansvar, För organisationer och Feedback. Inga routes är borttagna. -->
				<!-- Kolumn 1: Tjänsten -->
				<div class="footer-col">
					<p class="footer-col-heading">Tjänsten</p>
					<a href="/dagbok" class="footer-link">Dagbok</a>
					<a href="/framsteg" class="footer-link">Återblick</a>
					<a href="/chat" class="footer-link">Chatta anonymt med AI</a>
					<a href="/guider" class="footer-link">Guider</a>
					<a href="/blogg" class="footer-link">Artiklar</a>
					<!-- Månadens ord har ingen annan ingång i menyerna, så den står kvar här. -->
					<a href="/manadens-ord" class="footer-link">Månadens ord</a>
				</div>

				<!-- Kolumn 2: Om MittPsyke -->
				<div class="footer-col">
					<p class="footer-col-heading">Om MittPsyke</p>
					<a href="/om-mittpsyke" class="footer-link">Om tjänsten</a>
					<a href="/ansvarsfull-ai" class="footer-link">Ansvarsfull AI</a>
					<a href="/sa-hanterar-chatten-kriser" class="footer-link">Så hanterar chatten kriser</a>
					<a href="/kontakt-och-villkor" class="footer-link">Kontakt och villkor</a>
				</div>

				<!-- Kolumn 3: Juridiskt & säkerhet -->
				<div class="footer-col">
					<p class="footer-col-heading">Integritet & tillgänglighet</p>
					<a href="/integritet" class="footer-link">Integritetspolicy</a>
					<a href="/cookies-och-leverantorer" class="footer-link">Cookies och leverantörer</a>
					<a href="/tillganglighet" class="footer-link">Tillgänglighet</a>
					<button type="button" onclick={() => cookieBannerOpen.set(true)} class="footer-link footer-link-btn">Cookieinställningar</button>
				</div>

				<!-- Kolumn 4: Akut hjälp + info -->
				<div class="footer-col">
					<p class="footer-col-heading footer-col-heading--emergency">Vid akut läge</p>
					<a href="tel:112" class="footer-link footer-emergency-link">Ring 112</a>
					<a href="tel:90101" class="footer-link footer-emergency-link">Självmordslinjen 90101</a>
					<a href="tel:116111" class="footer-link footer-emergency-link">Bris 116&nbsp;111 (under&nbsp;18)</a>
					<a href="https://www.1177.se" target="_blank" rel="noopener noreferrer" class="footer-link">Vårdråd 1177</a>
					<a href="https://stodlinjer.se" target="_blank" rel="noopener noreferrer" class="footer-link footer-emergency-link">Stödlinjer.se</a>
					<div class="footer-company">
						<p>© {new Date().getFullYear()} MittPsyke</p>
						<p>Enskild näringsverksamhet</p>
						<p>
							<a href="/kontakt-och-villkor" class="footer-link">Org.nr och kontaktuppgifter</a>
						</p>
						<p><a href={PUBLIC_CONTACT_MAILTO} class="footer-link">{PUBLIC_CONTACT_EMAIL}</a></p>
					</div>
				</div>
			</div>

			<p class="footer-disclaimer">
				{GENERAL_SAFETY_COPY} Vid akut fara ring 112 · Vårdråd 1177.
			</p>
		</div>
	</footer>
		{/if}
	</div>

	{#if !isProductPage}
		<CookieBanner />
	{/if}
{/if}

<style>
	.logout-message:not(:empty) {
		padding: 0.5rem 1.25rem;
		border-top: 1px solid hsl(var(--border));
		font-size: 0.875rem;
	}

	:global(#main-content.chat-main) {
		margin-top: 0 !important;
	}

	.site-header {
		top: 0;
		z-index: 60;
		padding-top: env(safe-area-inset-top, 0px);
	}

	.maintenance-screen {
		min-height: 100vh;
		display: grid;
		place-items: center;
		padding: 1.5rem;
		background: var(--layout-maintenance-bg);
	}

	.maintenance-card {
		width: min(560px, 100%);
		padding: 2.5rem 3rem;
		border-radius: var(--radius-card);
		border: 1px solid var(--layout-maintenance-border);
		background: var(--layout-maintenance-surface);
		backdrop-filter: blur(6px);
		text-align: center;
	}

	.maintenance-card h1 {
		margin: 0;
		color: var(--layout-maintenance-text);
		font-family: var(--font-heading);
		font-weight: 850;
		font-size: clamp(1.75rem, 4vw, 2.25rem);
		line-height: 1.1;
		letter-spacing: -0.02em;
	}

	.maintenance-card .subtitle {
		margin: 0.85rem 0 0;
		color: var(--layout-maintenance-muted);
		font-family: var(--font-body);
		font-weight: 400;
		font-size: clamp(1rem, 2.2vw, 1.125rem);
		line-height: 1.6;
	}

	.maintenance-card .details {
		margin: 0.9rem 0 0;
		color: var(--layout-maintenance-subtle);
		font-family: var(--font-body);
		font-weight: 400;
		font-size: 0.95rem;
		line-height: 1.6;
	}

	.footer-company p {
		margin: 0.1rem 0;
	}

	.site-footer {
		border-top: 1px solid var(--layout-footer-border);
		padding: 2.5rem 1.25rem 2rem;
	}

	.footer-inner {
		max-width: 1080px;
		margin: 0 auto;
	}

	.footer-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 2rem 1.5rem;
	}

	@media (min-width: 680px) {
		.footer-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	.footer-col {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
		min-width: 0;
	}

	.footer-col-heading {
		margin: 0 0 0.35rem;
		font-family: var(--font-heading);
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.07em;
		text-transform: uppercase;
		opacity: 0.5;
	}

	.footer-col-heading--emergency {
		color: var(--layout-footer-emergency);
		opacity: 0.75;
	}

	:global(.dark) .footer-col-heading--emergency {
		color: var(--layout-footer-emergency-dark);
	}

	.footer-link {
		display: block;
		font-size: 0.84rem;
		line-height: 1.5;
		opacity: 0.65;
		text-decoration: none;
		color: inherit;
		overflow-wrap: break-word;
		transition: opacity 0.15s ease;
	}

	.footer-link:hover {
		opacity: 1;
	}

	.footer-link-btn {
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		text-align: left;
		font-family: inherit;
		font-size: 0.84rem;
		line-height: 1.5;
	}

	.footer-company {
		margin-top: 1rem;
		font-size: 0.78rem;
		opacity: 0.5;
		line-height: 1.7;
	}

	.footer-company a {
		text-decoration: none;
		color: inherit;
	}

	/* .footer-company är redan nedtonad. Utan detta multipliceras opaciteten
	   med .footer-link och länkarna hamnar på 2,8:1 i kontrast. */
	.footer-company .footer-link {
		opacity: 1;
	}

	.footer-company a:hover {
		opacity: 1;
		text-decoration: underline;
	}

	.footer-disclaimer {
		margin: 2rem 0 0;
		padding-top: 1.25rem;
		border-top: 1px solid var(--layout-footer-border);
		text-align: center;
		font-size: 0.78rem;
		opacity: 0.55;
	}

	.footer-emergency-link {
		color: var(--layout-footer-emergency);
	}

	:global(.dark) .footer-emergency-link {
		color: var(--layout-footer-emergency-dark);
	}

	.skip-link {
		position: absolute;
		left: 1rem;
		top: -3rem;
		z-index: 60;
		padding: 0.65rem 0.9rem;
		border-radius: 12px;
		background: var(--layout-skip-bg);
		color: var(--layout-skip-text);
		border: 1px solid var(--layout-border-soft);
	}

	.skip-link:focus-visible {
		top: 1rem;
	}

	.resources-dropdown {
		position: relative;
	}

	.search-nav-link {
		align-items: center;
		gap: 0.35rem;
	}

	.resources-dropdown summary {
		list-style: none;
		cursor: pointer;
	}

	.resources-dropdown summary::-webkit-details-marker {
		display: none;
	}

	.resources-dropdown summary::after {
		content: '▾';
		font-size: 0.72rem;
	}

	.resources-dropdown-menu {
		position: absolute;
		left: 0;
		top: calc(100% + 0.5rem);
		z-index: 45;
		min-width: 15rem;
		padding: 0.4rem;
		border: 1px solid var(--layout-menu-border);
		border-radius: 12px;
		background: var(--layout-menu-bg);
		box-shadow: 0 14px 30px var(--layout-menu-shadow);
		backdrop-filter: blur(10px);
	}

	:global(.dark) .resources-dropdown-menu {
		border-color: var(--layout-menu-dark-border);
		background: var(--layout-menu-dark-bg);
		box-shadow: 0 16px 34px var(--layout-menu-dark-shadow);
	}

	.resources-dropdown-link {
		display: grid;
		gap: 0.08rem;
		padding: 0.58rem 0.65rem;
		border-radius: 10px;
		font-size: 0.86rem;
		line-height: 1.25;
		transition: background-color 0.15s ease, color 0.15s ease;
	}

	.resources-dropdown-label {
		font-weight: 650;
	}

	.resources-dropdown-description {
		color: hsl(var(--muted-foreground));
		font-family: var(--font-body);
		font-size: 0.75rem;
		font-weight: 400;
		line-height: 1.25;
	}

	.resources-dropdown-link:hover,
	.resources-dropdown-link:focus-visible {
		background: var(--layout-menu-hover);
	}

	:global(.dark) .resources-dropdown-link:hover,
	:global(.dark) .resources-dropdown-link:focus-visible {
		background: var(--layout-menu-dark-hover);
	}

	.mobile-search-overlay {
		position: fixed;
		inset: 0;
		z-index: 70;
		padding: 0.85rem;
		background: hsl(var(--background) / 0.98);
		overscroll-behavior: contain;
	}

	.mobile-search-panel {
		display: flex;
		gap: 0.6rem;
		width: 100%;
	}

	.mobile-search-input {
		min-height: 2.75rem;
		min-width: 0;
		flex: 1;
		border: 1px solid hsl(var(--border));
		border-radius: 999px;
		background: hsl(var(--surface));
		color: hsl(var(--foreground));
		padding: 0.7rem 0.95rem;
		font: inherit;
	}

	.mobile-search-close {
		min-height: 2.75rem;
		min-width: 2.75rem;
		border: 1px solid hsl(var(--border));
		border-radius: 999px;
		background: hsl(var(--surface));
		color: hsl(var(--foreground));
		font-weight: 700;
	}

	@media (max-width: 767px) {
		.chat-main {
			margin-top: 0 !important;
		}

		.chat-header .site-header-inner {
			height: 3.5rem;
			padding-block: 0.3rem;
		}

		.chat-header .brand-link {
			min-height: 2rem;
		}

		:global(.site-header button[aria-label="Växla tema"]) {
			min-width: 2rem;
			min-height: 2rem;
			padding: 0.35rem;
		}
	}

	.mobile-menu-anchor {
		position: relative;
		flex-shrink: 0;
	}

	/* Flytande panel under menyknappen, högerställd, med samma kant, rundning och
	   skugga som profilmenyn. Den ligger ovanpå innehållet och flyttar inget. */
	.mobile-menu-panel {
		position: absolute;
		right: 0;
		top: calc(100% + 0.55rem);
		z-index: 40;
		width: min(88vw, 17rem);
		max-height: calc(100dvh - 5.5rem);
		padding: 0.5rem 1rem;
		overflow-y: auto;
		overscroll-behavior: contain;
		-webkit-overflow-scrolling: touch;
		border-radius: 0.95rem;
		border: 1px solid var(--layout-panel-border);
		background: hsl(var(--background));
		box-shadow: 0 10px 28px var(--layout-panel-shadow);
	}

	:global(.dark) .mobile-menu-panel {
		border-color: var(--layout-panel-dark-border);
		box-shadow: 0 12px 30px var(--layout-panel-dark-shadow);
	}

	.mobile-menu-link {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: 2.75rem;
		margin: 0;
		padding: 0.38rem 0;
		line-height: 1.35;
		text-align: left;
		background: transparent;
		border: 0;
	}

	/* Dubbel klass, så mobilens padding-regel längre ner inte tar bort indraget. */
	.mobile-menu-link.mobile-menu-sub-link {
		padding-left: 0.9rem;
		opacity: 0.78;
	}

	/* Aktuell sida i menyn: tydligare än övriga rader, inte bara via opacitet. */
	.mobile-menu-link[aria-current='page'] {
		font-weight: 600;
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 0.35em;
	}

	.mobile-menu-search-link {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
	}

		.mobile-menu-link + .mobile-menu-link {
			margin-top: 0.08rem;
		}


	.mobile-menu-help {
		margin: 0.5rem 0 0;
	}

	:global(.mobile-menu-icon) {
		display: block;
	}

	.mobile-menu-button {
		border: 1px solid var(--layout-border-soft);
		min-width: 44px;
		min-height: 44px;
	}

	/* Sidindikatorn: diskret chevron och sidnamn. Långa namn kortas med
	   ellips i stället för att tränga undan Akut hjälp eller menyn. */
	.page-indicator {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-width: 0;
		min-height: 44px;
		margin: 0 0 0 clamp(0.4rem, 1.2vw, 0.9rem);
		opacity: 0.9;
	}

	:global(.page-indicator-chevron) {
		flex-shrink: 0;
		opacity: 0.6;
	}

	.page-indicator-label {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* Logotypen får aldrig kortas av för att få plats med något annat. */
	.brand-link {
		flex-shrink: 0;
	}

	/* Smala skärmar: Akut hjälp behåller sin text men tappar ikonen, så att
	   logotypen, sidindikatorn, profilen och menyn får plats utan overflow. */
	@media (max-width: 479px) {
		.site-header :global(.akut-button) {
			padding: 0 0.5rem;
			font-size: 0.8rem;
		}

		.site-header :global(.akut-button svg) {
			display: none;
		}

		.page-indicator {
			margin-left: 0;
			gap: 0.1rem;
			font-size: 0.8rem;
		}

		/* Under 480 px räcker inte bredden till både chevron och sidnamn. */
		:global(.page-indicator-chevron) {
			display: none;
		}
	}

	/* 320–375 px: sidindikatorn döljs för att ge plats åt Akut hjälp och menyn.
	   Aktuell sida syns fortfarande markerad i menyn. */
	@media (max-width: 389px) {
		.page-indicator {
			display: none;
		}
	}

	/* De smalaste skärmarna: gästens Skriv blir en ikonknapp. Texten finns kvar
	   för skärmläsare, och knappen behåller sin tryckyta. */
	@media (max-width: 359px) {
		.mobile-quick-label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
			white-space: nowrap;
		}

		.mobile-quick-link-write {
			min-width: 2.75rem;
		}
	}

	.mobile-quick-nav {
		display: none;
		align-items: center;
		gap: 0.18rem;
	}

	.mobile-quick-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.38rem;
		min-height: 2.75rem;
		padding: 0 0.48rem;
		border-radius: 999px;
		color: hsl(var(--foreground) / 0.82);
		font-family: var(--font-heading);
		font-size: 0.78rem;
		font-weight: 560;
		line-height: 1;
		text-decoration: none;
		white-space: nowrap;
		transition: background-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
	}

	.mobile-quick-link:hover,
	.mobile-quick-link:focus-visible,
	.mobile-quick-link[aria-current='page'] {
		background: var(--layout-menu-hover);
		color: hsl(var(--foreground) / 0.96);
	}

	:global(.dark) .mobile-quick-link:hover,
	:global(.dark) .mobile-quick-link:focus-visible,
	:global(.dark) .mobile-quick-link[aria-current='page'] {
		background: var(--layout-menu-dark-hover);
	}

	/* Skriv är mobilens direktingång: den enda snabblänken med kant och ton,
	   så den syns först utan att bli en skrikig knapp. */
	.mobile-quick-link-write,
	:global(.dark) .mobile-quick-link-write {
		flex-shrink: 0;
		padding: 0 0.85rem;
		border: 1px solid rgba(var(--primary-dark-rgb), 0.5);
		background: var(--primary-dark-soft);
		color: var(--primary-dark);
		font-weight: 680;
	}

	.mobile-quick-link-write:hover,
	.mobile-quick-link-write:focus-visible,
	.mobile-quick-link-write[aria-current='page'],
	:global(.dark) .mobile-quick-link-write:hover,
	:global(.dark) .mobile-quick-link-write:focus-visible,
	:global(.dark) .mobile-quick-link-write[aria-current='page'] {
		border-color: rgba(var(--primary-dark-rgb), 0.8);
		background: var(--primary-dark-soft-hover);
		color: var(--primary-dark);
	}

	.mobile-quick-link-write:focus-visible {
		outline: 3px solid rgba(var(--primary-rgb), 0.34);
		outline-offset: 2px;
	}

	.mobile-menu-link-write {
		color: var(--primary-dark);
		font-weight: 650;
	}

	/* Strecket skiljer huvudvägarna från det sekundära utan ett nytt element. */
	.mobile-menu-link.mobile-menu-group-start {
		margin-top: 0.45rem;
		padding-top: 0.6rem;
		border-top: 1px solid var(--layout-menu-dark-border);
	}

	:global(.dark) .mobile-menu-button,
	:global(.dark) .mobile-menu-panel {
		border-color: var(--layout-menu-dark-border);
	}

	.brand-link {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0.125rem 0;
		line-height: 1;
	}

	.brand-wordmark {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		font-family: var(--font-heading);
		font-size: clamp(1.32rem, 1.16rem + 0.42vw, 1.52rem);
		font-weight: 760;
		letter-spacing: -0.04em;
		line-height: 1;
		white-space: nowrap;
	}

	@media (min-width: 1024px) {
		.product-nav {
			margin-left: clamp(1.75rem, 3vw, 3.5rem);
			flex-shrink: 0;
			white-space: nowrap;
		}
	}

	.profile-trigger {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
	}

	.profile-avatar-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: 9999px;
		border: 1px solid var(--layout-border-soft);
		background: var(--layout-avatar-bg);
		transition: background 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
		color: inherit;
		text-decoration: none;
	}

	.profile-avatar-link {
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		position: relative;
	}

	.profile-avatar-tooltip {
		position: absolute;
		right: 0;
		top: calc(100% + 0.5rem);
		z-index: 50;
		width: max-content;
		max-width: 12rem;
		padding: 0.35rem 0.5rem;
		border-radius: 0.55rem;
		background: hsl(var(--foreground));
		color: hsl(var(--background));
		font-size: 0.72rem;
		line-height: 1.2;
		opacity: 0;
		pointer-events: none;
		transform: translateY(-0.15rem);
		transition: opacity 0.15s ease, transform 0.15s ease;
		white-space: nowrap;
	}

	.profile-avatar-link:hover .profile-avatar-tooltip,
	.profile-avatar-link:focus-visible .profile-avatar-tooltip {
		opacity: 1;
		transform: translateY(0);
	}

	:global(.dark) .profile-avatar-link {
		border-color: var(--layout-avatar-dark-border);
		background: var(--layout-avatar-dark-bg);
	}

	.profile-avatar-link:hover {
		opacity: 1;
		border-color: var(--layout-avatar-hover-border);
		background: var(--layout-avatar-hover-bg);
	}

	:global(.dark) .profile-avatar-link:hover {
		border-color: var(--layout-avatar-dark-hover-border);
		background: var(--layout-avatar-dark-hover-bg);
	}

	.profile-avatar-link:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}

	.profile-panel {
		position: absolute;
		right: 0;
		top: calc(100% + 0.55rem);
		z-index: 40;
		width: min(88vw, 19rem);
		padding: 0.75rem;
		border-radius: 0.95rem;
		border: 1px solid var(--layout-panel-border);
		background: hsl(var(--background));
		box-shadow: 0 10px 28px var(--layout-panel-shadow);
	}

	:global(.dark) .profile-panel {
		border-color: var(--layout-panel-dark-border);
		box-shadow: 0 12px 30px var(--layout-panel-dark-shadow);
	}

	.profile-panel-header {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		margin-bottom: 0.6rem;
	}

	.profile-panel-stats {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.45rem;
		margin-bottom: 0.65rem;
	}

	.profile-panel-stat {
		margin: 0;
		padding: 0.48rem 0.55rem;
		border-radius: 0.72rem;
		background: var(--layout-panel-stat-bg);
		display: grid;
		gap: 0.12rem;
	}

	.profile-panel-stat span {
		font-size: 0.72rem;
		opacity: 0.72;
		line-height: 1.25;
	}

	.profile-panel-stat strong {
		font-size: 1rem;
		font-weight: 620;
		line-height: 1.15;
	}

	.profile-panel-links {
		display: grid;
		gap: 0.38rem;
	}

	.profile-panel-error {
		margin: -0.25rem 0 0.55rem;
		font-size: 0.73rem;
		line-height: 1.35;
		color: hsl(var(--muted-foreground));
	}

	.profile-panel-link {
		display: block;
		width: 100%;
		padding: 0.45rem 0.55rem;
		border: 0;
		border-radius: 0.68rem;
		font-size: 0.84rem;
		line-height: 1.35;
		text-align: left;
		text-decoration: none;
		color: inherit;
		background: var(--layout-panel-link-bg);
		transition: background-color 0.15s ease;
		cursor: pointer;
	}

	.profile-panel-link:hover,
	.profile-panel-link:focus-visible {
		background: var(--layout-panel-link-hover);
		outline: none;
	}

	@media (max-width: 767px) {
		.site-header-inner {
			padding: 0.48rem 0.75rem;
			gap: 0.55rem;
		}

		:global(#main-content) {
			margin-top: 0.75rem !important;
		}

		:global(#main-content.chat-main) {
			margin-top: 0 !important;
		}

		.mobile-quick-nav {
			display: inline-flex;
		}

		:global(.site-disclaimer) {
			margin-top: 1.5rem !important;
		}

		:global(.site-footer) {
			margin-top: 1.75rem !important;
			padding-block: 0.9rem !important;
		}

		.brand-link {
			min-height: 2.75rem;
		}

		.brand-wordmark {
			font-size: 1.22rem;
		}

		.mobile-quick-nav {
			display: inline-flex;
		}

		.profile-avatar-link {
			width: 2.75rem;
			height: 2.75rem;
		}

		:global(.site-header .lg\:hidden) {
			padding: 0.4rem 0.55rem;
		}

		.mobile-menu-panel {
			/* Mobilheadern är ~61 px hög, så 3.4rem lät panelens nederkant hamna
			   utanför skärmen. Cookiebannerns höjd dras av, så att Logga in och
			   Registrera inte hamnar bakom den innan besökaren har valt. */
			max-height: calc(100svh - 4rem - var(--cookie-banner-space, 0px));
			padding: 0.65rem 0.75rem !important;
		}

		.mobile-menu-greeting,
		.mobile-menu-help {
			display: none;
		}

		.mobile-menu-link {
			padding: 0.42rem 0;
		}

		.profile-panel,
		.mobile-menu-panel {
			position: fixed;
			left: 0.75rem;
			right: 0.75rem;
			top: 3.6rem;
			width: auto;
			max-width: none;
		}

		.profile-panel-stats {
			grid-template-columns: minmax(0, 1fr);
		}

		:global(.site-footer) {
			padding: 1.75rem 1rem 1.5rem !important;
		}
	}

	@media (max-width: 640px) {
		.site-header-inner {
			padding: 0.4rem 0.65rem;
			gap: 0.4rem;
		}

		.brand-wordmark {
			font-size: 1.18rem;
		}
	}

	@media (max-width: 370px) {
		.site-header-inner {
			padding-inline: 0.55rem;
			gap: 0.35rem;
		}

		.brand-wordmark {
			font-size: 1.05rem;
		}
	}

	/* Ligger sist så att den vinner över 640-px-regeln ovan. */
	@media (max-width: 479px) {
		.site-header-inner {
			gap: 0.3rem;
		}
	}
</style>
