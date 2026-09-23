<script lang="ts">
	import type { WorkspaceSyncState } from '$lib/client/workspace-sync';
	import { banner } from '$lib/motion/transitions';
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

	const dotTone: Record<WorkspaceSyncState, string> = {
		saved: 'bg-ok',
		pending: 'bg-pending',
		saving: 'bg-busy animate-sync-pulse',
		error: 'bg-warn',
		conflict: 'bg-warn'
	};

	let alerting = $derived(syncState === 'error' || syncState === 'conflict');
	let conflicted = $derived(syncState === 'conflict');
</script>

<header
	class="relative z-(--z-topbar) flex h-[60px] flex-none items-center justify-between border-b
		border-line pr-2.5 pl-3 material
		compact:h-[66px] compact:pr-[18px] shelf:pl-6"
>
	<div class="flex min-w-0 items-center gap-[11px]">
		<button
			class={[
				'grid size-[34px] flex-none press cursor-pointer place-items-center rounded-sm focus-ring',
				'border border-line bg-surface text-ink-2 transition-colors duration-150',
				'hover:border-line-strong hover:bg-surface-2 hover:text-ink',
				'shelf:size-[30px]',
				sidebarCollapsed ? 'shelf:grid' : 'shelf:hidden'
			]}
			aria-label="Open boards"
			onclick={onOpenSidebar}
		>
			<Icon name="menu" />
		</button>

		<div class="min-w-0">
			<span class="hidden text-2xs font-bold tracking-[0.12em] text-ink-3 uppercase compact:block">
				Board
			</span>
			<!--
				The title is the heading and the edit field at once. The pencil
				only appears on hover or focus, so the control stays discoverable
				without shouting at someone who is just reading.
			-->
			<h1 class="group m-0 flex items-center gap-1.5 text-base font-semibold compact:text-lg">
				<input
					bind:this={titleInput}
					class="w-[min(300px,42vw)] max-w-[135px] truncate rounded-xs border-0 border-b
						border-transparent bg-transparent font-[inherit] tracking-[inherit] focus-ring
						transition-colors duration-150 group-hover:border-line-strong
						focus:border-line-strong compact:max-w-none"
					value={title}
					aria-label="Board title"
					spellcheck="false"
					oninput={(event) => onTitleInput(event.currentTarget.value)}
					onblur={onTitleCommit}
					onkeydown={(event) => {
						if (event.key === 'Enter') event.currentTarget.blur();
					}}
				/>
				<span
					class="flex flex-none text-ink-3 opacity-0 transition-opacity duration-150
						group-focus-within:opacity-100 group-hover:opacity-100"
				>
					<Icon name="edit" size={12} />
				</span>
			</h1>
		</div>
	</div>

	<div class="flex flex-none items-center gap-3">
		<!--
			`role="status"` is polite: sync state changes constantly and should
			never interrupt what someone is typing. The alert below is assertive,
			because that one needs an answer.
		-->
		<div
			class={[
				'flex items-center gap-[7px] rounded-full border px-2 py-[5px] text-2xs font-semibold',
				alerting
					? 'border-warn-line bg-warn-surface text-warn-ink'
					: 'border-line bg-surface/70 text-ink-2'
			]}
			role="status"
			title={syncCopy[syncState].title}
		>
			<span class="size-1.5 flex-none rounded-full {dotTone[syncState]}"></span>
			{syncCopy[syncState].label}
		</div>

		<button
			class="flex size-9 press cursor-pointer items-center justify-center gap-[7px] rounded-md
				bg-accent text-2xs font-semibold text-on-accent shadow-raised focus-ring
				transition-colors duration-150 hover:bg-accent-hover
				compact:size-auto compact:px-[13px] compact:py-[9px]"
			aria-label="Add note"
			onclick={onAddNote}
		>
			<Icon name="add" size={17} />
			<span class="hidden compact:inline">Add note</span>
		</button>
	</div>
</header>

{#if alerting}
	<div
		class={[
			'relative z-(--z-topbar) flex min-h-[46px] flex-none items-center gap-2.5 border-b',
			'py-2 pr-2.5 pl-3.5 compact:pr-[18px] compact:pl-6',
			conflicted
				? 'border-conflict-line bg-conflict-surface text-conflict-ink'
				: 'border-warn-line bg-warn-surface text-warn-ink'
		]}
		role="alert"
		transition:banner
	>
		<span
			class={[
				'size-2 flex-none rounded-full',
				conflicted ? 'bg-conflict ring-4 ring-conflict/15' : 'bg-warn ring-4 ring-warn/15'
			]}
		></span>
		<p class="m-0 flex min-w-0 flex-1 items-baseline gap-2 text-2xs">
			<strong class="font-bold">
				{conflicted ? 'Workspace changed' : 'Changes not saved'}
			</strong>
			<span
				class="hidden truncate compact:inline {conflicted
					? 'text-conflict-ink-2'
					: 'text-warn-ink-2'}"
			>
				{syncMessage}
			</span>
		</p>
		<button
			class="flex-none press cursor-pointer rounded-sm border border-current/20 bg-surface/70
				px-[9px] py-1.5 text-2xs font-bold focus-ring transition-colors duration-150
				hover:bg-surface"
			onclick={conflicted ? onReloadWorkspace : onRetrySave}
		>
			{conflicted ? 'Reload workspace' : 'Try again'}
		</button>
	</div>
{/if}
