import type { WorkspaceState } from './board';

export const workspaceApi = Object.freeze({
	maxRequestBytes: 1_000_000,
	error: Object.freeze({
		accountChanged: 'account_changed',
		invalidWorkspace: 'invalid_workspace',
		unauthenticated: 'unauthenticated',
		workspaceChanged: 'workspace_changed',
		workspaceTooLarge: 'workspace_too_large',
		storageUnavailable: 'storage_unavailable'
	})
});

export interface SaveWorkspaceRequest {
	workspace: WorkspaceState;
	revision: number;
}

export interface SaveWorkspaceResponse {
	revision: number;
}

export type WorkspaceApiErrorCode = (typeof workspaceApi.error)[keyof typeof workspaceApi.error];

export interface WorkspaceApiError {
	error: WorkspaceApiErrorCode;
}
