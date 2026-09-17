<script lang="ts">
	import type { WorkspaceSyncState } from '$lib/client/workspace-sync';
	import Icon from '../Icon.svelte';

	interface Props {
		title: string;
		sidebarCollapsed: boolean;
		syncState: WorkspaceSyncState;
		syncMessage: string;
		titleInput?: HTMLInputElement;
		onOpenSidebar: () => void;
		onTitleInput: (title: string) => void;
		onTitleCommit: () => void;
		onAddNote: () => void | Promise<void>;
		onRetrySave: () => void;
		onReloadWorkspace: () => void;
	}

	let {
		title,
		sidebarCollapsed,
		syncState,
		syncMessage,
		titleInput = $bindable(),
		onOpenSidebar,
		onTitleInput,
		onTitleCommit,
		onAddNote,
		onRetrySave,
		onReloadWorkspace
	}: Props = $props();

	const syncCopy: Record<WorkspaceSyncState, { label: string; title: string }> = {
		saved: { label: 'Saved', title: 'All changes are saved' },
		pending: { label: 'Unsaved', title: 'Changes are waiting to save' },
		saving: { label: 'Saving', title: 'Saving changes' },
		error: { label: 'Save paused', title: 'Changes could not be saved' },
		conflict: { label: 'Reload needed', title: 'This workspace changed elsewhere' }
	};
</script>

<header class="topbar">
	<div class="title-group">
		<button
			class:visible={sidebarCollapsed}
			class="menu-button"
			aria-label="Open boards"
			onclick={onOpenSidebar}
		>
			<Icon name="menu" />
		</button>
		<div>
			<span class="eyebrow">Board</span>
			<h1>
				<input
					bind:this={titleInput}
					value={title}
					aria-label="Board title"
					spellcheck="false"
					oninput={(event) => onTitleInput(event.currentTarget.value)}
					onblur={onTitleCommit}
					onkeydown={(event) => {
						if (event.key === 'Enter') event.currentTarget.blur();
					}}
				/>
				<span class="title-edit-icon"><Icon name="edit" size={12} /></span>
			</h1>
		</div>
	</div>

	<div class="topbar-actions">
		<div class="session-status {syncState}" role="status" title={syncCopy[syncState].title}>
			<span></span>
			{syncCopy[syncState].label}
		</div>
		<button class="add-note-button" aria-label="Add note" onclick={onAddNote}>
			<Icon name="add" size={17} />
			<span>Add note</span>
		</button>
	</div>
</header>

