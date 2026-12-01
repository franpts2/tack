<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { Board, NoteColor } from '$lib/board';
	import { springCurve, springs } from '$lib/motion';
	import { trapFocus } from '$lib/motion/actions';
	import { dissolve } from '$lib/motion/transitions';
	import { theme, type ThemePreference } from '$lib/theme.svelte';
	import Icon, { type IconName } from '../Icon.svelte';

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

	// The drawer is toggled by a button, never dragged, so a CSS transition on
	// a spring-derived curve is the right trade: same motion, no main-thread
	// work, and still interruptible because transitions resume from the
	// current computed value.
	const drawer = springCurve(springs.sheet);

	const swatch: Record<NoteColor, string> = {
		butter: 'bg-butter text-butter-ink',
		blush: 'bg-blush text-blush-ink',
		mint: 'bg-mint text-mint-ink',
		lilac: 'bg-lilac text-lilac-ink',
		sky: 'bg-sky text-sky-ink'
	};

	const appearances: Array<{ value: ThemePreference; label: string; icon: IconName }> = [
		{ value: 'system', label: 'Match system appearance', icon: 'monitor' },
		{ value: 'light', label: 'Light appearance', icon: 'sun' },
		{ value: 'dark', label: 'Dark appearance', icon: 'moon' }
	];

	onMount(() => theme.load());

	// Kept free of hover colours. Tailwind resolves conflicting utilities by
	// stylesheet order, not by the order they appear in the class attribute,
	// so a shared base that sets `hover:bg-*` cannot be reliably overridden
	// by a caller that sets a different one.
	const rowButton =
		'focus-ring press grid size-7 cursor-pointer place-items-center rounded-sm ' +
		'text-ink-2 transition-colors duration-150';
	const rowButtonNeutral = `${rowButton} hover:bg-ink/8 hover:text-ink`;
</script>

