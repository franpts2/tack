import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceState } from '$lib/board';
import { WorkspaceSync, type WorkspaceSyncStatus } from '$lib/client/workspace-sync';
import { workspaceApi } from '$lib/workspace-contract';

const workspace: WorkspaceState = {
	version: 1,
	activeBoardId: 'board',
	boards: [
		{
			id: 'board',
			title: 'Board',
			accent: 'mint',
			viewport: { x: 0, y: 0, scale: 1 },
			sections: [],
			notes: []
		}
	]
};

afterEach(() => vi.useRealTimers());

describe('WorkspaceSync', () => {
	it('captures the workspace only after the debounce period', async () => {
		vi.useFakeTimers();
		const getWorkspace = vi.fn(() => structuredClone(workspace));
		const save = vi.fn(async () => ({ ok: true as const, revision: 2 }));
		const statuses: WorkspaceSyncStatus[] = [];
		const sync = new WorkspaceSync({
			initialRevision: 1,
			getWorkspace,
			save,
			onStatusChange: (status) => statuses.push(status)
		});

		sync.markDirty();
		expect(getWorkspace).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(449);
		expect(getWorkspace).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		await Promise.resolve();

		expect(getWorkspace).toHaveBeenCalledOnce();
		expect(save).toHaveBeenCalledWith(workspace, 1);
		expect(statuses.at(-1)).toEqual({ state: 'saved', message: '' });
	});

	it('keeps a remote conflict terminal when an older save completes', async () => {
		vi.useFakeTimers();
		let completeSave: ((result: { ok: true; revision: number }) => void) | undefined;
		const save = vi.fn(
			() =>
				new Promise<{ ok: true; revision: number }>((resolve) => {
					completeSave = resolve;
				})
		);
		const statuses: WorkspaceSyncStatus[] = [];
		const revisions: number[] = [];
		const sync = new WorkspaceSync({
			initialRevision: 1,
			getWorkspace: () => structuredClone(workspace),
			save,
			onStatusChange: (status) => statuses.push(status),
			onRevisionChange: (revision) => revisions.push(revision)
		});

		sync.markDirty();
		await vi.advanceTimersByTimeAsync(450);
		expect(statuses.at(-1)?.state).toBe('saving');

		sync.notifyRemoteRevision(2);
		expect(statuses.at(-1)?.state).toBe('conflict');
		completeSave?.({ ok: true, revision: 2 });
		await Promise.resolve();
		await Promise.resolve();

		expect(statuses.at(-1)?.state).toBe('conflict');
		expect(revisions).toEqual([]);
		sync.markDirty();
		await vi.advanceTimersByTimeAsync(1_000);
		expect(save).toHaveBeenCalledOnce();
	});

	it('retries the latest workspace after a transient failure', async () => {
		vi.useFakeTimers();
		const save = vi
			.fn()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValueOnce({ ok: true as const, revision: 2 });
		const statuses: WorkspaceSyncStatus[] = [];
		const sync = new WorkspaceSync({
			initialRevision: 1,
			getWorkspace: () => structuredClone(workspace),
			save,
			onStatusChange: (status) => statuses.push(status)
		});

		sync.markDirty();
		await vi.advanceTimersByTimeAsync(450);
		await Promise.resolve();
		expect(statuses.at(-1)?.state).toBe('error');

		sync.retry();
		await Promise.resolve();
		await Promise.resolve();
		expect(save).toHaveBeenCalledTimes(2);
		expect(statuses.at(-1)?.state).toBe('saved');
	});

	it('reconciles an ambiguous save before writing a newer queued edit', async () => {
		vi.useFakeTimers();
		let rejectFirstSave: ((error: Error) => void) | undefined;
		const current = structuredClone(workspace);
		const save = vi.fn((snapshot: WorkspaceState, revision: number) => {
			if (save.mock.calls.length === 1) {
				return new Promise<never>((_, reject) => {
					rejectFirstSave = reject;
				});
			}
			return Promise.resolve({ ok: true as const, revision: revision + 1 });
		});
		const statuses: WorkspaceSyncStatus[] = [];
		const sync = new WorkspaceSync({
			initialRevision: 1,
			getWorkspace: () => structuredClone(current),
			save,
			onStatusChange: (status) => statuses.push(status)
		});
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

		current.boards[0].title = 'First edit';
		sync.markDirty();
		await vi.advanceTimersByTimeAsync(450);
		current.boards[0].title = 'Newer edit';
		sync.markDirty();
		await vi.advanceTimersByTimeAsync(450);
		rejectFirstSave?.(new Error('response lost'));
		await Promise.resolve();
		await Promise.resolve();
		expect(save).toHaveBeenCalledTimes(1);
		expect(statuses.at(-1)?.state).toBe('error');

		sync.retry();
		for (let index = 0; index < 10; index += 1) await Promise.resolve();
		expect(save).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				boards: [expect.objectContaining({ title: 'First edit' })]
			}),
			1
		);
		expect(save).toHaveBeenNthCalledWith(
			3,
			expect.objectContaining({
				boards: [expect.objectContaining({ title: 'Newer edit' })]
			}),
			2
		);
		expect(statuses.at(-1)?.state).toBe('saved');
		consoleError.mockRestore();
	});

	it('keeps recovery available for edits made after a failure and during its retry', async () => {
		vi.useFakeTimers();
		let resolveRetry: ((result: { ok: true; revision: number }) => void) | undefined;
		const current = structuredClone(workspace);
		const save = vi
			.fn()
			.mockRejectedValueOnce(new Error('offline'))
			.mockImplementationOnce(
				() =>
					new Promise<{ ok: true; revision: number }>((resolve) => {
						resolveRetry = resolve;
					})
			)
			.mockResolvedValue({ ok: true as const, revision: 3 });
		const statuses: WorkspaceSyncStatus[] = [];
		const sync = new WorkspaceSync({
			initialRevision: 1,
			getWorkspace: () => structuredClone(current),
			save,
			onStatusChange: (status) => statuses.push(status)
		});
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

		current.boards[0].title = 'Failed edit';
		sync.markDirty();
		await vi.advanceTimersByTimeAsync(450);
		await Promise.resolve();
		current.boards[0].title = 'Edit after failure';
		sync.markDirty();
		await vi.advanceTimersByTimeAsync(1_000);
		expect(statuses.at(-1)?.state).toBe('error');
		expect(save).toHaveBeenCalledOnce();

		sync.retry();
		await Promise.resolve();
		current.boards[0].title = 'Edit during retry';
		sync.markDirty();
		await vi.advanceTimersByTimeAsync(450);
		resolveRetry?.({ ok: true, revision: 2 });
		for (let index = 0; index < 10; index += 1) await Promise.resolve();
		await vi.advanceTimersByTimeAsync(1_000);

		expect(save).toHaveBeenCalledTimes(3);
		expect(save).toHaveBeenNthCalledWith(
			3,
			expect.objectContaining({
				boards: [expect.objectContaining({ title: 'Edit during retry' })]
			}),
			2
		);
		expect(statuses.at(-1)?.state).toBe('saved');
		consoleError.mockRestore();
	});

	it('treats an indeterminate storage response as an ambiguous save', async () => {
		vi.useFakeTimers();
		const save = vi
			.fn()
			.mockResolvedValueOnce({ ok: false as const, error: workspaceApi.error.storageUnavailable })
			.mockResolvedValueOnce({ ok: true as const, revision: 2 });
		const statuses: WorkspaceSyncStatus[] = [];
		const sync = new WorkspaceSync({
			initialRevision: 1,
			getWorkspace: () => structuredClone(workspace),
			save,
			onStatusChange: (status) => statuses.push(status)
		});

		sync.markDirty();
		await vi.advanceTimersByTimeAsync(450);
		await Promise.resolve();
		expect(statuses.at(-1)?.state).toBe('error');
		sync.flush();
		await Promise.resolve();
		await Promise.resolve();

		expect(save).toHaveBeenNthCalledWith(2, workspace, 1);
		expect(statuses.at(-1)?.state).toBe('saved');
	});

	it('flushes pending work and preserves edits made during the save', async () => {
		vi.useFakeTimers();
		let resolveFirst: ((result: { ok: true; revision: number }) => void) | undefined;
		const save = vi
			.fn()
			.mockImplementationOnce(
				() =>
					new Promise<{ ok: true; revision: number }>((resolve) => {
						resolveFirst = resolve;
					})
			)
			.mockResolvedValue({ ok: true as const, revision: 3 });
		const sync = new WorkspaceSync({
			initialRevision: 1,
			getWorkspace: () => structuredClone(workspace),
			save,
			onStatusChange: () => undefined
		});

		sync.markDirty();
		sync.flush();
		await Promise.resolve();
		expect(save).toHaveBeenCalledOnce();
		sync.markDirty();
		sync.flush();
		resolveFirst?.({ ok: true, revision: 2 });
		for (let index = 0; index < 10; index += 1) await Promise.resolve();

		expect(save).toHaveBeenCalledTimes(2);
		expect(save).toHaveBeenNthCalledWith(2, workspace, 2);
	});

	it('ignores a save completion after disposal', async () => {
		vi.useFakeTimers();
		let resolveSave: ((result: { ok: true; revision: number }) => void) | undefined;
		const revisions: number[] = [];
		const save = vi.fn(
			() =>
				new Promise<{ ok: true; revision: number }>((resolve) => {
					resolveSave = resolve;
				})
		);
		const sync = new WorkspaceSync({
			initialRevision: 1,
			getWorkspace: () => structuredClone(workspace),
			save,
			onStatusChange: () => undefined,
			onRevisionChange: (revision) => revisions.push(revision)
		});

		sync.markDirty();
		await vi.advanceTimersByTimeAsync(450);
		sync.dispose();
		resolveSave?.({ ok: true, revision: 2 });
		await Promise.resolve();
		await Promise.resolve();

		expect(revisions).toEqual([]);
		expect(save).toHaveBeenCalledOnce();
	});
});
