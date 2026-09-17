import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { protectedBoardId } from '$lib/initial-workspace';
import { loadWorkspace, saveWorkspace } from '$lib/server/workspace';
import { workspaceApi } from '$lib/workspace-contract';
import { isWorkspaceState } from '$lib/workspace-schema';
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
			headers: { 'content-type': 'application/json', 'x-tack-user': userId, ...headers }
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
		await expect(saveWorkspace(platform, id, loaded.workspace, initial.revision)).resolves.toBe(2);
		const conflicting = structuredClone(loaded.workspace);
		conflicting.boards[0].title = 'Conflicting title';
		await expect(
			saveWorkspace(platform, id, conflicting, initial.revision)
		).resolves.toBeUndefined();
	});

	it('loads and repairs workspace rows accepted by the previous validator', async () => {
		const { id } = await seedUser();
		const initial = await loadWorkspace(platform, id);
		const legacy = structuredClone(initial.workspace);
		legacy.boards[0].notes[0].sectionId = 'missing-section';
		legacy.boards[0].notes[1].id = legacy.boards[0].notes[0].id;
		await env.DB.prepare('UPDATE workspaces SET state_json = ? WHERE user_id = ?')
			.bind(JSON.stringify(legacy), id)
			.run();

		const loaded = await loadWorkspace(platform, id);
		expect(isWorkspaceState(loaded.workspace)).toBe(true);
		expect(loaded.workspace.boards[0].notes[0].sectionId).toBeUndefined();
	});

	it('rejects account changes, invalid payloads, and oversized payloads', async () => {
		const { id } = await seedUser();
		const initial = await loadWorkspace(platform, id);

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

		const invalidMediaType = await putWorkspace(
			id,
			JSON.stringify({ workspace: initial.workspace, revision: initial.revision }),
			{ 'content-type': 'application/json-malformed' }
		);
		expect(invalidMediaType.status).toBe(400);

		const unknownProperty = await putWorkspace(
			id,
			JSON.stringify({ workspace: initial.workspace, revision: initial.revision, extra: true })
		);
		expect(unknownProperty.status).toBe(400);

		const boardsWithoutProtected = Array.from({ length: 100 }, (_, index) => ({
			id: `board-${index}`,
			title: `Board ${index}`,
			accent: 'mint',
			viewport: { x: 0, y: 0, scale: 1 },
			sections: [],
			notes: []
		}));
		const missingProtectedBoard = await putWorkspace(
			id,
			JSON.stringify({
				workspace: {
					version: 1,
					activeBoardId: boardsWithoutProtected.at(-1)?.id,
					boards: boardsWithoutProtected
				},
				revision: initial.revision
			})
		);
		expect(missingProtectedBoard.status).toBe(400);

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

		const duplicate = await putWorkspace(id, body);
		expect(duplicate.status).toBe(200);
		await expect(duplicate.json()).resolves.toEqual({ revision: 2 });

		const conflictingWorkspace = structuredClone(initial.workspace);
		conflictingWorkspace.boards[0].title = 'Conflicting title';
		const stale = await putWorkspace(
			id,
			JSON.stringify({ workspace: conflictingWorkspace, revision: initial.revision })
		);
		expect(stale.status).toBe(409);
		await expect(stale.json()).resolves.toEqual({ error: workspaceApi.error.workspaceChanged });

		const advanced = await putWorkspace(
			id,
			JSON.stringify({ workspace: initial.workspace, revision: 2 })
		);
		await expect(advanced.json()).resolves.toEqual({ revision: 3 });
		const oldReplay = await putWorkspace(id, body);
		expect(oldReplay.status).toBe(409);
	});

	it('round-trips version 1 content near the request-size boundary without truncation', async () => {
		const { id } = await seedUser();
		await loadWorkspace(platform, id);
		const notes = Array.from({ length: 20_001 }, (_, index) => ({
			id: index.toString(36),
			text: '',
			color: 'mint' as const,
			x: 0,
			y: 0
		}));
		const workspace = {
			version: 1 as const,
			activeBoardId: protectedBoardId,
			boards: [
				{
					id: protectedBoardId,
					title: '',
					accent: 'mint' as const,
					protected: true,
					viewport: { x: 0, y: 0, scale: 1 },
					sections: [],
					notes
				}
			]
		};
		const body = JSON.stringify({ workspace, revision: 1 });
		expect(new TextEncoder().encode(body).byteLength).toBeLessThan(workspaceApi.maxRequestBytes);

		const saved = await putWorkspace(id, body);
		expect(saved.status).toBe(200);
		const loaded = await loadWorkspace(platform, id);
		expect(loaded.workspace.boards[0].notes).toHaveLength(notes.length);
	});
});
