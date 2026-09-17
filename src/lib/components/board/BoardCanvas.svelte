<script lang="ts">
	import BoardSection from './BoardSection.svelte';
	import CanvasControls from './CanvasControls.svelte';
	import Icon from '../Icon.svelte';
	import StickyNote from './StickyNote.svelte';
	import type { Viewport } from '$lib/board';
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
</script>

<main
	bind:this={canvasElement}
	class:panning={interactionKind === 'pan'}
	class:dragging={interactionKind === 'note' || interactionKind === 'section'}
	class:camera-moving={cameraMoving}
	class="canvas"
	style={`--grid-size: ${24 * viewport.scale}px; --grid-x: ${viewport.x}px; --grid-y: ${viewport.y}px; --note-height: ${noteHeight}px;`}
	aria-label={`${title} canvas`}
	onpointerdown={actions.beginPan}
	onwheel={actions.wheel}
>
	<div
		class="world"
		style={`transform: translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale});`}
	>
		{#each sections as sectionView (sectionView.section.id)}
			<BoardSection view={sectionView} actions={actions.section} />
		{/each}

		{#each notes as noteView (noteView.note.id)}
			<StickyNote view={noteView} actions={actions.note} />
		{/each}
	</div>

	{#if sections.length === 0 && notes.length === 0}
		<div class="empty-state">
			<div class="empty-mark"><span></span></div>
			<h2>A blank bit of space</h2>
			<p>Start with one thought or give a group of ideas a home.</p>
			<div>
				<button
					onpointerdown={(event) => event.stopPropagation()}
					onclick={actions.controls.addNote}
				>
					<Icon name="note" size={16} /> Add note
				</button>
				<button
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

<style>
	button {
		border: 0;
		background: none;
	}

	.canvas {
		position: relative;
		min-height: 0;
		flex: 1;
		overflow: hidden;
		outline: none;
		background-color: #f8f9f6;
		background-image: radial-gradient(circle, rgba(70, 78, 64, 0.17) 1px, transparent 1.2px);
		background-position: var(--grid-x) var(--grid-y);
		background-size: var(--grid-size) var(--grid-size);
		cursor: grab;
		touch-action: none;
		user-select: none;
	}

	.canvas.panning,
	.canvas.dragging {
		cursor: grabbing;
	}

	.world {
		position: absolute;
		inset: 0;
		transform-origin: 0 0;
	}

	.canvas.camera-moving .world {
		will-change: transform;
	}

	.empty-state {
		position: absolute;
		top: 50%;
		left: 50%;
		z-index: 5;
		width: min(360px, calc(100% - 40px));
		transform: translate(-50%, -54%);
		text-align: center;
	}

	.empty-state > div {
		display: flex;
		align-items: center;
	}

	.empty-mark {
		position: relative;
		width: 54px;
		height: 54px;
		margin: 0 auto 18px;
		justify-content: center;
		transform: rotate(-5deg);
		border: 1px solid #cbd0c5;
		border-radius: 16px 16px 20px 16px;
		background: #fff0aa;
		box-shadow: 3px 4px 0 #dde0d9;
	}

	.empty-mark span {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #6f7469;
	}

	.empty-state h2 {
		margin: 0;
		font-size: 19px;
		letter-spacing: -0.035em;
	}

	.empty-state p {
		margin: 7px auto 18px;
		color: #7f857a;
		font-size: 12px;
		line-height: 1.5;
	}

	.empty-state > div:last-child {
		justify-content: center;
		gap: 8px;
	}

	.empty-state button {
		display: flex;
		align-items: center;
		gap: 6px;
		border: 1px solid #dde0da;
		border-radius: 9px;
		background: rgba(255, 255, 255, 0.86);
		padding: 8px 11px;
		font-size: 10px;
		font-weight: 650;
		cursor: pointer;
		box-shadow: 0 4px 12px rgba(52, 58, 47, 0.05);
	}
</style>
