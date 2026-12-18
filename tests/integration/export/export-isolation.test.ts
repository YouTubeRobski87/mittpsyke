// Integrationstest för dataexporten mot en isolerad, lokal PostgreSQL.
//
// Testet bygger schemat från repots SQL-filer (samma RLS-policyer som i
// produktion, med de avvikelser som beskrivs i legacy-tables.sql), lägger in
// syntetiska data för två användare och kör exportens frågor som användare A.
//
// Körs bara när EXPORT_IT_DATABASE_URL pekar på en tom databas, till exempel
// via scripts/test-export-isolation.sh. Får aldrig pekas mot produktion.
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));

const DATABASE_URL = process.env.EXPORT_IT_DATABASE_URL ?? '';
const ROOT = process.cwd();
const HERE = join(ROOT, 'tests/integration/export');

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const CHAT_OWNER = '33333333-3333-4333-8333-333333333333';
const EMPTY_GENERATION = '00000000-0000-0000-0000-000000000000';
const SYNTHETIC_HEALTH = `'{"accepted":true,"type":"health_data_processing","timestamp":"2026-12-01T10:00:00Z","policy_version":"2026-04-29"}'::jsonb`;
const SYNTHETIC_MESSAGES = `'[{"role":"user","content":"syntetisk historik"}]'::jsonb`;
const CHAT_RPC = 'public.chat_history_operation';
const rpc = (operation: string, owner = CHAT_OWNER) => `${CHAT_RPC}('${operation}', '${owner}', 'allmant', null)`;
const writeChat = (consentRevision: string, generation = EMPTY_GENERATION, writeRevision = EMPTY_GENERATION) =>
	`${CHAT_RPC}('write', '${CHAT_OWNER}', 'allmant', '${writeRevision}', '${generation}', ${SYNTHETIC_MESSAGES}, ${SYNTHETIC_HEALTH}, '${consentRevision}', 'synthetic-policy')`;

type ExportTable = { key: string; table: string; columns: string; orderBy: string; tiebreak?: string; userColumn?: string };

function psql(sql: string): string {
	return execFileSync('psql', [DATABASE_URL, '-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
		encoding: 'utf8'
	}).trim();
}

