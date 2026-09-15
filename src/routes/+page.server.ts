import { loadWorkspace } from '$lib/server/workspace';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, platform, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const storedWorkspace = await loadWorkspace(platform, locals.userId);
	return {
		userId: locals.userId,
		username: locals.username,
		workspace: storedWorkspace.workspace,
		workspaceRevision: storedWorkspace.revision
	};
};
