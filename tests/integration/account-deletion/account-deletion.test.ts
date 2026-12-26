// Integrationstest för fullständig kontoradering mot en isolerad, lokal
// PostgreSQL. Schemat byggs från repots SQL-filer (samma som dataexportens
// test). Appens riktiga raderingskod (deleteAccountContent) körs mot databasen
// via en liten SQL-klient, och sedan raderas auth-användaren.
//
// Körs bara när ACCOUNT_DELETION_IT_DATABASE_URL pekar på en tom databas, till
// exempel via scripts/test-export-isolation.sh. Får aldrig pekas mot produktion.
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { schemaFiles } from '../support/schema';

vi.mock('$env/dynamic/private', () => ({ env: { FUNNEL_USER_REF_SALT: 'test-salt' } }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));

const DATABASE_URL = process.env.ACCOUNT_DELETION_IT_DATABASE_URL ?? '';
const ROOT = process.cwd();
const EXPORT_FIXTURES = join(ROOT, 'tests/integration/export');
const MIGRATION = join(ROOT, 'supabase/migrations/20261220100000_conversations_user_cascade.sql');
const CLEANUP = join(ROOT, 'scripts/sql/delete-orphan-conversation.sql');

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '44444444-4444-4444-8444-444444444444';
const USER_D = '55555555-5555-4555-8555-555555555555';
const GONE = '66666666-6666-4666-8666-666666666666';

function psql(sql: string): string {
	return execFileSync('psql', [DATABASE_URL, '-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
		encoding: 'utf8'
	}).trim();
}

function psqlFile(path: string, variables: Record<string, string> = {}) {
	const args = [DATABASE_URL, '-X', '-q', '-v', 'ON_ERROR_STOP=1'];
	for (const [key, value] of Object.entries(variables)) args.push('-v', `${key}=${value}`);
	return execFileSync('psql', [...args, '-f', path], { encoding: 'utf8', stdio: 'pipe' });
}

const quote = (value: string) => `'${value.replace(/'/g, "''")}'`;

/** Minimal klient som översätter raderingskodens anrop till SQL. */
function sqlClient(): SupabaseClient {
	return {
		storage: {
			from: () => ({
				list: async () => ({ data: [], error: null }),
				remove: async () => ({ data: [], error: null })
			})
		},
		from: (table: string) => ({
			delete: () => ({
				eq: async (column: string, value: string) => {
					try {
						psql(`delete from public.${table} where ${column} = ${quote(value)}`);
						return { error: null };
					} catch (error) {
						const stderr = String((error as { stderr?: string }).stderr ?? error);
						return { error: { code: stderr.includes('does not exist') ? '42P01' : 'XX000', message: stderr } };
					}
				}
			})
		})
	} as unknown as SupabaseClient;
}

/** Alla kolumner i public som pekar på auth.users, med deras ON DELETE-regel. */
function userReferences(): { table: string; column: string; action: string }[] {
	const raw = psql(`
		select coalesce(json_agg(json_build_object('table', c.conrelid::regclass::text, 'column', a.attname, 'action', c.confdeltype)), '[]')
		from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
		where c.contype = 'f' and c.confrelid = 'auth.users'::regclass`);
	return JSON.parse(raw) as { table: string; column: string; action: string }[];
}

function rowsFor(userId: string) {
	const queries = userReferences().map(({ table, column }) => {
		const identifier = '"' + column.replaceAll('"', '""') + '"';
		return `select ${quote(table + '.' + column)} as key, count(*) as value from ${table} where ${identifier} = ${quote(userId)}`;
	});
	return JSON.parse(psql(`select json_object_agg(key, value) from (${queries.join(' union all ')}) refs`)) as Record<string, number>;
}

const fkState = () =>
	psql(`select confdeltype::text || ':' || convalidated::text from pg_constraint where conname = 'conversations_user_id_fkey'`);

