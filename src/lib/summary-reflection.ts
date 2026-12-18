export const REFLECTION_LIMIT = 5000;
export const REFLECTION_PAGE_SIZE = 10;

export type SummaryIdentity = {
	summary_id: string;
	generated_at: string;
	first_date: string;
	last_date: string;
};

export type SavedReflection = SummaryIdentity & { content: string };
