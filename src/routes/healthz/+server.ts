import type { RequestHandler } from './$types';

// Hälsokontroll för Render. Ett 200-svar betyder att servern har startat, tar
// emot anrop och att hooks.server.ts fungerar. Saknas Supabase-konfigurationen
// svarar hooks.server.ts med fel 500 innan anropet når hit.
//
// Databasen frågas medvetet inte: Render startar om servern när kontrollen
// misslyckas i 60 sekunder, och en omstart lagar inte ett avbrott hos Supabase.
// Den skulle i stället ta ner krisinformation och artiklar som fungerar utan
// databas. Databasens schema kontrolleras en gång vid start (hooks.server.ts).
export const GET: RequestHandler = () =>
	new Response('ok', {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'no-store',
			'x-robots-tag': 'noindex'
		}
	});