{#if open}
	<button
		class="fixed inset-0 z-(--z-scrim) bg-scrim backdrop-blur-[2px] shelf:hidden"
		aria-label="Close boards"
		onclick={onClose}
		transition:dissolve={{ duration: drawer.duration * 0.6 }}
	></button>
{/if}

<aside
	class={[
		'sidebar z-(--z-sidebar) flex w-[264px] flex-none flex-col overflow-hidden',
		'border-r border-line bg-surface px-3.5 pt-5 pb-3.5',
		// Below the shelf breakpoint the sidebar detaches into a drawer.
		'fixed inset-y-0 left-0 shadow-overlay',
		'shelf:relative shelf:inset-auto shelf:shadow-none',
		collapsed ? 'shelf:w-0 shelf:border-transparent shelf:px-0' : 'shelf:w-[236px]'
	]}
	style:--drawer-ease={drawer.easing}
	style:--drawer-duration="{Math.round(drawer.duration)}ms"
	data-state={open ? 'open' : 'closed'}
	data-collapsed={collapsed}
	aria-label="Boards sidebar"
	use:trapFocus={{ active: open, onEscape: onClose }}
>
	<div class="flex items-center justify-between px-2">
		<a
			class="flex items-center gap-2.5 rounded-sm text-xl font-bold tracking-[-0.04em] text-ink
				no-underline focus-ring"
			href={resolve('/')}
			aria-label="Tack home"
		>
			<span
				class="grid size-[27px] -rotate-6 place-items-center rounded-[9px_9px_11px_9px]
					border border-brand-ink bg-brand-note shadow-[2px_2px_0_var(--c-brand-ink)]"
			>
				<span
					class="size-[5px] rounded-full bg-brand-ink shadow-[5px_5px_0_-1px_var(--c-brand-ink)]"
				></span>
			</span>
			<span>Tack</span>
		</a>

		<button
			class="hidden size-[30px] flex-none press cursor-pointer place-items-center rounded-sm
				border border-line bg-surface text-ink-2 focus-ring transition-colors duration-150
				hover:border-line-strong hover:bg-surface-2 hover:text-ink shelf:grid"
			aria-label="Collapse boards sidebar"
			title="Collapse sidebar"
			onclick={onCollapse}
		>
			<Icon name="panel-left" size={16} />
		</button>
		<button
			class="{rowButton} hover:bg-surface-2 hover:text-ink shelf:hidden"
			aria-label="Close boards"
			onclick={onClose}
		>
			<Icon name="close" size={17} />
		</button>
	</div>

	<div
		class="mx-1 mt-7 mb-5 flex items-center gap-2.5 rounded-lg border border-line bg-surface-2/60
			p-2.5 shadow-raised"
	>
		<div
			class="grid size-[34px] flex-none place-items-center rounded-md bg-mint text-2xs font-bold
				text-mint-ink"
		>
			{username.slice(0, 2).toUpperCase()}
		</div>
		<div class="flex min-w-0 flex-col">
			<strong class="truncate text-xs font-semibold">My workspace</strong>
			<span class="truncate text-2xs text-ink-2">@{username}</span>
		</div>
	</div>

	<div
		class="flex items-center justify-between pt-0 pr-2 pb-[7px] pl-2.5 text-2xs font-bold
			tracking-[0.11em] text-ink-2 uppercase"
	>
		<span>Boards</span>
		<button
			class={rowButtonNeutral}
			aria-label="Create board"
			title="Create board"
			onclick={onCreate}
		>
			<Icon name="add" size={16} />
		</button>
	</div>

	<nav
		class="flex min-h-0 flex-1 flex-col gap-[3px] overflow-auto scroll-edge"
		aria-label="Your boards"
	>
		{#each boards as board (board.id)}
			<div
				class={[
					'group relative rounded-lg transition-colors duration-150',
					board.id === activeBoardId ? 'bg-surface-3' : 'hover:bg-surface-2'
				]}
			>
				<button
					class="flex w-full cursor-pointer items-center gap-2.5 rounded-lg py-2
						pr-[60px] pl-2 text-left focus-ring-inset"
					aria-current={board.id === activeBoardId ? 'page' : undefined}
					onclick={() => onSelect(board.id)}
				>
					<span
						class="grid size-[34px] flex-none place-items-center rounded-sm border
							border-black/8 dark:border-white/8 {swatch[board.accent]}"
					>
						<Icon name="board" size={16} strokeWidth={1.7} />
					</span>
					<span class="board-copy flex min-w-0 flex-1 flex-col">
						<strong class="truncate text-xs font-semibold">{board.title}</strong>
						<small class="mt-[3px] text-2xs text-ink-2">
							{board.notes.length}
							{board.notes.length === 1 ? 'note' : 'notes'}
						</small>
					</span>
				</button>

				<!--
					Hidden until the row is hovered, focused within, or active —
					`focus-within` is what keeps these reachable by keyboard instead
					of leaving two invisible tab stops on every board.
				-->
				<div
					class={[
						'absolute top-1/2 right-1.5 flex -translate-y-1/2 gap-px transition-opacity duration-150',
						board.id === activeBoardId
							? 'pointer-events-auto opacity-100'
							: `pointer-events-none opacity-0
								group-focus-within:pointer-events-auto group-focus-within:opacity-100
								group-hover:pointer-events-auto group-hover:opacity-100`
					]}
				>
					<button
						class="{rowButton} hover:bg-surface/70 hover:text-ink"
						aria-label="Edit {board.title}"
						title="Edit board"
						onclick={() => onEdit(board.id)}
					>
						<Icon name="edit" size={14} />
					</button>
					<button
						class="{rowButton} hover:bg-danger-surface hover:text-danger
							disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent
							disabled:hover:text-ink-2"
						aria-label="Delete {board.title}"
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

	<div class="mt-2.5 flex-none border-t border-line pt-3">
		<!--
			Dark mode follows the OS by default. The override is here because
			the OS cannot know whether this room is bright right now, and a
			preference nobody can find is a preference nobody has.
		-->
		<div class="flex items-center gap-2 px-2 pb-3">
			<span class="text-2xs text-ink-2">Appearance</span>
			<div
				class="ml-auto flex gap-0.5 rounded-sm border border-line bg-surface-2/60 p-0.5"
				role="group"
				aria-label="Appearance"
			>
				{#each appearances as option (option.value)}
					<button
						class={[
							'grid size-[22px] cursor-pointer place-items-center rounded-xs focus-ring',
							'transition-colors duration-150',
							theme.preference === option.value
								? 'bg-surface text-ink shadow-raised'
								: 'text-ink-3 hover:text-ink'
						]}
						aria-label={option.label}
						aria-pressed={theme.preference === option.value}
						title={option.label}
						onclick={() => theme.set(option.value)}
					>
						<Icon name={option.icon} size={13} />
					</button>
				{/each}
			</div>
		</div>

		<div class="flex items-center gap-2.5 px-2">
			<div
				class="size-2.5 flex-none rounded-full border-2 border-surface bg-ok
					shadow-[0_0_0_1px_var(--c-ok)]"
			></div>
			<!-- The username already sits on the workspace card above; repeating
			     it here only crowded the row it shares with Log out. -->
			<span class="min-w-0 flex-1 truncate text-2xs text-ink-2">Private workspace</span>
			<a
				class="press cursor-pointer rounded-xs px-1.5 py-1 text-2xs whitespace-nowrap
					text-ink-2 focus-ring transition-colors duration-150 hover:text-ink"
				href={resolve('/account')}>Account</a
			>
			<form class="flex-none" method="POST" action="/logout">
				<button
					class="press cursor-pointer rounded-xs px-1.5 py-1 text-2xs whitespace-nowrap
						text-ink-2 focus-ring transition-colors duration-150 hover:text-ink"
					type="submit"
				>
					Log out
				</button>
			</form>
		</div>
	</div>
</aside>

<style>
	/*
	 * Utilities cannot express this: `visibility` has to stay on until the
	 * slide-out finishes and then flip instantly, which needs a per-property
	 * delay that differs by direction. Without it the drawer disappears on
	 * frame one and the transition plays to an empty screen.
	 *
	 * The curve in --drawer-ease is a real spring, sampled into linear().
	 */
	.sidebar {
		visibility: hidden;
		translate: -102% 0;
		transition:
			translate var(--drawer-duration) var(--drawer-ease),
			visibility 0s linear var(--drawer-duration);
	}

	.sidebar[data-state='open'] {
		visibility: visible;
		translate: 0 0;
		transition:
			translate var(--drawer-duration) var(--drawer-ease),
			visibility 0s linear 0s;
	}

	/* Above the shelf breakpoint it is a column, not a drawer: it collapses
	   by width rather than sliding away, so it never covers the canvas. */
	@media (min-width: 821px) {
		.sidebar {
			visibility: visible;
			translate: 0 0;
			transition:
				width var(--drawer-duration) var(--drawer-ease),
				padding var(--drawer-duration) var(--drawer-ease),
				border-color var(--drawer-duration) var(--drawer-ease),
				visibility 0s linear 0s;
		}

		.sidebar[data-collapsed='true'] {
			visibility: hidden;
			transition:
				width var(--drawer-duration) var(--drawer-ease),
				padding var(--drawer-duration) var(--drawer-ease),
				border-color var(--drawer-duration) var(--drawer-ease),
				visibility 0s linear var(--drawer-duration);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.sidebar {
			transition: none;
		}
	}
</style>