function psqlFile(path: string) {
	execFileSync('psql', [DATABASE_URL, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-f', path], { stdio: 'pipe' });
}

/** Kör en fråga som en inloggad användare, så att RLS gäller. */
function asUser(userId: string, sql: string): string {
	return psql(
		`begin; set local role authenticated; ` +
			`set local "request.jwt.claim.sub" = '${userId}'; ` +
			`set local "request.jwt.claim.role" = 'authenticated'; ` +
			`${sql}; commit;`
	);
}

function asServiceRole(sql: string): string {
	return psql(`begin; set local role service_role; ${sql}; commit;`);
}

function rowsJson(raw: string): Record<string, unknown>[] {
	return raw ? (JSON.parse(raw) as Record<string, unknown>[] | null) ?? [] : [];
}

// Ordningen spelar roll: tabeller som andra filer refererar till skapas först.
// radar.sql och content_embeddings kräver tillägg (pg_net, vector) som inte
// finns lokalt och rör inte exporten. migrate_journal_entries_to_diary.sql
// är en engångsflytt av data, inte schema, och förutsätter kolumner som den
// hostade journal_entries saknar.
function schemaFiles(): string[] {
	const base = readdirSync(join(ROOT, 'supabase'))
		.filter((name) => name.endsWith('.sql'))
		.filter((name) => !['radar.sql', 'diary.sql', 'admin_system.sql', 'community_posts.sql', 'migrate_journal_entries_to_diary.sql'].includes(name))
		.sort()
		.map((name) => join(ROOT, 'supabase', name));
	const migrations = readdirSync(join(ROOT, 'supabase/migrations'))
		.filter((name) => name.endsWith('.sql') && !name.includes('content_embeddings'))
		.sort()
		.map((name) => join(ROOT, 'supabase/migrations', name));
	return [
		join(ROOT, 'supabase/diary.sql'),
		join(ROOT, 'supabase/admin_system.sql'),
		join(ROOT, 'supabase/community_posts.sql'),
		...base,
		...migrations
	];
}

describe.skipIf(!DATABASE_URL)('dataexport mot isolerad databas', () => {
	let exportTables: readonly ExportTable[] = [];
	let serviceTables: readonly ExportTable[] = [];

	beforeAll(async () => {
		// Skydd: testet vägrar köra mot något som inte är en tom, lokal databas.
		expect(DATABASE_URL).toMatch(/localhost|127\.0\.0\.1|host=\/|@\/|%2F/);
		expect(psql(`select count(*) from information_schema.tables where table_schema = 'public'`)).toBe('0');

		psqlFile(join(HERE, 'bootstrap.sql'));
		psqlFile(join(HERE, 'legacy-tables.sql'));
		for (const file of schemaFiles()) psqlFile(file);
		psqlFile(join(HERE, 'seed.sql'));

		const module = await import('../../../src/routes/api/account/export/+server');
		exportTables = module._EXPORT_TABLES;
		serviceTables = module._SERVICE_SECTIONS.map((section) => ({ ...section, orderBy: 'created_at' }));
	}, 120_000);

	it('varje exporttabell ger användarens egna rader och inga andras', () => {
		for (const spec of exportTables) {
			const userColumn = spec.userColumn ?? 'user_id';
			const raw = asUser(
				USER_A,
				`select json_agg(t) from (select ${spec.columns} from public.${spec.table} ` +
					`where ${userColumn} = '${USER_A}' order by ${spec.orderBy}) t`
			);
			const rows = rowsJson(raw);
			expect(rows.length, `${spec.table}: inga egna rader`).toBeGreaterThan(0);
			expect(JSON.stringify(rows), spec.table).not.toContain('ANVANDARE_B');
			expect(JSON.stringify(rows), spec.table).not.toContain(USER_B);
		}
	});

	it('RLS stoppar andras rader även om exportens filter skulle saknas eller vara fel', () => {
		for (const spec of exportTables) {
			const userColumn = spec.userColumn ?? 'user_id';
			const count = asUser(USER_A, `select count(*) from public.${spec.table} where ${userColumn} = '${USER_B}'`);
			expect(count, `${spec.table} släpper igenom en annan användares rader`).toBe('0');
		}
	});

	it('meddelanden nås bara via egna samtal', () => {
		const own = asUser(
			USER_A,
			`select count(*) from public.messages where conversation_id in (select id from public.conversations where user_id = '${USER_A}')`
		);
		const others = asUser(
			USER_A,
			`select count(*) from public.messages where conversation_id in (select id from public.conversations where user_id = '${USER_B}')`
		);
		expect(own).toBe('1');
		expect(others).toBe('0');
	});

	it('efter återkallelse är normal läsning stängd men exporten hämtar endast ägarens svar', () => {
		const table = 'public.period_summary_reflections';
		psql(`update auth.users set raw_user_meta_data = jsonb_build_object('health_data_processing_consent', ${SYNTHETIC_HEALTH}) where id = '${USER_A}'`);
		try {
			expect(asUser(USER_A, `select content from ${table}`)).toBe('ANVANDARE_A');
		} finally {
			psql(`update auth.users set raw_user_meta_data = raw_user_meta_data - 'health_data_processing_consent' where id = '${USER_A}'`);
		}
		expect(asUser(USER_A, `select count(*) from ${table}`)).toBe('0');
		expect(asUser(USER_A, `update ${table} set content = 'ändrat' returning content`)).toBe('');
		expect(asUser(USER_A, `delete from ${table} returning content`)).toBe('');
		expect(asServiceRole(`select content from ${table} where user_id = '${USER_A}'`)).toBe('ANVANDARE_A');
		expect(asServiceRole(`select content from ${table} where user_id = '${USER_B}'`)).toBe('ANVANDARE_B');
		expect(psql(`select has_table_privilege('service_role', '${table}', 'INSERT, UPDATE, DELETE, TRUNCATE')`)).toBe('f');
	});

	it('serverlästa delar är inte tillgängliga med användarens token utan samtycke', () => {
		for (const spec of serviceTables) {
			const userColumn = spec.userColumn ?? 'user_id';
			// Som användaren blir det antingen noll rader utan fel (forum_reports:
			// rättighet finns men ingen policy) eller ett behörighetsfel
			// (user_ai_consents: ingen rättighet alls). I det första fallet skulle
			// exporten se fullständig ut fast data saknas.
			let asOwner: string;
			try {
				asOwner = asUser(USER_A, `select count(*) from public.${spec.table} where ${userColumn} = '${USER_A}'`);
			} catch (error) {
				asOwner = String((error as { stderr?: Buffer }).stderr ?? error).includes('permission denied') ? 'nekad' : 'fel';
			}
			expect(['0', 'nekad'], `${spec.table} går att läsa som användare, flytta den till _EXPORT_TABLES`).toContain(asOwner);

			const raw = asServiceRole(
				`select json_agg(t) from (select ${spec.columns} from public.${spec.table} where ${userColumn} = '${USER_A}') t`
			);
			const rows = rowsJson(raw);
			expect(rows.length, spec.table).toBe(1);
			expect(JSON.stringify(rows)).not.toContain('ANVANDARE_B');
		}
	});

	it('exportens kolumnlistor finns i schemat', () => {
		for (const spec of [...exportTables, ...serviceTables]) {
			const columns = spec.columns.split(',').map((column) => column.trim());
			const existing = psql(
				`select string_agg(column_name, ',') from information_schema.columns where table_schema = 'public' and table_name = '${spec.table}'`
			).split(',');
			for (const column of columns) expect(existing, `${spec.table}.${column}`).toContain(column);
		}
	});

	it('exporten utelämnar en annan användares id i notiser', () => {
		const spec = exportTables.find((table) => table.table === 'notifications');
		expect(spec?.columns).not.toContain('actor_user_id');
	});
	// P3B-02: exporten läses sida för sida. Sorteringen måste då vara entydig,
	// annars kan en rad hamna på två sidor eller ingen. Den sista
	// sorteringskolumnen ska därför vara unik per användare enligt schemat.
	it('sidläsningens sorteringsnyckel är unik per användare i schemat', () => {
		for (const spec of exportTables) {
			const userColumn = spec.userColumn ?? 'user_id';
			const key = spec.tiebreak ?? spec.orderBy;
			// Unika index (inklusive primärnycklar) vars kolumner ryms i {ägarkolumn, nyckel}
			const unique = psql(
				`select count(*) from pg_index i join pg_class c on c.oid = i.indrelid ` +
					`join pg_namespace n on n.oid = c.relnamespace ` +
					`where n.nspname = 'public' and c.relname = '${spec.table}' and i.indisunique and i.indpred is null ` +
					`and not exists (select 1 from unnest(i.indkey) k join pg_attribute a on a.attrelid = c.oid and a.attnum = k ` +
					`where a.attname not in ('${userColumn}', '${key}'))`
			);
			expect(Number(unique), `${spec.table}: ${key} är inte unik per ${userColumn}`).toBeGreaterThan(0);
		}
	});

	it('chat history keeps RLS and limits writes to the restricted service RPC', () => {
		const direct = ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER'];
		for (const role of ['anon', 'authenticated', 'service_role']) {
			for (const privilege of direct) {
				const check = ['INSERT', 'UPDATE'].includes(privilege) ? 'has_any_column_privilege' : 'has_table_privilege';
				expect(psql(`select ${check}('${role}', 'public.chat_history', '${privilege}')`)).toBe('f');
			}
			const signature = `${CHAT_RPC}(text,uuid,text,uuid,uuid,jsonb,jsonb,text,text)`;
			expect(psql(`select has_function_privilege('${role}', '${signature}', 'execute')`))
				.toBe(role === 'service_role' ? 't' : 'f');
		}
		expect(psql("select has_any_column_privilege('service_role', 'public.chat_history', 'SELECT')")).toBe('f');
		expect(() => asUser(USER_A, `select ${rpc('clear', USER_B)}`)).toThrow(/permission denied/);
		expect(() => asUser(USER_A, `update public.chat_history set messages = '[]' where user_id = '${USER_A}'`))
			.toThrow(/permission denied/);
		expect(asUser(USER_A, 'select count(*) from public.chat_history')).toBe('1');
		expect(asUser(USER_A, `select count(*) from public.chat_history where user_id = '${USER_B}'`)).toBe('0');
	});

	it('chat history rejects consent changes, fences concurrent writes, and cascades on account deletion', async () => {
		psql(`insert into auth.users (id, raw_user_meta_data)
			values ('${CHAT_OWNER}', jsonb_build_object('health_data_processing_consent', ${SYNTHETIC_HEALTH}));
			insert into public.user_ai_consents (user_id, scope, status, policy_version)
			values ('${CHAT_OWNER}', 'chat_ai_support', 'granted', 'synthetic-policy')`);
		const status = (expression: string) => asServiceRole(`select ${expression}->>'status'`);
		const revision = () => asServiceRole(`select ${CHAT_RPC}('consent', '${CHAT_OWNER}', 'allmant', null,
			p_health => ${SYNTHETIC_HEALTH}, p_policy => 'synthetic-policy')->>'revision'`);
		const writeRevision = () => asServiceRole(`select ${rpc('read')}->>'writeRevision'`);
		const originalRevision = revision();
		expect(originalRevision).toMatch(/^\d+:\d+$/);
		expect(status(writeChat(originalRevision))).toBe('ok');
		const written = writeRevision();
		expect(written).not.toBe(EMPTY_GENERATION);
		expect(status(writeChat(originalRevision))).toBe('conflict');
		expect(writeRevision()).toBe(written);
		expect(asUser(CHAT_OWNER, 'select messages from public.chat_history')).toContain('syntetisk historik');

		psql(`update public.user_ai_consents set status='revoked', revoked_at=now() where user_id='${CHAT_OWNER}'`);
		expect(status(writeChat(originalRevision))).toBe('consent');
		psql(`update public.user_ai_consents set status='granted', revoked_at=null where user_id='${CHAT_OWNER}'`);
		const renewed = revision();
		expect(renewed).not.toBe(originalRevision);
		expect(status(writeChat(originalRevision))).toBe('consent');
		expect(status(writeChat(renewed, EMPTY_GENERATION, written))).toBe('ok');
		psql(`update auth.users set raw_user_meta_data = '{}' where id='${CHAT_OWNER}'`);
		expect(status(writeChat(renewed))).toBe('consent');
		psql(`update auth.users set raw_user_meta_data = jsonb_build_object('health_data_processing_consent', ${SYNTHETIC_HEALTH}) where id='${CHAT_OWNER}'`);
		expect(status(writeChat(renewed))).toBe('consent');
		const latest = revision();
		const lastWrite = writeRevision();

		const run = promisify(execFile);
		const session = (name: string, ...commands: string[]) => run('psql', [
			DATABASE_URL, '-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', ...commands.flatMap((sql) => ['-c', sql])
		], { env: { ...process.env, PGAPPNAME: name } });
		const clearing = session('chat-clear-test', 'begin', 'set local role service_role',
			`select ${rpc('clear')}`, 'select pg_sleep(3)', 'commit');
		await expect.poll(() => psql(`select count(*) from pg_stat_activity where application_name='chat-clear-test' and wait_event='PgSleep'`))
			.toBe('1');
		const writing = session('chat-write-test', 'set role service_role',
			`select ${writeChat(latest, EMPTY_GENERATION, lastWrite)}->>'status'`);
		await expect.poll(() => psql(`select count(*) from pg_stat_activity where application_name='chat-write-test' and wait_event='advisory'`))
			.toBe('1');
		expect((await writing).stdout.trim()).toBe('stale');
		await clearing;

		const snapshot = JSON.parse(asServiceRole(`select ${rpc('read')}`));
		expect(snapshot.messages).toEqual([]);
		expect(snapshot.writeRevision).toBe(EMPTY_GENERATION);
		expect(asUser(USER_B, 'select count(*) from public.chat_history')).toBe('1');
		expect(status(writeChat(latest, snapshot.generation))).toBe('ok');
		psql(`delete from auth.users where id='${CHAT_OWNER}'`);
		for (const table of ['chat_history', 'chat_history_generations']) {
			expect(psql(`select count(*) from public.${table} where user_id='${CHAT_OWNER}'`)).toBe('0');
		}
	}, 15_000);

	it('stora datamängder: sidvis läsning som användare ger alla egna rader och inga andras', () => {
		psql(
			`insert into public.diary (id, user_id, text, created_at) ` +
				`select gen_random_uuid(), '${USER_A}', 'egen ' || g, '2026-06-01T10:00:00Z' from generate_series(1, 1500) g; ` +
				`insert into public.diary (id, user_id, text, created_at) ` +
				`select gen_random_uuid(), '${USER_B}', 'ANVANDARE_B ' || g, '2026-06-01T10:00:00Z' from generate_series(1, 1500) g`
		);
		const spec = exportTables.find((table) => table.table === 'diary')!;
		const total = Number(asUser(USER_A, `select count(*) from public.diary where user_id = '${USER_A}'`));
		expect(total).toBeGreaterThan(1500);

		const ids = new Set<string>();
		for (let offset = 0; offset < total; offset += 500) {
			const raw = asUser(
				USER_A,
				`select json_agg(t) from (select ${spec.columns} from public.diary where user_id = '${USER_A}' ` +
					`order by ${spec.orderBy}, ${spec.tiebreak} limit 500 offset ${offset}) t`
			);
			const rows = rowsJson(raw);
			expect(JSON.stringify(rows)).not.toContain('ANVANDARE_B');
			for (const row of rows) ids.add(String(row.id));
		}
		// Varje rad exakt en gång, trots 1500 rader med samma tidpunkt
		expect(ids.size).toBe(total);
	});
});
