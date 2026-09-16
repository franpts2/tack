import type { WorkspaceState } from '$lib/board';
import {
	workspaceApi,
	type SaveWorkspaceRequest,
	type SaveWorkspaceResponse,
	type WorkspaceApiError,
	type WorkspaceApiErrorCode
} from '$lib/workspace-contract';

export type SaveWorkspaceResult =
	{ ok: true; revision: number } | { ok: false; error: WorkspaceApiErrorCode };

const errorCodes = new Set<unknown>(Object.values(workspaceApi.error));

function isWorkspaceApiErrorCode(value: unknown): value is WorkspaceApiErrorCode {
	return errorCodes.has(value);
}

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
		const result: unknown = await response.json();
		if (
			result &&
			typeof result === 'object' &&
			typeof (result as SaveWorkspaceResponse).revision === 'number' &&
			Number.isSafeInteger((result as SaveWorkspaceResponse).revision)
		) {
			return { ok: true, revision: (result as SaveWorkspaceResponse).revision };
		}
		return { ok: false, error: workspaceApi.error.storageUnavailable };
	}

	if (response.status === 401) {
		return { ok: false, error: workspaceApi.error.unauthenticated };
	}
	const result: unknown = await response.json().catch(() => undefined);
	const error =
		result && typeof result === 'object' ? (result as WorkspaceApiError).error : undefined;
	return {
		ok: false,
		error: isWorkspaceApiErrorCode(error) ? error : workspaceApi.error.storageUnavailable
	};
}
