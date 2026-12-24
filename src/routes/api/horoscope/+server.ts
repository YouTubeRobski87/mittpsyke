import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import OpenAI from 'openai';
import { normalizeOpenAIError } from '$lib/server/ai/providers/openai-text-provider';
import { classifyAIFailure } from '$lib/server/ai/text-generation-contract';
import { RateLimiter } from '$lib/server/rate-limit';
import { resolveClientAddress } from '$lib/server/client-address';
import { meteredFetch } from '$lib/server/ai/spend';
import type { RequestHandler } from './$types';

// Simple in-memory cache per sign+date — max 12 signs × 1 date = 12 entries/day
const cache = new Map<string, string>();

// Ingen inloggning krävs. "sign" valideras mot en fast lista så att ett
// godtyckligt värde varken kan kringgå cachen ovan (ett nytt AI-anrop per
// anrop) eller vävas in i prompten som fritext. Gränsen nedan är ett extra skydd.
const ZODIAC_SIGNS = [
	'Väduren',
	'Oxen',
	'Tvillingarna',
	'Kräftan',
	'Lejonet',
	'Jungfrun',
	'Vågen',
	'Skorpionen',
	'Skytten',
	'Stenbocken',
	'Vattumannen',
	'Fiskarna'
] as const;
const ZODIAC_BY_KEY = new Map(ZODIAC_SIGNS.map((name) => [name.toLocaleLowerCase('sv-SE'), name]));

export function _normalizeZodiacSign(value: unknown): (typeof ZODIAC_SIGNS)[number] | null {
	if (typeof value !== 'string') return null;
	return ZODIAC_BY_KEY.get(value.trim().toLocaleLowerCase('sv-SE')) ?? null;
}

const HOROSCOPE_RATE_LIMIT_WINDOW_MS = 60 * 1000;
const HOROSCOPE_RATE_LIMIT_MAX_REQUESTS = 10;
const horoscopeRateLimiter = new RateLimiter(HOROSCOPE_RATE_LIMIT_WINDOW_MS, HOROSCOPE_RATE_LIMIT_MAX_REQUESTS);
const HOROSCOPE_AI_TIMEOUT_MS = 15_000;

export const POST: RequestHandler = async (event) => {
	const { request } = event;
	let sign: string | null;
	try {
		const body = await request.json();
		sign = _normalizeZodiacSign((body as { sign?: unknown } | null)?.sign);
	} catch {
		return json({ error: 'Invalid request' }, { status: 400 });
	}

	if (!sign) {
		return json({ error: 'Invalid sign' }, { status: 400 });
	}

	const today = new Date().toISOString().slice(0, 10);
	const cacheKey = `${sign}:${today}`;

	if (cache.has(cacheKey)) {
		return json({ text: cache.get(cacheKey) });
	}

	if (horoscopeRateLimiter.consume(`ip:${resolveClientAddress(event)}`)) {
		return json(
			{ error: 'För många förfrågningar just nu. Vänta en liten stund och försök igen.' },
			{ status: 429 }
		);
	}

	try {
		const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY, timeout: HOROSCOPE_AI_TIMEOUT_MS, fetch: meteredFetch });

		const response = await openai.chat.completions.create({
			model: 'gpt-4o-mini',
			max_tokens: 130,
			temperature: 0.85,
			messages: [
				{
					role: 'system',
					content: `Du skriver korta dagliga horoskoptexter för MittPsyke – en lugn, trygg svensk plattform för välmående.

Skriv alltid på svenska.
Tonen är mjuk, poetisk och varm – inte klyschig eller dramatisk.
Texten ska vara 2–3 meningar.
Fokusera på inre stämning, närvaro och välmående.
Undvik klichéer som "stjärnorna säger", "universum" eller "planeter i rörelse".
Inga löften om framtida händelser eller konkreta händelser.
Skriv som en vän som känner läsaren väl – enkelt och personligt.
Avsluta gärna med en liten uppmuntrande tanke.`.trim()
				},
				{
					role: 'user',
					content: `Skriv ett kort horoskop för ${sign} för idag.`
				}
			]
		});

		const text = response.choices[0]?.message?.content?.trim() ?? '';
		if (text) {
			cache.set(cacheKey, text);
		}
		return json({ text });
	} catch (err) {
		// Bara felkod och status loggas, aldrig leverantörens fritext.
		const aiError = normalizeOpenAIError(err);
		console.error(classifyAIFailure(aiError) === 'configuration' ? '[ai:config]' : '[ai:error]', {
			label: 'horoscope',
			kind: classifyAIFailure(aiError),
			code: aiError.code,
			providerStatus: aiError.providerStatus,
			providerCode: aiError.providerCode
		});
		return json({ error: 'Could not generate horoscope' }, { status: 500 });
	}
};
