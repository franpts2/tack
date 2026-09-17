import type { WorkspaceState } from './board';
import { isWorkspaceState } from './workspace-schema';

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

const workspaceApiErrorCodes = new Set<unknown>(Object.values(workspaceApi.error));

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function isSaveWorkspaceRequest(value: unknown): value is SaveWorkspaceRequest {
	return (
		isRecord(value) &&
		Object.keys(value).every((key) => key === 'workspace' || key === 'revision') &&
		isWorkspaceState(value.workspace) &&
		typeof value.revision === 'number' &&
		Number.isSafeInteger(value.revision) &&
		value.revision >= 1
	);
}

export function isSaveWorkspaceResponse(value: unknown): value is SaveWorkspaceResponse {
	return (
		isRecord(value) &&
		Object.keys(value).length === 1 &&
		typeof value.revision === 'number' &&
		Number.isSafeInteger(value.revision) &&
		value.revision >= 1
	);
}

export function isWorkspaceApiError(value: unknown): value is WorkspaceApiError {
	return (
		isRecord(value) && Object.keys(value).length === 1 && workspaceApiErrorCodes.has(value.error)
	);
}