describe.skipIf(!DATABASE_URL)('kontoradering mot isolerad databas', () => {
	beforeAll(() => {
		expect(DATABASE_URL).toMatch(/localhost|127\.0\.0\.1|host=\/|@\/|%2F/);
		expect(psql(`select count(*) from information_schema.tables where table_schema = 'public'`)).toBe('0');

		psqlFile(join(EXPORT_FIXTURES, 'bootstrap.sql'));
		psqlFile(join(EXPORT_FIXTURES, 'legacy-tables.sql'));
		for (const file of schemaFiles()) psqlFile(file);
		psqlFile(join(EXPORT_FIXTURES, 'seed.sql'));
	}, 120_000);

	it('migrationen återställer kaskaden när den hostade tabellen saknar nyckeln', () => {
		// Som i produktionen: tabellen skapades utan främmande nyckel.
		psql(`alter table public.conversations drop constraint conversations_user_id_fkey`);
		psqlFile(MIGRATION);
		expect(fkState()).toBe('c:true');
		// Migrationen går att köra igen utan ändring.
		psqlFile(MIGRATION);
		expect(fkState()).toBe('c:true');
	});

	it('appens kontoradering lämnar inga rader kvar som pekar på kontot', async () => {
		psql(`select public._it_seed_user('${USER_C}', 'ANVANDARE_C')`);
		const before = rowsFor(USER_C);
		expect(before['conversations.user_id']).toBe(1);

		const { deleteAccountContent } = await import('../../../src/lib/server/account-deletion');
		await deleteAccountContent(sqlClient(), USER_C);
		psql(`delete from auth.users where id = '${USER_C}'`);

		const after = rowsFor(USER_C);
		for (const [column, count] of Object.entries(after)) expect(count, column).toBe(0);
		expect(psql(`select count(*) from public.messages where content = 'ANVANDARE_C'`)).toBe('0');
		expect(psql(`select count(*) from public.conversations c where not exists (select 1 from auth.users u where u.id = c.user_id)`)).toBe('0');
		// Andra användare påverkas inte.
		expect(psql(`select count(*) from public.conversations where user_id in ('${USER_A}', '${USER_B}')`)).toBe('2');
		expect(psql(`select count(*) from public.messages where content in ('ANVANDARE_A', 'ANVANDARE_B')`)).toBe('2');
	});

	it('appens kontoradering tar bort egna frågekortssvar men inte andras', async () => {
		// Svaren saknar nyckel till kontot och ligger under samma pseudonym som i appen.
		const ref = (userId: string) =>
			createHmac('sha256', 'test-salt').update(`framsteg_comprehension:v1:${userId}`).digest('hex');
		const count = (userId: string) =>
			psql(`select count(*) from public.framsteg_comprehension_responses where user_ref = '${ref(userId)}'`);
		for (const userId of [USER_A, USER_D]) {
			psql(`insert into public.framsteg_comprehension_responses (user_ref, clarity_answer, world_change_answer)
				values ('${ref(userId)}', 'yes', 'no')`);
		}

		const { deleteAccountContent } = await import('../../../src/lib/server/account-deletion');
		await deleteAccountContent(sqlClient(), USER_D);

		expect(count(USER_D)).toBe('0');
		expect(count(USER_A)).toBe('1');
		// Raderingen görs med service_role, som behöver rätten i databasen.
		expect(psql(`select has_table_privilege('service_role', 'public.framsteg_comprehension_responses', 'delete')`)).toBe('t');
	});

	it('appens kontoradering tar bort egna användningshändelser men inte andras', async () => {
		// Händelserna saknar nyckel till kontot och ligger under funnel-pseudonymen.
		const ref = (userId: string) =>
			createHmac('sha256', 'test-salt').update(`product_funnel_events:v1:${userId}`).digest('hex');
		const count = (userId: string) =>
			psql(`select count(*) from public.product_funnel_events where user_ref = '${ref(userId)}'`);
		for (const userId of [USER_A, USER_D]) {
			psql(`insert into public.product_funnel_events (event_name, user_ref) values ('first_entry_saved', '${ref(userId)}')`);
		}

		const { deleteAccountContent } = await import('../../../src/lib/server/account-deletion');
		await deleteAccountContent(sqlClient(), USER_D);

		expect(count(USER_D)).toBe('0');
		expect(count(USER_A)).toBe('1');
		// Migrationen 20261226100000 ger bara DELETE; redigering är fortsatt stängd.
		expect(psql(`select has_table_privilege('service_role', 'public.product_funnel_events', 'delete')`)).toBe('t');
		expect(psql(`select has_table_privilege('service_role', 'public.product_funnel_events', 'update')`)).toBe('f');
		expect(psql(`select has_table_privilege('authenticated', 'public.product_funnel_events', 'delete')`)).toBe('f');
	});

	it('även en radering direkt i auth.users tar med chattarna', () => {
		psql(`insert into auth.users (id, email) values ('${USER_D}', 'd@example.test')`);
		psql(`with c as (insert into public.conversations (user_id, title) values ('${USER_D}', 'D') returning id)
			insert into public.messages (conversation_id, role, content) select id, 'user', 'ANVANDARE_D' from c`);
		psql(`delete from auth.users where id = '${USER_D}'`);
		expect(psql(`select count(*) from public.conversations where user_id = '${USER_D}'`)).toBe('0');
		expect(psql(`select count(*) from public.messages where content = 'ANVANDARE_D'`)).toBe('0');
	});

	it('varje kolumn som pekar på kontot raderas med det eller nollställs avsiktligt', () => {
		const allowedSetNull = new Set([
			'feedback_submissions.user_id',
			'forum_replies.user_id',
			'forum_threads.user_id',
			'forum_reports.reporter_id',
			'notifications.actor_user_id'
		]);
		for (const ref of userReferences()) {
			const key = `${ref.table}.${ref.column}`;
			if (ref.action === 'c') continue;
			if (key === 'journal_entries.user_id') continue; // raderas av appen före kontot
			expect(allowedSetNull, `${key} har ON DELETE ${ref.action}`).toContain(key);
		}
		// Kolumner som heter user_id men saknar nyckel: bara analytics_events (text, används inte).
		const unlinked = psql(`
			select coalesce(string_agg(c.table_name, ',' order by c.table_name), '') from information_schema.columns c
			join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
			where c.table_schema = 'public' and c.column_name = 'user_id'
				and not exists (
					select 1 from pg_constraint con join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
					where con.contype = 'f' and con.conrelid = (quote_ident(c.table_schema) || '.' || quote_ident(c.table_name))::regclass
						and a.attname = 'user_id')`);
		expect(unlinked.split(',').filter(Boolean).every((table) => table === 'analytics_events')).toBe(true);
	});

	it('kvarlämnade chattar: nyckeln läggs till som NOT VALID och valideras efter den avgränsade raderingen', () => {
		psql(`alter table public.conversations drop constraint conversations_user_id_fkey`);
		const conversation = psql(`insert into public.conversations (user_id, title) values ('${GONE}', 'kvar') returning id`);
		psql(`insert into public.messages (conversation_id, role, content)
			select '${conversation}', 'user', 'SYNTETISK' from generate_series(1, 3)`);

		psqlFile(MIGRATION);
		expect(fkState()).toBe('c:false');

		// Fel förväntat antal: ingenting ändras.
		expect(() => psqlFile(CLEANUP, { conversation_id: conversation, expected_messages: '4' })).toThrow();
		expect(psql(`select count(*) from public.messages where conversation_id = '${conversation}'`)).toBe('3');

		// Ett samtal med giltig ägare får aldrig raderas av skriptet.
		const owned = psql(`select id from public.conversations where user_id = '${USER_A}'`);
		expect(() => psqlFile(CLEANUP, { conversation_id: owned, expected_messages: '1' })).toThrow();
		expect(psql(`select count(*) from public.conversations where id = '${owned}'`)).toBe('1');

		psqlFile(CLEANUP, { conversation_id: conversation, expected_messages: '3' });
		expect(psql(`select count(*) from public.conversations where id = '${conversation}'`)).toBe('0');
		expect(psql(`select count(*) from public.messages where conversation_id = '${conversation}'`)).toBe('0');
		expect(fkState()).toBe('c:true');
	});
});