{#if syncState === 'error' || syncState === 'conflict'}
	<div class="sync-alert {syncState}" role="alert">
		<span class="sync-alert-mark"></span>
		<p>
			<strong>{syncState === 'conflict' ? 'Workspace changed' : 'Changes not saved'}</strong>
			<span>{syncMessage}</span>
		</p>
		<button onclick={syncState === 'conflict' ? onReloadWorkspace : onRetrySave}>
			{syncState === 'conflict' ? 'Reload workspace' : 'Try again'}
		</button>
	</div>
{/if}

<style>
	button {
		border: 0;
		background: none;
	}

	.title-group,
	.topbar-actions,
	.session-status,
	.add-note-button {
		display: flex;
		align-items: center;
	}

	.topbar {
		position: relative;
		z-index: 20;
		display: flex;
		height: 66px;
		flex: 0 0 66px;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid var(--line);
		background: rgba(251, 252, 250, 0.92);
		padding: 0 18px 0 24px;
		backdrop-filter: blur(16px);
	}

	.title-group {
		gap: 11px;
	}

	.menu-button {
		display: none;
		width: 30px;
		height: 30px;
		place-items: center;
		border: 1px solid var(--line);
		border-radius: 8px;
		background: white;
		color: #62685f;
		cursor: pointer;
	}

	.menu-button:hover {
		border-color: #d9ddd4;
		background: #f0f2ed;
		color: #252722;
	}

	.eyebrow {
		display: block;
		margin-bottom: 1px;
		color: #686e64;
		font-size: 9px;
		font-weight: 700;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}

	h1 {
		display: flex;
		align-items: center;
		gap: 5px;
		margin: 0;
		font-size: 16px;
		font-weight: 650;
		letter-spacing: -0.025em;
	}

	h1 input {
		width: min(300px, 42vw);
		border: 0;
		border-bottom: 1px solid transparent;
		outline: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		letter-spacing: inherit;
		transition: border-color 120ms ease;
	}

	.title-edit-icon {
		display: flex;
		color: #969b92;
		opacity: 0;
		transition: opacity 120ms ease;
	}

	h1:hover input,
	h1 input:focus {
		border-color: #bfc3ba;
	}

	h1:hover .title-edit-icon,
	h1:focus-within .title-edit-icon {
		opacity: 1;
	}

	.topbar-actions {
		gap: 12px;
	}

	.session-status {
		gap: 7px;
		border: 1px solid #e1e4dd;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.7);
		padding: 5px 8px;
		color: #686e64;
		font-size: 10px;
		font-weight: 620;
	}

	.session-status > span {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: #78a57b;
	}

	.session-status.pending > span {
		background: #d69a45;
	}

	.session-status.saving > span {
		background: #7d92ad;
		animation: sync-pulse 900ms ease-in-out infinite alternate;
	}

	.session-status.error,
	.session-status.conflict {
		border-color: #e1c8a8;
		background: #fff9ee;
		color: #765a34;
	}

	.session-status.error > span,
	.session-status.conflict > span {
		background: #c7803f;
	}

	.sync-alert {
		display: flex;
		min-height: 46px;
		flex: 0 0 auto;
		align-items: center;
		gap: 10px;
		border-bottom: 1px solid #ead6b9;
		background: #fff9ed;
		padding: 8px 18px 8px 24px;
		color: #674f2e;
	}

	.sync-alert.conflict {
		border-color: #d9d1e7;
		background: #faf7ff;
		color: #554b67;
	}

	.sync-alert-mark {
		width: 8px;
		height: 8px;
		flex: 0 0 8px;
		border-radius: 50%;
		background: #c7803f;
		box-shadow: 0 0 0 4px rgba(199, 128, 63, 0.11);
	}

	.sync-alert.conflict .sync-alert-mark {
		background: #817097;
		box-shadow: 0 0 0 4px rgba(129, 112, 151, 0.11);
	}

	.sync-alert p {
		display: flex;
		min-width: 0;
		flex: 1;
		align-items: baseline;
		gap: 8px;
		margin: 0;
		font-size: 11px;
	}

	.sync-alert strong {
		font-weight: 720;
	}

	.sync-alert p span {
		color: #897353;
	}

	.sync-alert.conflict p span {
		color: #7b7188;
	}

	.sync-alert button {
		flex: 0 0 auto;
		border: 1px solid rgba(103, 79, 46, 0.18);
		border-radius: 8px;
		background: rgba(255, 255, 255, 0.72);
		padding: 6px 9px;
		color: inherit;
		font-size: 10px;
		font-weight: 680;
		cursor: pointer;
	}

	.sync-alert button:hover {
		background: white;
	}

	.add-note-button {
		gap: 7px;
		border-radius: 10px;
		background: #282b26;
		padding: 9px 13px;
		color: white;
		font-size: 11px;
		font-weight: 650;
		cursor: pointer;
		box-shadow: 0 3px 8px rgba(35, 38, 32, 0.14);
		transition:
			transform 140ms ease,
			background 140ms ease;
	}

	.add-note-button:hover {
		transform: translateY(-1px);
		background: #151713;
	}

	@keyframes sync-pulse {
		from {
			opacity: 0.4;
		}
		to {
			opacity: 1;
		}
	}

	@media (min-width: 821px) {
		.menu-button.visible {
			display: grid;
		}
	}

	@media (max-width: 820px) {
		.menu-button {
			display: grid;
			width: 34px;
			height: 34px;
			place-items: center;
			border: 1px solid var(--line);
			border-radius: 9px;
			background: white;
			cursor: pointer;
		}

		.topbar {
			padding-left: 12px;
		}
	}

	@media (max-width: 580px) {
		.topbar {
			height: 60px;
			flex-basis: 60px;
			padding-right: 10px;
		}

		.eyebrow {
			display: none;
		}

		.session-status {
			padding: 5px 7px;
			font-size: 9px;
		}

		.sync-alert {
			padding: 8px 10px 8px 14px;
		}

		.sync-alert p span {
			display: none;
		}

		h1,
		h1 input {
			max-width: 135px;
			overflow: hidden;
			font-size: 14px;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.add-note-button {
			width: 36px;
			height: 36px;
			justify-content: center;
			padding: 0;
		}

		.add-note-button span {
			display: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.session-status.saving > span {
			animation: none;
		}
	}
</style>
