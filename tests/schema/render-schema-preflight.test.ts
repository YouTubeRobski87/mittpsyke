import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

it('allows a compatible schema and stops a deployment with a missing required table', async () => {
	let missingRequired = false;
	let invalidProbe = false;
	const server = createServer((request, response) => {
		const url = new URL(request.url!, 'http://localhost');
		const table = url.pathname.split('/').at(-1);
		const columns = url.searchParams.get('select')?.split(',') ?? [];
		invalidProbe ||= request.method !== 'GET' || url.searchParams.get('limit') !== '0';
		const missingColumn = table === 'journal_entries' && columns.find((c) => ['tags', 'mood'].includes(c));
		response.setHeader('content-type', 'application/json');
		if (table === 'reports' || table === 'creative_moments' || (missingRequired && table === 'conversations')) {
			response.writeHead(404).end(JSON.stringify({ code: 'PGRST205' }));
		} else if (missingColumn) {
			response.writeHead(400).end(JSON.stringify({ code: '42703', message: 'column journal_entries.' + missingColumn + ' does not exist' }));
		} else {
			response.writeHead(200).end('[]');
		}
	});
	try {
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		const address = server.address();
		if (!address || typeof address === 'string') throw Error('Missing fixture address');
		const run = () => promisify(execFile)(process.execPath, ['scripts/render-schema-preflight.mjs'], {
			env: { ...process.env, PUBLIC_SUPABASE_URL: 'http://127.0.0.1:' + address.port, PUBLIC_SUPABASE_ANON_KEY: 'synthetic' }
		});
		await expect(run()).resolves.toMatchObject({ stdout: expect.stringContaining('Schemakontrollen godkänd') });
		missingRequired = true;
		await expect(run()).rejects.toMatchObject({ code: 1, stdout: expect.stringContaining('conversations') });
		expect(invalidProbe).toBe(false);
	} finally {
		await new Promise<void>((resolve) => server.close(() => resolve()));
	}
}, 20_000);
