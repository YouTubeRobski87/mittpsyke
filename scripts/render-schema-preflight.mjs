import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const check = fileURLToPath(new URL('./check-schema.mjs', import.meta.url));
const result = spawnSync(process.execPath, [check, '--live'], {
	stdio: 'inherit',
	timeout: 120_000
});

if (result.status !== 0) {
	console.error('Driftsättningen stoppades. Livekontrollen av databasschemat kunde inte godkännas.');
	process.exitCode = 1;
}
