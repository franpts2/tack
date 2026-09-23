<script lang="ts">
	import type { Viewport } from '$lib/board';
	import { pop } from '$lib/motion/transitions';
	import Icon from '../Icon.svelte';
	import BoardSection from './BoardSection.svelte';
	import CanvasControls from './CanvasControls.svelte';
	import StickyNote from './StickyNote.svelte';
	import type {
		BoardCanvasActions,
		BoardSectionView,
		CanvasInteractionKind,
		StickyNoteView
	} from './contract';

	interface Props {
		title: string;
		viewport: Viewport;
		noteHeight: number;
		cameraMoving: boolean;
		interactionKind?: CanvasInteractionKind;
		sections: BoardSectionView[];
		notes: StickyNoteView[];
		actions: BoardCanvasActions;
		canvasElement?: HTMLElement;
	}

	let {
		title,
		viewport,
		noteHeight,
		cameraMoving,
		interactionKind,
		sections,
		notes,
		actions,
		canvasElement = $bindable()
	}: Props = $props();

	let grabbing = $derived(
		interactionKind === 'pan' || interactionKind === 'note' || interactionKind === 'section'
	);
</script>

<main
	bind:this={canvasElement}
	class={[
		'relative min-h-0 flex-1 touch-none overflow-hidden bg-canvas select-none',
		'bg-[radial-gradient(circle,var(--c-grid-dot)_1px,transparent_1.2px)]',
		'bg-[length:var(--grid-size)_var(--grid-size)] bg-[position:var(--grid-x)_var(--grid-y)]',
		grabbing ? 'cursor-grabbing' : 'cursor-grab'
	]}
	style="--grid-size: {24 *
		viewport.scale}px; --grid-x: {viewport.x}px; --grid-y: {viewport.y}px; --note-height: {noteHeight}px;"
	aria-label="{title} canvas"
	onpointerdown={actions.beginPan}
	onwheel={actions.wheel}
>
	<!--
		The camera writes to `transform` on every frame while panning, so the
		compositor hint goes on and off with the gesture rather than living
		here permanently and holding a layer hostage.
	-->
	<div
		class="absolute inset-0 origin-top-left"
		class:will-change-transform={cameraMoving}
		style:transform="translate({viewport.x}px, {viewport.y}px) scale({viewport.scale})"
	>
		{#each sections as sectionView (sectionView.section.id)}
			<BoardSection view={sectionView} actions={actions.section} />
		{/each}

		{#each notes as noteView (noteView.note.id)}
			<StickyNote view={noteView} actions={actions.note} />
		{/each}
	</div>

	{#if sections.length === 0 && notes.length === 0}
		<div
			class="pointer-events-none absolute top-1/2 left-1/2 z-(--z-canvas-ui) w-[min(360px,100%-40px)]
				-translate-x-1/2 -translate-y-[54%] text-center"
			transition:pop={{ from: 0.96 }}
		>
			<div
				class="mx-auto mb-[18px] grid size-[54px] -rotate-6 place-items-center
					rounded-[16px_16px_20px_16px] border border-line-strong bg-butter
					shadow-[3px_4px_0_var(--c-line)]"
			>
				<span class="size-[7px] rounded-full bg-butter-ink/55"></span>
			</div>
			<h2 class="m-0 text-xl font-semibold text-ink">A blank bit of space</h2>
			<p class="mx-auto mt-[7px] mb-[18px] text-xs text-ink-3">
				Start with one thought or give a group of ideas a home.
			</p>
			<div class="pointer-events-auto flex items-center justify-center gap-2">
				<button
					class="flex press cursor-pointer items-center gap-1.5 rounded-sm border border-line
						bg-surface/85 px-[11px] py-2 text-2xs font-semibold text-ink shadow-raised
						focus-ring transition-colors duration-150 hover:bg-surface"
					onpointerdown={(event) => event.stopPropagation()}
					onclick={actions.controls.addNote}
				>
					<Icon name="note" size={16} /> Add note
				</button>
				<button
					class="flex press cursor-pointer items-center gap-1.5 rounded-sm border border-line
						bg-surface/85 px-[11px] py-2 text-2xs font-semibold text-ink shadow-raised
						focus-ring transition-colors duration-150 hover:bg-surface"
					onpointerdown={(event) => event.stopPropagation()}
					onclick={actions.controls.addSection}
				>
					<Icon name="freeform" size={16} /> Add section
				</button>
			</div>
		</div>
	{/if}

	<CanvasControls scale={viewport.scale} actions={actions.controls} />
</main>
