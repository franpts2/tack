<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Board } from '$lib/board';
	import Icon from '../Icon.svelte';

	interface Props {
		boards: Board[];
		activeBoardId: string;
		username: string;
		open: boolean;
		collapsed: boolean;
		onClose: () => void;
		onCollapse: () => void;
		onCreate: () => void;
		onSelect: (boardId: string) => void;
		onEdit: (boardId: string) => void;
		onDelete: (board: Board) => void;
	}

	let {
		boards,
		activeBoardId,
		username,
		open,
		collapsed,
		onClose,
		onCollapse,
		onCreate,
		onSelect,
		onEdit,
		onDelete
	}: Props = $props();
</script>

{#if open}
	<button class="sidebar-scrim" aria-label="Close boards" onclick={onClose}></button>
{/if}

<aside class:open class:collapsed class="sidebar" aria-label="Boards sidebar">
	<div class="brand-row">
		<a class="brand" href={resolve('/')} aria-label="Tack home">
			<span class="brand-mark"><span></span></span>
			<span>Tack</span>
		</a>
		<button
			class="desktop-collapse"
			aria-label="Collapse boards sidebar"
			title="Collapse sidebar"
			onclick={onCollapse}
		>
			<Icon name="panel-left" size={16} />
		</button>
		<button class="mobile-close" aria-label="Close boards" onclick={onClose}>
			<Icon name="close" size={17} />
		</button>
	</div>

	<div class="workspace-card">
		<div class="avatar">{username.slice(0, 2).toUpperCase()}</div>
		<div>
			<strong>My workspace</strong>
			<span>@{username}</span>
		</div>
	</div>

	<div class="board-heading">
		<span>Boards</span>
		<button aria-label="Create board" title="Create board" onclick={onCreate}>
			<Icon name="add" size={16} />
		</button>
	</div>

	<nav class="board-list" aria-label="Your boards">
		{#each boards as board (board.id)}
			<div class:active={board.id === activeBoardId} class="board-list-item">
				<button
					class="board-select"
					aria-current={board.id === activeBoardId ? 'page' : undefined}
					onclick={() => onSelect(board.id)}
				>
					<span class="board-swatch {board.accent}">
						<Icon name="board" size={16} strokeWidth={1.7} />
					</span>
					<span class="board-copy">
						<strong>{board.title}</strong>
						<small>{board.notes.length} {board.notes.length === 1 ? 'note' : 'notes'}</small>
					</span>
				</button>
				<div class="board-actions">
					<button
						aria-label={`Edit ${board.title}`}
						title="Edit board"
						onclick={() => onEdit(board.id)}
					>
						<Icon name="edit" size={14} />
					</button>
					<button
						aria-label={`Delete ${board.title}`}
						title={board.protected
							? 'This recovered board is protected'
							: boards.length === 1
								? 'At least one board is required'
								: 'Delete board'}
						disabled={board.protected || boards.length === 1}
						onclick={() => onDelete(board)}
					>
						<Icon name="trash" size={14} />
					</button>
				</div>
			</div>
		{/each}
	</nav>

	<div class="sidebar-foot">
		<div class="privacy-dot"></div>
		<div class="privacy-copy">
			<strong>{username}</strong>
			<span>This workspace is private</span>
		</div>
		<form method="POST" action="/logout">
			<button type="submit">Log out</button>
		</form>
	</div>
</aside>

<style>
	button {
		border: 0;
		background: none;
	}

	.sidebar {
		position: relative;
		z-index: 30;
		display: flex;
		width: 236px;
		flex: 0 0 236px;
		flex-direction: column;
		border-right: 1px solid var(--line);
		background: #fbfcfa;
		padding: 20px 14px 14px;
		overflow: hidden;
		transition:
			width 180ms ease,
			flex-basis 180ms ease,
			padding 180ms ease,
			border-color 180ms ease;
	}

	.brand-row,
	.brand,
	.workspace-card,
	.board-heading,
	.board-select,
	.sidebar-foot {
		display: flex;
		align-items: center;
	}

	.brand-row {
		justify-content: space-between;
		padding: 0 8px;
	}

	.brand {
		gap: 9px;
		color: #21231f;
		font-size: 20px;
		font-weight: 700;
		letter-spacing: -0.04em;
		text-decoration: none;
	}

	.brand-mark {
		position: relative;
		display: grid;
		width: 27px;
		height: 27px;
		place-items: center;
		transform: rotate(-7deg);
		border: 1px solid #252722;
		border-radius: 9px 9px 11px 9px;
		background: #f7da75;
		box-shadow: 2px 2px 0 #252722;
	}

	.brand-mark span {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: #252722;
		box-shadow: 5px 5px 0 -1px #252722;
	}

	.mobile-close {
		display: none;
	}

	.desktop-collapse {
		display: grid;
		width: 30px;
		height: 30px;
		flex: 0 0 30px;
		place-items: center;
		border: 1px solid var(--line);
		border-radius: 8px;
		background: white;
		color: #62685f;
		cursor: pointer;
	}

	.desktop-collapse:hover {
		border-color: #d9ddd4;
		background: #f0f2ed;
		color: #252722;
	}

	.workspace-card {
		gap: 10px;
		margin: 29px 4px 20px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: white;
		padding: 10px;
		box-shadow: 0 3px 12px rgba(40, 44, 36, 0.035);
	}

	.avatar {
		display: grid;
		width: 34px;
		height: 34px;
		flex: 0 0 34px;
		place-items: center;
		border-radius: 10px;
		background: #dfe9de;
		color: #3f5441;
		font-size: 11px;
		font-weight: 750;
	}

	.workspace-card div:last-child,
	.privacy-copy {
		display: flex;
		min-width: 0;
		flex-direction: column;
	}

	.workspace-card strong,
	.sidebar-foot strong {
		font-size: 12px;
		font-weight: 650;
	}

	.workspace-card span,
	.sidebar-foot span {
		margin-top: 2px;
		color: var(--muted);
		font-size: 10px;
	}

	.board-heading {
		justify-content: space-between;
		padding: 0 8px 7px 10px;
		color: #62685f;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.11em;
		text-transform: uppercase;
	}

	.board-heading button {
		display: grid;
	}

	.board-heading button,
	.mobile-close {
		width: 28px;
		height: 28px;
		place-items: center;
		border-radius: 8px;
		cursor: pointer;
	}

	.board-heading button:hover,
	.mobile-close:hover {
		background: #eef0eb;
		color: #252722;
	}

	.board-list {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		gap: 3px;
		overflow: auto;
	}

	.board-list-item {
		position: relative;
		border-radius: 11px;
		transition: background 140ms ease;
	}

	.board-select {
		width: 100%;
		gap: 10px;
		border-radius: 11px;
		padding: 8px 60px 8px 8px;
		text-align: left;
		cursor: pointer;
	}

	.board-list-item:hover {
		background: #f0f2ed;
	}

	.board-list-item.active {
		background: #ebece7;
	}

	.board-actions {
		position: absolute;
		top: 50%;
		right: 5px;
		display: flex;
		gap: 1px;
		transform: translateY(-50%);
		opacity: 0;
		transition: opacity 120ms ease;
		pointer-events: none;
	}

	.board-list-item:hover .board-actions,
	.board-list-item:focus-within .board-actions,
	.board-list-item.active .board-actions {
		opacity: 1;
		pointer-events: auto;
	}

	.board-actions button {
		display: grid;
		width: 25px;
		height: 28px;
		place-items: center;
		border-radius: 7px;
		color: #686e64;
		cursor: pointer;
	}

	.board-actions button:hover {
		background: rgba(255, 255, 255, 0.72);
		color: #282b26;
	}

	.board-actions button:last-child:hover {
		color: #914d4d;
	}

	.board-actions button:disabled {
		cursor: not-allowed;
		opacity: 0.35;
	}

	.board-swatch {
		display: grid;
		width: 34px;
		height: 34px;
		flex: 0 0 34px;
		place-items: center;
		border: 1px solid rgba(52, 56, 48, 0.09);
		border-radius: 9px;
		color: rgba(38, 42, 34, 0.65);
	}

	.board-swatch.butter {
		background: var(--note-butter);
	}

	.board-swatch.blush {
		background: var(--note-blush);
	}

	.board-swatch.mint {
		background: var(--note-mint);
	}

	.board-swatch.lilac {
		background: var(--note-lilac);
	}

	.board-swatch.sky {
		background: var(--note-sky);
	}

	.board-copy {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
	}

	.board-copy strong {
		overflow: hidden;
		font-size: 12px;
		font-weight: 620;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.board-copy small {
		margin-top: 3px;
		color: #62685f;
		font-size: 10px;
	}

	.sidebar-foot {
		gap: 10px;
		border-top: 1px solid var(--line);
		padding: 14px 9px 2px;
	}

	.sidebar-foot form {
		margin-left: auto;
	}

	.sidebar-foot button {
		padding: 5px 0 5px 5px;
		color: var(--muted);
		font-size: 10px;
		cursor: pointer;
	}

	.sidebar-foot button:hover {
		color: var(--ink);
	}

	.privacy-dot {
		width: 9px;
		height: 9px;
		border: 2px solid white;
		border-radius: 50%;
		background: #78a57b;
		box-shadow: 0 0 0 1px #78a57b;
	}

	.sidebar-scrim {
		display: none;
	}

	@media (min-width: 821px) {
		.sidebar.collapsed {
			visibility: hidden;
			width: 0;
			flex-basis: 0;
			border-color: transparent;
			padding-right: 0;
			padding-left: 0;
		}
	}

	@media (max-width: 820px) {
		.sidebar {
			position: fixed;
			top: 0;
			bottom: 0;
			left: 0;
			width: 248px;
			visibility: hidden;
			transform: translateX(-102%);
			box-shadow: 18px 0 50px rgba(42, 47, 38, 0.14);
			transition:
				transform 180ms ease,
				visibility 0s linear 180ms;
		}

		.sidebar.open {
			visibility: visible;
			transform: translateX(0);
			transition-delay: 0s;
		}

		.sidebar-scrim {
			position: fixed;
			inset: 0;
			z-index: 25;
			display: block;
			background: rgba(37, 40, 34, 0.2);
			opacity: 1;
			transition: opacity 180ms ease;
			backdrop-filter: blur(1px);
		}

		.mobile-close {
			display: grid;
		}

		.desktop-collapse {
			display: none;
		}
	}
</style>
