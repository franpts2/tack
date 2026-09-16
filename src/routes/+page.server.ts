import { loadWorkspace } from '$lib/server/workspace';
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, platform, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	let storedWorkspace;
	try {
		storedWorkspace = await loadWorkspace(platform, locals.userId);
	} catch (cause) {
		console.error('Failed to load a workspace', cause);
		error(503, 'Workspace storage is temporarily unavailable');
	}
	return {
		userId: locals.userId,
		username: locals.username,
		workspace: storedWorkspace.workspace,
		workspaceRevision: storedWorkspace.revision
	};
};
