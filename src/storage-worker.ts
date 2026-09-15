import {
	createInitialWorkspace,
	ensureProtectedBoard,
	protectedBoardId,
	type WorkspaceState
} from '$lib/board';
import { DurableObject } from 'cloudflare:workers';

const workspaceKey = 'workspace';
const loginAttemptsKey = 'login-attempts';
const loginWindowMs = 10 * 60 * 1000;
const maxLoginAttempts = 10;

interface LoginAttempts {
	count: number;
	resetAt: number;
}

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
		if (url.pathname === '/login-attempt' && request.method === 'DELETE') {
			await Promise.all([
				this.ctx.storage.delete(loginAttemptsKey),
				this.ctx.storage.deleteAlarm()
			]);
			return new Response(null, { status: 204 });
		}
		if (url.pathname === '/login-attempt' && request.method === 'POST') {
			const now = Date.now();
			let retryAfter = loginWindowMs / 1000;
			let resetAt = now + loginWindowMs;
			const allowed = await this.ctx.storage.transaction(async (storage) => {
				let attempts = await storage.get<LoginAttempts>(loginAttemptsKey);
				if (!attempts || attempts.resetAt <= now) {
					attempts = { count: 0, resetAt: now + loginWindowMs };
				}
				resetAt = attempts.resetAt;
				retryAfter = Math.ceil((attempts.resetAt - now) / 1000);
				if (attempts.count >= maxLoginAttempts) return false;
				attempts.count += 1;
				await storage.put(loginAttemptsKey, attempts);
				return true;
			});
			await this.ctx.storage.setAlarm(resetAt);
			if (!allowed) {
				return new Response('Too many attempts', {
					status: 429,
					headers: { 'retry-after': retryAfter.toString() }
				});
			}
			return new Response(null, { status: 204 });
		}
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

	async alarm(): Promise<void> {
		await this.ctx.storage.delete(loginAttemptsKey);
	}
}

export default {
	fetch() {
		return new Response('Not found', { status: 404 });
	}
} satisfies ExportedHandler;
