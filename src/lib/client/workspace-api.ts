import type { WorkspaceState } from '$lib/board';
import {
	isSaveWorkspaceResponse,
	isWorkspaceApiError,
	workspaceApi,
	type SaveWorkspaceRequest,
	type WorkspaceApiErrorCode
} from '$lib/workspace-contract';

export type SaveWorkspaceResult =
	{ ok: true; revision: number } | { ok: false; error: WorkspaceApiErrorCode };

export async function saveWorkspaceRequest(
	userId: string,
	workspace: WorkspaceState,
	revision: number,
	request: typeof fetch = fetch
): Promise<SaveWorkspaceResult> {
	const body: SaveWorkspaceRequest = { workspace, revision };
	const response = await request('/api/workspace', {
		method: 'PUT',
		headers: {
			'content-type': 'application/json',
			'x-tack-user': userId
		},
		body: JSON.stringify(body)
	});

	if (response.ok) {
		const result: unknown = await response.json().catch(() => undefined);
		if (isSaveWorkspaceResponse(result)) return { ok: true, revision: result.revision };
		return { ok: false, error: workspaceApi.error.storageUnavailable };
	}

	if (response.status === 401) {
		return { ok: false, error: workspaceApi.error.unauthenticated };
	}
	const result: unknown = await response.json().catch(() => undefined);
	return {
		ok: false,
		error: isWorkspaceApiError(result) ? result.error : workspaceApi.error.storageUnavailable
	};
}
