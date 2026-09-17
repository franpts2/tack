import { describe, expect, it, vi } from 'vitest';
import { createInitialWorkspace } from '$lib/initial-workspace';
import { saveWorkspaceRequest } from '$lib/client/workspace-api';
import { workspaceApi } from '$lib/workspace-contract';

describe('workspace API client', () => {
	it('sends the shared request shape and decodes a successful response', async () => {
		const workspace = createInitialWorkspace();
		const request = vi.fn(async () => Response.json({ revision: 2 }));

		await expect(
			saveWorkspaceRequest('user-id', workspace, 1, request as unknown as typeof fetch)
		).resolves.toEqual({ ok: true, revision: 2 });
		expect(request).toHaveBeenCalledWith('/api/workspace', {
			method: 'PUT',
			headers: {
				'content-type': 'application/json',
				'x-tack-user': 'user-id'
			},
			body: JSON.stringify({ workspace, revision: 1 })
		});
	});

	it('rejects malformed success and error responses', async () => {
		const workspace = createInitialWorkspace();
		const malformedSuccess = async () => Response.json({ revision: '2' });
		await expect(
			saveWorkspaceRequest('user-id', workspace, 1, malformedSuccess as typeof fetch)
		).resolves.toEqual({ ok: false, error: workspaceApi.error.storageUnavailable });

		const malformedError = async () => Response.json({ error: 'unknown' }, { status: 409 });
		await expect(
			saveWorkspaceRequest('user-id', workspace, 1, malformedError as typeof fetch)
		).resolves.toEqual({ ok: false, error: workspaceApi.error.storageUnavailable });
	});

	it('maps authentication and known API failures', async () => {
		const workspace = createInitialWorkspace();
		const unauthenticated = async () => new Response(null, { status: 401 });
		await expect(
			saveWorkspaceRequest('user-id', workspace, 1, unauthenticated as typeof fetch)
		).resolves.toEqual({ ok: false, error: workspaceApi.error.unauthenticated });

		const conflict = async () =>
			Response.json({ error: workspaceApi.error.workspaceChanged }, { status: 409 });
		await expect(
			saveWorkspaceRequest('user-id', workspace, 1, conflict as typeof fetch)
		).resolves.toEqual({ ok: false, error: workspaceApi.error.workspaceChanged });
	});
});
