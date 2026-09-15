import { loadWorkspace } from '$lib/server/workspace';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, platform, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	return {
		userId: locals.userId,
		username: locals.username,
		workspace: await loadWorkspace(platform, locals.userId, locals.username)
	};
};
