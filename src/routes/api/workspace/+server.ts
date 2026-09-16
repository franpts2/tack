import { isWorkspaceState } from '$lib/board';
import { readRequestText, RequestBodyTooLargeError } from '$lib/server/request-body';
import { saveWorkspace, WorkspaceTooLargeError } from '$lib/server/workspace';
import {
	workspaceApi,
	type SaveWorkspaceResponse,
	type WorkspaceApiError,
	type WorkspaceApiErrorCode
} from '$lib/workspace-contract';
import type { RequestHandler } from './$types';

function errorResponse(error: WorkspaceApiErrorCode, status: number): Response {
	return Response.json({ error } satisfies WorkspaceApiError, { status });
}

export const PUT: RequestHandler = async ({ locals, request, platform }) => {
	if (request.headers.get('x-tack-user') !== locals.userId) {
		return errorResponse(workspaceApi.error.accountChanged, 409);
	}
	if (!request.headers.get('content-type')?.startsWith('application/json')) {
		return errorResponse(workspaceApi.error.invalidWorkspace, 400);
	}

	let text: string;
	try {
		text = await readRequestText(request, workspaceApi.maxRequestBytes);
	} catch (error) {
		return error instanceof RequestBodyTooLargeError
			? errorResponse(workspaceApi.error.workspaceTooLarge, 413)
			: errorResponse(workspaceApi.error.invalidWorkspace, 400);
	}

	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return errorResponse(workspaceApi.error.invalidWorkspace, 400);
	}
	if (!body || typeof body !== 'object') {
		return errorResponse(workspaceApi.error.invalidWorkspace, 400);
	}
	const { workspace, revision } = body as Record<string, unknown>;
	if (
		!isWorkspaceState(workspace) ||
		typeof revision !== 'number' ||
		!Number.isSafeInteger(revision) ||
		revision < 1
	) {
		return errorResponse(workspaceApi.error.invalidWorkspace, 400);
	}

	try {
		const nextRevision = await saveWorkspace(platform, locals.userId, workspace, revision);
		return nextRevision
			? Response.json({ revision: nextRevision } satisfies SaveWorkspaceResponse)
			: errorResponse(workspaceApi.error.workspaceChanged, 409);
	} catch (error) {
		if (error instanceof WorkspaceTooLargeError) {
			return errorResponse(workspaceApi.error.workspaceTooLarge, 413);
		}
		console.error('Failed to save a workspace', error);
		return errorResponse(workspaceApi.error.storageUnavailable, 503);
	}
};
