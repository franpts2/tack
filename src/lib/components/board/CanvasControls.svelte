<script lang="ts">
	import Icon from '../Icon.svelte';
	import type { CanvasControlsActions } from './contract';

	interface Props {
		scale: number;
		actions: CanvasControlsActions;
	}

	let { scale, actions }: Props = $props();
	let zoomLabel = $derived(`${Math.round(scale * 100)}%`);
</script>

<div class="tool-palette" aria-label="Board tools">
	<button class="active" aria-label="Move around the canvas" title="Move around the canvas">
		<svg
			width="18"
			height="18"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="m5 3 14 8-7 2-3 7Z" />
		</svg>
	</button>
	<span></span>
	<button aria-label="Add a note" title="Add note" onclick={actions.addNote}>
		<Icon name="note" />
	</button>
	<button aria-label="Add a section" title="Add section" onclick={actions.addSection}>
		<Icon name="freeform" />
	</button>
</div>

<div class="canvas-hint">
	<span>Drag to pan</span>
	<i></i>
	<span>Scroll to move</span>
	<i></i>
	<span>Pinch to zoom</span>
</div>

<div class="zoom-controls">
	<button aria-label="Zoom out" title="Zoom out" onclick={() => actions.setZoom(scale - 0.1)}>
		<Icon name="zoom-out" size={16} />
	</button>
	<button
		class="zoom-label"
		aria-label={`${zoomLabel}. Fit board in view`}
		onclick={actions.fitBoard}>{zoomLabel}</button
	>
	<button aria-label="Zoom in" title="Zoom in" onclick={() => actions.setZoom(scale + 0.1)}>
		<Icon name="zoom-in" size={16} />
	</button>
	<button
		class="fit-button"
		aria-label="Fit board in view"
		title="Fit board"
		onclick={actions.fitBoard}
	>
		<Icon name="fit" size={15} />
	</button>
</div>

<style>
	button {
		border: 0;
		background: none;
	}

	.tool-palette,
	.canvas-hint,
	.zoom-controls {
		display: flex;
		align-items: center;
	}

	.tool-palette,
	.zoom-controls {
		position: absolute;
		z-index: 10;
		border: 1px solid rgba(79, 86, 73, 0.13);
		border-radius: 12px;
		background: var(--panel);
		box-shadow: var(--soft-shadow);
		backdrop-filter: blur(14px);
	}

	.tool-palette {
		top: 18px;
		left: 18px;
		flex-direction: column;
		gap: 4px;
		padding: 5px;
	}

	.tool-palette button,
	.zoom-controls button {
		display: grid;
		width: 34px;
		height: 34px;
		place-items: center;
		border-radius: 8px;
		color: #686e63;
		cursor: pointer;
	}

	.tool-palette button:hover,
	.zoom-controls button:hover {
		background: #eff1ec;
		color: #272a25;
	}

	.tool-palette button.active {
		background: #292c27;
		color: white;
	}

	.tool-palette > span {
		width: 22px;
		height: 1px;
		margin: 2px 0;
		background: #e3e6df;
	}

	.canvas-hint {
		position: absolute;
		bottom: 18px;
		left: 50%;
		z-index: 5;
		gap: 8px;
		transform: translateX(-50%);
		border-radius: 9px;
		background: rgba(249, 250, 247, 0.76);
		padding: 6px 10px;
		color: #93988f;
		font-size: 9px;
		backdrop-filter: blur(8px);
		pointer-events: none;
	}

	.canvas-hint i {
		width: 2px;
		height: 2px;
		border-radius: 50%;
		background: #b5bab0;
	}

	.zoom-controls {
		right: 18px;
		bottom: 18px;
		gap: 1px;
		padding: 4px;
	}

	.zoom-controls .zoom-label {
		width: 49px;
		font-size: 10px;
		font-weight: 650;
	}

	.zoom-controls .fit-button {
		margin-left: 3px;
		border-left: 1px solid #e4e7e0;
		border-radius: 0 8px 8px 0;
	}

	@media (max-width: 580px) {
		.canvas-hint {
			display: none;
		}

		.tool-palette {
			top: auto;
			bottom: 14px;
			left: 12px;
			flex-direction: row;
		}

		.tool-palette > span {
			width: 1px;
			height: 22px;
			margin: 0 2px;
		}

		.zoom-controls {
			right: 12px;
			bottom: 14px;
		}

		.zoom-controls button:first-child,
		.zoom-controls button:nth-child(3) {
			display: none;
		}

		.zoom-controls .fit-button {
			margin-left: 0;
		}
	}
</style>
