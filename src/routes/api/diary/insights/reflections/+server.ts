import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { hasHealthConsentInMetadata, hasSensitiveConsentHeader } from '$lib/consent';
import { createTokenClient } from '$lib/server/supabase-admin';
import { REFLECTION_FETCH_LIMIT, REFLECTION_LIMIT, REFLECTION_PAGE_SIZE } from '$lib/summary-reflection';
import type { RequestHandler } from './$types';

const columns = 'summary_id, generated_at, first_date, last_date, content, ai_summary, ai_question';
const identity = z.object({ summary_id: z.string().uuid() }).strict();
const edit = identity.extend({ content: z.string().max(REFLECTION_LIMIT).trim().min(1) });
const removeContext = identity.extend({ remove_context: z.literal(true) });
const create = edit.extend({
	generated_at: z.string().datetime(),
	first_date: z.string().date(),
	last_date: z.string().date(),
	context: z.object({
		save: z.literal(true),
		ai_summary: z.string().trim().min(1).max(3200),
		ai_question: z.string().trim().min(1).max(240).nullable()
	}).strict().optional()
}).refine((value) => value.first_date <= value.last_date);

function respond(status: number, body: object = {}) {
	return json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

const handle: RequestHandler = async ({ request, url }) => {
	try {
		const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
		if (!token) return respond(401);
		if (!hasSensitiveConsentHeader(request)) return respond(403);
		const db = createTokenClient(token);
		if (!db) return respond(503);
		const { data: { user }, error } = await db.auth.getUser();
		if (error || !user || user.is_anonymous) return respond(401);
		if (!hasHealthConsentInMetadata(user.user_metadata)) return respond(403);

		const table = db.from('period_summary_reflections');
		if (request.method === 'GET') {
			const offset = Number(url.searchParams.get('offset') ?? 0);
			const limit = Number(url.searchParams.get('limit') ?? REFLECTION_PAGE_SIZE);
			if (!Number.isSafeInteger(offset) || offset < 0 || offset > 2147483600) return respond(400);
			if (!Number.isSafeInteger(limit) || limit < 1 || limit > REFLECTION_FETCH_LIMIT) return respond(400);
			// En extra rad avgör om det finns fler sidor.
			const result = await table.select(columns).eq('user_id', user.id)
				.order('generated_at', { ascending: false }).order('summary_id', { ascending: false })
				.range(offset, offset + limit);
			if (result.error || !result.data) return respond(503);
			return respond(200, {
				items: result.data.slice(0, limit),
				more: result.data.length > limit
			});
		}

		const body = await request.json().catch(() => null);
		if (request.method === 'POST') {
			const input = create.safeParse(body);
			if (!input.success) return respond(400);
			const { context, ...answer } = input.data;
			const row = context
				? { ...answer, ai_summary: context.ai_summary, ai_question: context.ai_question }
				: answer;
			const result = await table.insert({ ...row, user_id: user.id }).select(columns).single();
			if (result.error?.code === '23505') return respond(409);
			return result.error || !result.data ? respond(503) : respond(201, result.data);
		}

		const id = identity.shape.summary_id.safeParse(body?.summary_id);
		if (!id.success) return respond(400);
		const remove = request.method === 'DELETE';
		const forget = !remove && removeContext.safeParse(body).success;
		if (remove ? !identity.safeParse(body).success : !forget && !edit.safeParse(body).success) return respond(400);
		const mutation = remove ? table.delete() : table.update(
			forget ? { ai_summary: null, ai_question: null } : { content: body.content.trim() }
		);
		const result = await mutation.eq('user_id', user.id).eq('summary_id', id.data)
			.select(remove ? 'summary_id' : columns).maybeSingle();
		if (result.error) return respond(503);
		return result.data ? respond(200, result.data) : respond(404);
	} catch {
		return respond(503);
	}
};

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const DELETE = handle;
