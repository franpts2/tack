import { dev } from '$app/environment';
import type { WorkspaceState } from '$lib/board';
import { createInitialWorkspace, normalizeWorkspace } from '$lib/initial-workspace';
import { isDevelopmentUserId } from '$lib/server/auth';
import { workspaceApi } from '$lib/workspace-contract';
import { isPersistedWorkspaceState } from '$lib/workspace-schema';

interface WorkspaceRow {
	state_json: string;
	revision: number;
}

export interface LoadedWorkspace {
	workspace: WorkspaceState;
	revision: number;
}

export class WorkspaceTooLargeError extends Error {}

interface DevelopmentWorkspace {
	workspace: WorkspaceState;
	revision: number;
}

const developmentWorkspaces = new Map<string, DevelopmentWorkspace>();

function getDevelopmentWorkspace(userId: string): DevelopmentWorkspace {
	let entry = developmentWorkspaces.get(userId);
	if (!entry) {
		entry = { workspace: createInitialWorkspace(), revision: 1 };
		developmentWorkspaces.set(userId, entry);
	}
	return entry;
}

function parseWorkspace(value: string): WorkspaceState | undefined {
	try {
		const workspace: unknown = JSON.parse(value);
		return isPersistedWorkspaceState(workspace) ? normalizeWorkspace(workspace) : undefined;
	} catch {
		return undefined;
	}
}

function serializeWorkspace(workspace: WorkspaceState): string {
	const serialized = JSON.stringify(workspace);
	if (new TextEncoder().encode(serialized).byteLength > workspaceApi.maxRequestBytes) {
		throw new WorkspaceTooLargeError();
	}
	return serialized;
}

export async function loadWorkspace(
	platform: App.Platform | undefined,
	userId: string
): Promise<LoadedWorkspace> {
	if (dev && isDevelopmentUserId(userId)) {
		const entry = getDevelopmentWorkspace(userId);
		return { workspace: structuredClone(entry.workspace), revision: entry.revision };
	}
	const database = platform?.env.DB;
	if (!database) throw new Error('D1 workspace storage is not configured');

	const selectWorkspace = () =>
		database
			.prepare('SELECT state_json, revision FROM workspaces WHERE user_id = ?')
			.bind(userId)
			.first<WorkspaceRow>();
	const row = await selectWorkspace();
	if (row) {
		const storedWorkspace = parseWorkspace(row.state_json);
		if (!storedWorkspace) throw new Error('Stored workspace is invalid');
		return { workspace: storedWorkspace, revision: row.revision };
	}

	const workspace = createInitialWorkspace();
	const result = await database
		.prepare(
			`INSERT INTO workspaces (user_id, state_json, revision, updated_at) VALUES (?, ?, 1, ?)
			 ON CONFLICT(user_id) DO NOTHING`
		)
		.bind(userId, serializeWorkspace(workspace), Date.now())
		.run();
	if (result.meta.changes === 1) return { workspace, revision: 1 };

	const insertedByAnotherRequest = await selectWorkspace();
	const persistedWorkspace = insertedByAnotherRequest
		? parseWorkspace(insertedByAnotherRequest.state_json)
		: undefined;
	if (!insertedByAnotherRequest || !persistedWorkspace) {
		throw new Error('Could not load the initialized workspace');
	}
	return { workspace: persistedWorkspace, revision: insertedByAnotherRequest.revision };
}

export async function saveWorkspace(
	platform: App.Platform | undefined,
	userId: string,
	workspace: WorkspaceState,
	expectedRevision: number
): Promise<number | undefined> {
	const normalized = normalizeWorkspace(workspace);
	const serialized = serializeWorkspace(normalized);
	if (dev && isDevelopmentUserId(userId)) {
		const entry = getDevelopmentWorkspace(userId);
		if (expectedRevision !== entry.revision) {
			return entry.revision === expectedRevision + 1 &&
				serializeWorkspace(entry.workspace) === serialized
				? entry.revision
				: undefined;
		}
		entry.workspace = structuredClone(normalized);
		entry.revision += 1;
		return entry.revision;
	}
	const database = platform?.env.DB;
	if (!database) throw new Error('D1 workspace storage is not configured');

	const result = await database
		.prepare(
			`UPDATE workspaces SET state_json = ?, revision = revision + 1, updated_at = ?
			 WHERE user_id = ? AND revision = ?`
		)
		.bind(serialized, Date.now(), userId, expectedRevision)
		.run();
	if (result.meta.changes === 1) return expectedRevision + 1;

	const current = await database
		.prepare('SELECT state_json, revision FROM workspaces WHERE user_id = ?')
		.bind(userId)
		.first<WorkspaceRow>();
	return current?.revision === expectedRevision + 1 && current.state_json === serialized
		? current.revision
		: undefined;
}
