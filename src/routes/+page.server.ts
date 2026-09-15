import { loadWorkspace } from '$lib/server/workspace';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, platform, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	return {
		userId: locals.userId,
		workspace: await loadWorkspace(platform, locals.userId)
	};
};
