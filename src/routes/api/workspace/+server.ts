import type { WorkspaceState } from '$lib/board';
import { saveWorkspace } from '$lib/server/workspace';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = async ({ request, platform }) => {
	const workspace = (await request.json()) as WorkspaceState;
	await saveWorkspace(platform, workspace);
	return new Response(null, { status: 204 });
};
