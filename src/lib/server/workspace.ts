import { dev } from '$app/environment';
import { createInitialWorkspace, type WorkspaceState } from '$lib/board';

function getWorkspaceStub(platform: App.Platform | undefined): DurableObjectStub | undefined {
	const namespace = platform?.env.WORKSPACE;
	return namespace?.get(namespace.idFromName('primary'));
}

export async function loadWorkspace(platform: App.Platform | undefined): Promise<WorkspaceState> {
	const stub = getWorkspaceStub(platform);
	if (!stub) return createInitialWorkspace();

	const response = await stub.fetch('https://workspace.internal/workspace');
	if (dev && !response.ok) return createInitialWorkspace();
	if (!response.ok) throw new Error(`Workspace load failed with ${response.status}`);
	return response.json<WorkspaceState>();
}

export async function saveWorkspace(
	platform: App.Platform | undefined,
	workspace: WorkspaceState
): Promise<void> {
	const stub = getWorkspaceStub(platform);
	if (!stub) return;

	const response = await stub.fetch('https://workspace.internal/workspace', {
		method: 'PUT',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(workspace)
	});
	if (dev && !response.ok) return;
	if (!response.ok) throw new Error(`Workspace save failed with ${response.status}`);
}
