import type { WorkspaceState } from '$lib/board';
import { saveWorkspace } from '$lib/server/workspace';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = async ({ locals, request, platform }) => {
	if (request.headers.get('x-tack-user') !== locals.userId) {
		return new Response('Account changed', { status: 409 });
	}
	const workspace = (await request.json()) as WorkspaceState;
	await saveWorkspace(platform, locals.userId, workspace);
	return new Response(null, { status: 204 });
};
