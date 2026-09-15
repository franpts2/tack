import { dev } from '$app/environment';
import {
	createInitialWorkspace,
	ensureProtectedBoard,
	isWorkspaceState,
	protectedBoardId,
	type WorkspaceState
} from '$lib/board';
import { developmentUserId } from '$lib/server/auth';

interface WorkspaceRow {
	state_json: string;
	revision: number;
}

export interface LoadedWorkspace {
	workspace: WorkspaceState;
	revision: number;
}

let developmentWorkspace = createInitialWorkspace();
let developmentRevision = 1;

function normalizeWorkspace(workspace: WorkspaceState): WorkspaceState {
	ensureProtectedBoard(workspace.boards);
	if (!workspace.boards.some((board) => board.id === workspace.activeBoardId)) {
		workspace.activeBoardId = protectedBoardId;
	}
	return workspace;
}

function parseWorkspace(value: string): WorkspaceState | undefined {
	try {
		const workspace: unknown = JSON.parse(value);
		return isWorkspaceState(workspace) ? normalizeWorkspace(workspace) : undefined;
	} catch {
		return undefined;
	}
}

export async function loadWorkspace(
	platform: App.Platform | undefined,
	userId: string
): Promise<LoadedWorkspace> {
	if (dev && userId === developmentUserId) {
		return { workspace: structuredClone(developmentWorkspace), revision: developmentRevision };
	}
	const database = platform?.env.DB;
	if (!database) return { workspace: createInitialWorkspace(), revision: 1 };

	try {
		const row = await database
			.prepare('SELECT state_json, revision FROM workspaces WHERE user_id = ?')
			.bind(userId)
			.first<WorkspaceRow>();
		if (row) {
			const storedWorkspace = parseWorkspace(row.state_json);
			if (!storedWorkspace) throw new Error('Stored workspace is invalid');
			return { workspace: storedWorkspace, revision: row.revision };
		}

		const workspace = normalizeWorkspace(createInitialWorkspace());
		await database
			.prepare(
				`INSERT INTO workspaces (user_id, state_json, revision, updated_at) VALUES (?, ?, 1, ?)
				 ON CONFLICT(user_id) DO NOTHING`
			)
			.bind(userId, JSON.stringify(workspace), Date.now())
			.run();
		return { workspace, revision: 1 };
	} catch (error) {
		if (dev) return { workspace: createInitialWorkspace(), revision: 1 };
		throw error;
	}
}

export async function saveWorkspace(
	platform: App.Platform | undefined,
	userId: string,
	workspace: WorkspaceState,
	expectedRevision: number
): Promise<number | undefined> {
	const normalized = normalizeWorkspace(workspace);
	if (dev && userId === developmentUserId) {
		if (expectedRevision !== developmentRevision) return undefined;
		developmentWorkspace = structuredClone(normalized);
		developmentRevision += 1;
		return developmentRevision;
	}
	const database = platform?.env.DB;
	if (!database) throw new Error('D1 workspace storage is not configured');

	try {
		const result = await database
			.prepare(
				`UPDATE workspaces SET state_json = ?, revision = revision + 1, updated_at = ?
				 WHERE user_id = ? AND revision = ?`
			)
			.bind(JSON.stringify(normalized), Date.now(), userId, expectedRevision)
			.run();
		return result.meta.changes === 1 ? expectedRevision + 1 : undefined;
	} catch (error) {
		if (dev) return undefined;
		throw error;
	}
}
