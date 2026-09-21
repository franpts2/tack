import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import path from 'node:path';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig(async () => {
	const migrations = await readD1Migrations(path.join(import.meta.dirname, 'migrations'));

	return {
		resolve: {
			alias: {
				'$app/environment': path.join(import.meta.dirname, 'test/app-environment.ts'),
				$lib: path.join(import.meta.dirname, 'src/lib')
			}
		},
		plugins: [
			cloudflareTest({
				main: './test/worker.ts',
				wrangler: { configPath: './wrangler.jsonc' },
				miniflare: { bindings: { TEST_MIGRATIONS: migrations } }
			})
		],
		test: {
			exclude: [...configDefaults.exclude, 'test/e2e/**'],
			setupFiles: ['./test/apply-migrations.ts']
		}
	};
});
