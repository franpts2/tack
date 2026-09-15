import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const wrangler = process.platform === 'win32' ? 'wrangler.cmd' : 'wrangler';
const typesPath = new URL('../worker-configuration.d.ts', import.meta.url);

execFileSync(wrangler, ['types'], { stdio: 'inherit' });

const generatedTypes = readFileSync(typesPath, 'utf8');

// Work around cloudflare/workers-sdk#14181 until its fix is released.
const stableTypes = generatedTypes
	.replace(/ \(hash: [a-f0-9]+\)/, '')
	.replace(/^[ \t]*mainModule: typeof import\(["'][^"']*\.svelte-kit\/[^"']*["']\);\r?\n/m, '')
	.replace(
		/(declare namespace Cloudflare \{\r?\n)([ \t]*)interface GlobalProps \{\r?\n\2\}\r?\n/,
		'$1'
	);

writeFileSync(typesPath, stableTypes);
