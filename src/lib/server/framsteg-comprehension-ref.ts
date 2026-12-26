import { createHmac } from 'node:crypto';
import { env } from '$env/dynamic/private';

// Frågekortet i Återblick är borttaget och sparar inga nya svar. De gamla
// svaren ligger kvar under en pseudonym i stället för användar-id. Härledningen
// behövs för att exporten och kontoraderingen ska hitta användarens egna svar,
// och måste därför vara exakt densamma som när svaren sparades.
const USER_REF_DOMAIN = 'framsteg_comprehension:v1';

/** Pseudonymen som svaren sparades under, eller null om hemligheten saknas. */
export function createComprehensionUserRef(userId: string): string | null {
	const salt = env.FUNNEL_USER_REF_SALT;
	const trimmed = userId.trim();
	if (!salt || !trimmed) return null;
	return createHmac('sha256', salt).update(`${USER_REF_DOMAIN}:${trimmed}`).digest('hex');
}
