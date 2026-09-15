import { isWorkspaceState } from '$lib/board';
import { saveWorkspace } from '$lib/server/workspace';
import type { RequestHandler } from './$types';

const maxWorkspaceBytes = 1_000_000;

export const PUT: RequestHandler = async ({ locals, request, platform }) => {
	if (request.headers.get('x-tack-user') !== locals.userId) {
		return new Response('Account changed', { status: 409 });
	}
	const contentLength = Number(request.headers.get('content-length'));
	if (Number.isFinite(contentLength) && contentLength > maxWorkspaceBytes) {
		return new Response('Workspace is too large', { status: 413 });
	}

	const text = await request.text();
	if (new TextEncoder().encode(text).byteLength > maxWorkspaceBytes) {
		return new Response('Workspace is too large', { status: 413 });
	}
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return new Response('Invalid workspace', { status: 400 });
	}
	if (!body || typeof body !== 'object') return new Response('Invalid workspace', { status: 400 });
	const { workspace, revision } = body as Record<string, unknown>;
	if (!isWorkspaceState(workspace) || !Number.isInteger(revision) || (revision as number) < 1) {
		return new Response('Invalid workspace', { status: 400 });
	}

	try {
		const nextRevision = await saveWorkspace(
			platform,
			locals.userId,
			workspace,
			revision as number
		);
		return nextRevision
			? Response.json({ revision: nextRevision })
			: new Response('Workspace changed', { status: 409 });
	} catch (error) {
		console.error('Failed to save a workspace', error);
		return new Response('Workspace storage is temporarily unavailable', { status: 503 });
	}
};
