import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Sidan var Storifys yta (AI-intervju → AI-skrivet dagboksinlägg) och är
// borttagen. Routen finns kvar enbart som redirect, så att gamla bokmärken
// landar i dagboken i stället för i en 404. Den guidade incheckningen
// (/dagars-avtryck/checkin) är också borttagen (renodling 2027 fas 2) och
// redirectas permanent i hooks.server.ts.
export const load: PageServerLoad = () => {
	redirect(307, '/dagbok/checkin');
};
