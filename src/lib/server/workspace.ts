import { dev } from '$app/environment';
import {
	createInitialWorkspace,
	ensureProtectedBoard,
	protectedBoardId,
	type WorkspaceState
} from '$lib/board';

interface WorkspaceRow {
	state_json: string;
}

function normalizeWorkspace(workspace: WorkspaceState): WorkspaceState {
	ensureProtectedBoard(workspace.boards);
	if (!workspace.boards.some((board) => board.id === workspace.activeBoardId)) {
		workspace.activeBoardId = protectedBoardId;
	}
	return workspace;
}

function parseWorkspace(value: string): WorkspaceState | undefined {
	try {
		const workspace = JSON.parse(value) as Partial<WorkspaceState>;
		if (
			workspace.version !== 1 ||
			typeof workspace.activeBoardId !== 'string' ||
			!Array.isArray(workspace.boards)
		) {
			return undefined;
		}
		return normalizeWorkspace(workspace as WorkspaceState);
	} catch {
		return undefined;
	}
}

async function loadLegacyWorkspace(
	platform: App.Platform | undefined,
	username: string
): Promise<WorkspaceState | undefined> {
	if (username !== 'janedoe') return undefined;
	const namespace = platform?.env.WORKSPACE;
	if (!namespace) return undefined;
	const stub = namespace.get(namespace.idFromName('primary'));
	const response = await stub.fetch('https://workspace.internal/workspace');
	return response.ok ? response.json<WorkspaceState>() : undefined;
}

export async function loadWorkspace(
	platform: App.Platform | undefined,
	userId: string,
	username: string
): Promise<WorkspaceState> {
	const database = platform?.env.DB;
	if (!database) return createInitialWorkspace();

	try {
		const row = await database
			.prepare('SELECT state_json FROM workspaces WHERE user_id = ?')
			.bind(userId)
			.first<WorkspaceRow>();
		const storedWorkspace = row ? parseWorkspace(row.state_json) : undefined;
		if (storedWorkspace) return storedWorkspace;

		const workspace = normalizeWorkspace(
			(await loadLegacyWorkspace(platform, username)) ?? createInitialWorkspace()
		);
		await database
			.prepare(
				`INSERT INTO workspaces (user_id, state_json, revision, updated_at) VALUES (?, ?, 1, ?)
				 ON CONFLICT(user_id) DO NOTHING`
			)
			.bind(userId, JSON.stringify(workspace), Date.now())
			.run();
		return workspace;
	} catch (error) {
		if (dev) return createInitialWorkspace();
		throw error;
	}
}

export async function saveWorkspace(
	platform: App.Platform | undefined,
	userId: string,
	workspace: WorkspaceState
): Promise<void> {
	const database = platform?.env.DB;
	if (!database) return;
	const normalized = normalizeWorkspace(workspace);

	try {
		await database
			.prepare(
				`INSERT INTO workspaces (user_id, state_json, revision, updated_at) VALUES (?, ?, 1, ?)
				 ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json,
				 revision = workspaces.revision + 1, updated_at = excluded.updated_at`
			)
			.bind(userId, JSON.stringify(normalized), Date.now())
			.run();
	} catch (error) {
		if (!dev) throw error;
	}
}
