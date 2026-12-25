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

export type ReflectionContext = { ai_summary: string; ai_question: string | null };
export type SavedReflection = SummaryIdentity & {
	content: string;
	ai_summary: string | null;
	ai_question: string | null;
};
