// Gemensamt för integrationstesterna mot en isolerad, lokal PostgreSQL.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

// Ordningen spelar roll: tabeller som andra filer refererar till skapas först.
// radar.sql och content_embeddings kräver tillägg (pg_net, vector) som inte
// finns lokalt och rör inte exporten. migrate_journal_entries_to_diary.sql
// är en engångsflytt av data, inte schema, och förutsätter kolumner som den
// hostade journal_entries saknar.
export function schemaFiles(ROOT: string = process.cwd()): string[] {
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

