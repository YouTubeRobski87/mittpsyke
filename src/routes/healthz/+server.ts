import { env } from '$env/dynamic/public';
import type { RequestHandler } from './$types';

// Hälsokontroll för Render. Frågar inte databasen: Render startar om servern
// när kontrollen misslyckas i 60 sekunder, och en omstart lagar inte ett
// avbrott hos Supabase. Den skulle i stället ta ner krisinformation och
// artiklar som fungerar utan databas. Migrationskontrollen i hooks.server.ts
// körs en gång vid start, innan servern tar emot anrop.
//
// Svaret säger aldrig vad som är fel. Det syns i serverloggen.
export const GET: RequestHandler = () => {
	// Utan de här två misslyckas inloggning och alla personliga sidor.
	const ready = Boolean(env.PUBLIC_SUPABASE_URL && env.PUBLIC_SUPABASE_ANON_KEY);

	return new Response(ready ? 'ok' : 'unavailable', {
		status: ready ? 200 : 503,
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'no-store',
			'x-robots-tag': 'noindex'
		}
	});
};
