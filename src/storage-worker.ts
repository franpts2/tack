import {
	createInitialWorkspace,
	ensureProtectedBoard,
	protectedBoardId,
	type WorkspaceState
} from '$lib/board';
import { DurableObject } from 'cloudflare:workers';

const workspaceKey = 'workspace';

function normalizeWorkspace(workspace: WorkspaceState): WorkspaceState {
	ensureProtectedBoard(workspace.boards);
	if (!workspace.boards.some((board) => board.id === workspace.activeBoardId)) {
		workspace.activeBoardId = protectedBoardId;
	}
	return workspace;
}

function isWorkspaceState(value: unknown): value is WorkspaceState {
	if (!value || typeof value !== 'object') return false;
	const workspace = value as Partial<WorkspaceState>;
	return (
		workspace.version === 1 &&
		typeof workspace.activeBoardId === 'string' &&
		Array.isArray(workspace.boards)
	);
}

export class WorkspaceDurableObject extends DurableObject {
	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname !== '/workspace') return new Response('Not found', { status: 404 });

		if (request.method === 'GET') {
			let workspace = await this.ctx.storage.get<WorkspaceState>(workspaceKey);
			if (!workspace) {
				workspace = createInitialWorkspace();
				await this.ctx.storage.put(workspaceKey, workspace);
			} else if (!workspace.boards.some((board) => board.id === protectedBoardId)) {
				normalizeWorkspace(workspace);
				await this.ctx.storage.put(workspaceKey, workspace);
			}
			return Response.json(workspace);
		}

		if (request.method === 'PUT') {
			const workspace: unknown = await request.json();
			if (!isWorkspaceState(workspace)) {
				return new Response('Invalid workspace', { status: 400 });
			}
			await this.ctx.storage.put(workspaceKey, normalizeWorkspace(workspace));
			return new Response(null, { status: 204 });
		}

		return new Response('Method not allowed', { status: 405 });
	}
}

export default {
	fetch() {
		return new Response('Not found', { status: 404 });
	}
} satisfies ExportedHandler;
