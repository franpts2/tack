<script lang="ts">
	import { pop } from '$lib/motion/transitions';
	import Icon from '../Icon.svelte';
	import type { BoardSectionActions, BoardSectionView } from './contract';

	interface Props {
		view: BoardSectionView;
		actions: BoardSectionActions;
	}

	let { view, actions }: Props = $props();

	let nextLayout = $derived(view.section.layout === 'stack' ? 'freeform' : 'stack');
</script>

<!--
	A section is a frame, not an object you pick up, so it gets no lift
	spring — scaling a 540px container reads as a lurch rather than a grab.
	Its feedback is border and shadow instead, which is also what keeps the
	`style` attribute purely geometric.
-->
<section
	data-section-id={view.section.id}
	class={[
		'board-section absolute top-0 left-0 z-(--z-section) rounded-2xl border backdrop-blur-[2px]',
		'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
		view.section.layout === 'stack' ? 'bg-frame-stack' : 'bg-frame',
		view.selected
			? 'border-line-strong shadow-raised ring-2 ring-ink/8'
			: 'border-ink/12 shadow-none hover:border-ink/20'
	]}
	style:translate="{view.position.x}px {view.position.y}px"
	style:width="{view.position.width}px"
	style:height="{view.position.height}px"
	transition:pop={{ from: 0.97 }}
>
	<header class="flex h-[54px] items-center justify-between gap-2 py-2 pr-2.5 pl-3">
		<div class="flex min-w-0 flex-1 items-center gap-1.5">
			<button
				class="grid h-[30px] w-7 flex-none cursor-grab place-items-center rounded-sm text-ink-3
					focus-ring transition-colors duration-150 hover:bg-ink/6 hover:text-ink-2 active:cursor-grabbing"
				aria-label="Move {view.section.title} section"
				title="Move section"
				onpointerdown={(event) => actions.beginDrag(event, view.section)}
			>
				<span class="flex gap-0.5">
					<i class="h-[11px] w-0.5 rounded-full bg-current"></i>
					<i class="h-[11px] w-0.5 rounded-full bg-current"></i>
					<i class="h-[11px] w-0.5 rounded-full bg-current"></i>
				</span>
			</button>
			<input
				class="section-title w-full min-w-10 rounded-xs border-0 border-b border-transparent bg-transparent
					text-sm font-semibold text-ink focus-ring transition-colors duration-150
					hover:border-line-strong focus:border-line-strong"
				value={view.section.title}
				aria-label="Section title"
				spellcheck="false"
				oninput={(event) => actions.changeTitle(view.section, event.currentTarget.value)}
				onfocus={() => actions.select(view.section.id)}
				onblur={() => actions.commitTitle(view.section)}
				onkeydown={(event) => {
					if (event.key === 'Enter') event.currentTarget.blur();
				}}
			/>
			<small
				class="grid h-5 min-w-5 flex-none place-items-center rounded-xs bg-ink/7 px-1
					text-2xs font-bold text-ink-2 tabular-nums"
			>
				{view.noteCount}
			</small>
		</div>

		<div class="flex flex-none items-center gap-1">
			<button
				class="flex min-h-7 press cursor-pointer items-center gap-1.5 rounded-sm border
					border-ink/10 bg-surface/50 px-1.5 py-1 text-2xs font-semibold text-ink-2 capitalize
					focus-ring transition-colors duration-150 hover:border-ink/22 hover:text-ink"
				aria-label="{view.section.layout} layout. Switch {view.section
					.title} to {nextLayout} layout"
				title="Switch to {nextLayout}"
				onpointerdown={(event) => event.stopPropagation()}
				onclick={(event) => {
					event.stopPropagation();
					actions.toggleLayout(view.section);
				}}
			>
				<Icon name={view.section.layout === 'stack' ? 'stack' : 'freeform'} size={15} />
				<span>{view.section.layout}</span>
			</button>
			<button
				class="grid size-7 press cursor-pointer place-items-center rounded-sm text-ink-3
					focus-ring transition-colors duration-150 hover:bg-danger-surface hover:text-danger"
				aria-label="Delete {view.section.title} section"
				title="Delete section and keep its notes"
				onpointerdown={(event) => event.stopPropagation()}
				onclick={() => actions.delete(view.section)}
			>
				<Icon name="trash" size={14} />
			</button>
		</div>
	</header>

	<button
		class="absolute right-1.5 bottom-1.5 grid size-[30px] cursor-nwse-resize grid-cols-[repeat(3,2px)]
			content-end justify-end gap-0.5 rounded-xs p-[5px] text-ink-3
			opacity-50 focus-ring transition-opacity duration-150 hover:opacity-100"
		aria-label="Resize {view.section.title} section"
		onpointerdown={(event) => actions.beginResize(event, view.section)}
	>
		<span class="h-1 w-0.5 rounded-full bg-current"></span>
		<span class="h-[7px] w-0.5 rounded-full bg-current"></span>
		<span class="h-2.5 w-0.5 rounded-full bg-current"></span>
	</button>
</section>
