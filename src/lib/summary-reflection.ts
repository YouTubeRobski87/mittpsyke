export const REFLECTION_LIMIT = 5000;
export const REFLECTION_PAGE_SIZE = 10;
// Mina reflektioner hämtar hela historiken för den lokala sökningen. Större sidor
// ger färre anrop i följd vid lång historik.
export const REFLECTION_FETCH_LIMIT = 50;

export type SummaryIdentity = {
	summary_id: string;
	generated_at: string;
	first_date: string;
	last_date: string;
};

export type SavedReflection = SummaryIdentity & { content: string };
