import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { protectedBoardId } from '$lib/board';
import { loadWorkspace, saveWorkspace } from '$lib/server/workspace';
import { PUT } from '../src/routes/api/workspace/+server';
import { platform, seedUser } from './helpers';

const workspaceUrl = 'https://tack.test/api/workspace';

async function putWorkspace(userId: string, body: string, headers: HeadersInit = {}) {
	return PUT({
		locals: { userId, username: 'test-user' },
		platform,
		request: new Request(workspaceUrl, {
			method: 'PUT',
			body,
			headers: { 'x-tack-user': userId, ...headers }
		})
	} as Parameters<typeof PUT>[0]);
}

describe('D1 workspaces', () => {
	it('creates, persists, normalizes, and revision-checks a workspace', async () => {
		const { id } = await seedUser();
		const initial = await loadWorkspace(platform, id);
		expect(initial.revision).toBe(1);
		await expect(
			env.DB.prepare('SELECT revision FROM workspaces WHERE user_id = ?')
				.bind(id)
				.first<{ revision: number }>()
		).resolves.toEqual({ revision: 1 });

		const changed = structuredClone(initial.workspace);
		changed.activeBoardId = 'missing-board';
		changed.boards = changed.boards.filter((board) => board.id !== protectedBoardId);
		const nextRevision = await saveWorkspace(platform, id, changed, initial.revision);
		expect(nextRevision).toBe(2);

		const loaded = await loadWorkspace(platform, id);
		expect(loaded.revision).toBe(2);
		expect(loaded.workspace.activeBoardId).toBe(protectedBoardId);
		expect(loaded.workspace.boards[0]).toMatchObject({ id: protectedBoardId, protected: true });
		await expect(
			saveWorkspace(platform, id, loaded.workspace, initial.revision)
		).resolves.toBeUndefined();
	});

	it('rejects account changes, invalid payloads, and oversized payloads', async () => {
		const { id } = await seedUser();

		const accountChanged = await PUT({
			locals: { userId: id, username: 'test-user' },
			platform,
			request: new Request(workspaceUrl, {
				method: 'PUT',
				body: '{}',
				headers: { 'x-tack-user': 'another-user' }
			})
		} as Parameters<typeof PUT>[0]);
		expect(accountChanged.status).toBe(409);

		const invalid = await putWorkspace(id, '{');
		expect(invalid.status).toBe(400);

		const oversized = await putWorkspace(id, 'x'.repeat(1_000_001));
		expect(oversized.status).toBe(413);
	});

	it('returns the next revision and rejects a stale write', async () => {
		const { id } = await seedUser();
		const initial = await loadWorkspace(platform, id);
		const body = JSON.stringify({ workspace: initial.workspace, revision: initial.revision });

		const saved = await putWorkspace(id, body);
		expect(saved.status).toBe(200);
		await expect(saved.json()).resolves.toEqual({ revision: 2 });

		const stale = await putWorkspace(id, body);
		expect(stale.status).toBe(409);
		await expect(stale.text()).resolves.toBe('Workspace changed');
	});
});
