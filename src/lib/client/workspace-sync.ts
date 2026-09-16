import type { WorkspaceState } from '$lib/board';
import { workspaceApi } from '$lib/workspace-contract';
import type { SaveWorkspaceResult } from './workspace-api';

export type WorkspaceSyncState = 'saved' | 'pending' | 'saving' | 'error' | 'conflict';

export interface WorkspaceSyncStatus {
	state: WorkspaceSyncState;
	message: string;
}

interface WorkspaceSyncOptions {
	initialRevision: number;
	getWorkspace: () => WorkspaceState;
	save: (workspace: WorkspaceState, revision: number) => Promise<SaveWorkspaceResult>;
	onStatusChange: (status: WorkspaceSyncStatus) => void;
	onRevisionChange?: (revision: number) => void;
	debounceMilliseconds?: number;
}

interface WorkspaceSnapshot {
	workspace: WorkspaceState;
	generation: number;
}

const DEFAULT_DEBOUNCE_MILLISECONDS = 450;

export class WorkspaceSync {
	#revision: number;
	#generation = 0;
	#epoch = 0;
	#blocked = false;
	#disposed = false;
	#inFlight = false;
	#saveLatestAfterFlight = false;
	#state: WorkspaceSyncState = 'saved';
	#timer: ReturnType<typeof setTimeout> | undefined;
	#retrySnapshot: WorkspaceSnapshot | undefined;
	readonly #getWorkspace: WorkspaceSyncOptions['getWorkspace'];
	readonly #save: WorkspaceSyncOptions['save'];
	readonly #onStatusChange: WorkspaceSyncOptions['onStatusChange'];
	readonly #onRevisionChange: NonNullable<WorkspaceSyncOptions['onRevisionChange']>;
	readonly #debounceMilliseconds: number;

	constructor(options: WorkspaceSyncOptions) {
		this.#revision = options.initialRevision;
		this.#getWorkspace = options.getWorkspace;
		this.#save = options.save;
		this.#onStatusChange = options.onStatusChange;
		this.#onRevisionChange = options.onRevisionChange ?? (() => undefined);
		this.#debounceMilliseconds = options.debounceMilliseconds ?? DEFAULT_DEBOUNCE_MILLISECONDS;
	}

	markDirty(): void {
		if (this.#disposed) return;
		this.#generation += 1;
		if (this.#blocked) return;
		if (this.#state === 'error') return;
		this.#setStatus('pending');
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.#saveLatest(), this.#debounceMilliseconds);
	}

	retry(): void {
		if (this.#disposed || this.#blocked || this.#state !== 'error') return;
		this.#setStatus('pending');
		clearTimeout(this.#timer);
		if (this.#retrySnapshot) {
			if (this.#retrySnapshot.generation < this.#generation) {
				this.#saveLatestAfterFlight = true;
			}
			this.#startSave(this.#retrySnapshot);
			return;
		}
		this.#saveLatest();
	}

	flush(): void {
		if (this.#disposed || this.#blocked || this.#generation === 0) {
			return;
		}
		if (this.#state === 'error') {
			this.retry();
			return;
		}
		if (this.#state !== 'pending') return;
		clearTimeout(this.#timer);
		this.#saveLatest();
	}

	notifyRemoteRevision(revision: unknown): void {
		if (
			typeof revision === 'number' &&
			Number.isSafeInteger(revision) &&
			revision > this.#revision
		) {
			this.#block('A newer version was saved in another tab.');
		}
	}

	notifyAccountChanged(): void {
		this.#block('Your signed-in account changed in another tab.');
	}

	dispose(): void {
		this.#disposed = true;
		this.#epoch += 1;
		clearTimeout(this.#timer);
	}

	#saveLatest(): void {
		if (this.#disposed || this.#blocked) return;
		clearTimeout(this.#timer);
		this.#timer = undefined;
		if (this.#inFlight) {
			this.#saveLatestAfterFlight = true;
			return;
		}
		this.#startSave({ workspace: this.#getWorkspace(), generation: this.#generation });
	}

	#startSave(snapshot: WorkspaceSnapshot): void {
		if (this.#disposed || this.#blocked || this.#inFlight) return;
		this.#inFlight = true;
		void this.#saveSnapshot(snapshot, this.#epoch);
	}

	async #saveSnapshot(snapshot: WorkspaceSnapshot, epoch: number): Promise<void> {
		const { workspace, generation } = snapshot;
		this.#setStatus('saving');

		try {
			const result = await this.#save(workspace, this.#revision);
			if (this.#disposed || this.#blocked || epoch !== this.#epoch) return;
			this.#inFlight = false;
			if (!result.ok) {
				if (result.error === workspaceApi.error.storageUnavailable) {
					this.#handleAmbiguousFailure(snapshot);
				} else {
					this.#retrySnapshot = undefined;
					this.#saveLatestAfterFlight = false;
					clearTimeout(this.#timer);
					this.#timer = undefined;
					this.#handleFailure(result.error);
				}
				return;
			}

			if (result.revision <= this.#revision) {
				this.#handleAmbiguousFailure(snapshot);
				return;
			}
			if (this.#retrySnapshot?.generation === generation) this.#retrySnapshot = undefined;
			this.#revision = result.revision;
			this.#onRevisionChange(result.revision);
			this.#setStatus(generation === this.#generation ? 'saved' : 'pending');
			if (generation !== this.#generation && this.#saveLatestAfterFlight) {
				this.#saveLatestAfterFlight = false;
				this.#saveLatest();
			}
		} catch (error) {
			if (this.#disposed || this.#blocked || epoch !== this.#epoch) return;
			this.#inFlight = false;
			console.error(error);
			this.#handleAmbiguousFailure(snapshot);
		}
	}

	#handleAmbiguousFailure(snapshot: WorkspaceSnapshot): void {
		this.#retrySnapshot = snapshot;
		this.#saveLatestAfterFlight = false;
		clearTimeout(this.#timer);
		this.#timer = undefined;
		this.#setStatus('error', 'Your changes are still here. Check your connection and try again.');
	}

	#handleFailure(error: Extract<SaveWorkspaceResult, { ok: false }>['error']): void {
		if (error === workspaceApi.error.workspaceChanged) {
			this.#block('A newer version was saved in another tab.');
			return;
		}
		if (
			error === workspaceApi.error.accountChanged ||
			error === workspaceApi.error.unauthenticated
		) {
			this.#block('Your signed-in account changed in another tab.');
			return;
		}
		if (error === workspaceApi.error.workspaceTooLarge) {
			this.#setStatus(
				'error',
				'This workspace is too large to save. Remove some content and retry.'
			);
			return;
		}
		if (error === workspaceApi.error.invalidWorkspace) {
			this.#setStatus('error', 'This workspace contains invalid data and could not be saved.');
			return;
		}
		this.#setStatus('error', 'Workspace storage is temporarily unavailable. Try again shortly.');
	}

	#block(message: string): void {
		if (this.#disposed) return;
		this.#blocked = true;
		this.#inFlight = false;
		this.#saveLatestAfterFlight = false;
		this.#epoch += 1;
		this.#retrySnapshot = undefined;
		clearTimeout(this.#timer);
		this.#setStatus('conflict', message);
	}

	#setStatus(state: WorkspaceSyncState, message = ''): void {
		this.#state = state;
		this.#onStatusChange({ state, message });
	}
}
