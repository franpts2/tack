import { loadWorkspace } from '$lib/server/workspace';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ platform, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	return { workspace: await loadWorkspace(platform) };
};
