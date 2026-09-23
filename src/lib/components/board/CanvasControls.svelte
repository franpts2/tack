<script lang="ts">
	import Icon from '../Icon.svelte';
	import type { CanvasControlsActions } from './contract';

	interface Props {
		scale: number;
		actions: CanvasControlsActions;
	}

	let { scale, actions }: Props = $props();
	let zoomLabel = $derived(`${Math.round(scale * 100)}%`);

	/*
	 * Tailwind resolves two utilities that set the same property by their
	 * order in the generated stylesheet, not by their order in the class
	 * attribute. So a shared base must never declare anything a caller might
	 * override — no display, no width, no colours. Each variant below is
	 * composed in full instead.
	 */
	const base =
		'focus-ring press h-[34px] cursor-pointer place-items-center rounded-sm ' +
		'transition-colors duration-150';
	const quiet = 'text-ink-2 hover:bg-ink/8 hover:text-ink';

	const tool = `${base} ${quiet} grid w-[34px]`;
	const toolActive = `${base} grid w-[34px] bg-accent text-on-accent hover:bg-accent-hover`;
	// Hidden on phones, where the pinch gesture already covers zooming and
	// the space is better spent on the controls that have no gesture.
	const toolWide = `${base} ${quiet} hidden w-[34px] compact:grid`;
	const zoomValue = `${base} ${quiet} grid w-[49px] text-2xs font-semibold tabular-nums`;
	const fit = `${base} ${quiet} grid w-[34px] rounded-l-none border-l border-line compact:ml-[3px]`;

	// Shared by both floating clusters so they read as one material.
	const shell =
		'material absolute z-(--z-canvas-ui) flex items-center rounded-lg border border-ink/12 ' +
		'shadow-panel ring-1 ring-chrome-edge ring-inset';
</script>

<!--
	Floating chrome rather than a docked bar: the canvas runs edge to edge
	underneath and the translucency keeps the board legible through it. On
	phones both clusters drop to the bottom, within thumb reach.
-->
<div
	class="tool-palette {shell} bottom-3.5 left-3 flex-row gap-1 p-[5px]
		compact:top-[18px] compact:bottom-auto compact:left-[18px] compact:flex-col"
	aria-label="Board tools"
>
	<button class={toolActive} aria-label="Move around the canvas" title="Move around the canvas">
		<Icon name="cursor" size={18} />
	</button>
	<span class="h-[22px] w-px bg-line compact:my-0.5 compact:h-px compact:w-[22px]"></span>
	<button class={tool} aria-label="Add a note" title="Add note" onclick={actions.addNote}>
		<Icon name="note" />
	</button>
	<button class={tool} aria-label="Add a section" title="Add section" onclick={actions.addSection}>
		<Icon name="freeform" />
	</button>
</div>

<div
	class="pointer-events-none absolute bottom-[18px] left-1/2 z-(--z-canvas-ui) hidden -translate-x-1/2
		items-center gap-2 rounded-md px-2.5 py-1.5 text-2xs text-ink-3 material compact:flex"
>
	<span>Drag to pan</span>
	<i class="size-[3px] rounded-full bg-current opacity-60"></i>
	<span>Scroll to move</span>
	<i class="size-[3px] rounded-full bg-current opacity-60"></i>
	<span>Pinch to zoom</span>
</div>

<div class="{shell} right-3 bottom-3.5 gap-px p-1 compact:right-[18px] compact:bottom-[18px]">
	<button
		class={toolWide}
		aria-label="Zoom out"
		title="Zoom out"
		onclick={() => actions.setZoom(scale - 0.1)}
	>
		<Icon name="zoom-out" size={16} />
	</button>
	<!-- Reset-to-100% rather than fit-to-board: the button beside it already
	     fits, and two adjacent controls that do the same thing read as one
	     broken control. -->
	<button
		class={zoomValue}
		aria-label="Reset zoom to 100%"
		title="Reset zoom"
		onclick={() => actions.setZoom(1)}
	>
		{zoomLabel}
	</button>
	<button
		class={toolWide}
		aria-label="Zoom in"
		title="Zoom in"
		onclick={() => actions.setZoom(scale + 0.1)}
	>
		<Icon name="zoom-in" size={16} />
	</button>
	<button class={fit} aria-label="Fit board in view" title="Fit board" onclick={actions.fitBoard}>
		<Icon name="fit" size={15} />
	</button>
</div>
