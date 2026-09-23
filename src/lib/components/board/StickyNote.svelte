<script lang="ts">
	import type { NoteColor } from '$lib/board';
	import { elevate } from '$lib/motion/actions';
	import { pop } from '$lib/motion/transitions';
	import Icon from '../Icon.svelte';
	import type { StickyNoteActions, StickyNoteView } from './contract';

	interface Props {
		view: StickyNoteView;
		actions: StickyNoteActions;
	}

	let { view, actions }: Props = $props();

	// Written out in full so Tailwind can see each class in the source.
	// Every note colour carries its own ink, because a single foreground
	// cannot stay legible across five backgrounds in two themes.
	const paper: Record<NoteColor, string> = {
		butter: 'bg-butter text-butter-ink',
		blush: 'bg-blush text-blush-ink',
		mint: 'bg-mint text-mint-ink',
		lilac: 'bg-lilac text-lilac-ink',
		sky: 'bg-sky text-sky-ink'
	};
</script>

<!--
	Position lives on the independent `translate` property, which leaves
	`transform` free for the lift spring. The two compose instead of
	overwriting each other, so a note can be dragged and scaled at once.
-->
<article
	data-note-id={view.note.id}
	class={[
		'sticky-note group absolute top-0 left-0 flex h-(--note-height) flex-col',
		'rounded-[7px_7px_13px_7px] border border-black/[0.06] dark:border-white/[0.06]',
		'transition-[box-shadow,filter] duration-150 ease-out',
		'after:pointer-events-none after:absolute after:right-0 after:bottom-0 after:size-[19px]',
		'after:rounded-[11px_0_11px_0] after:bg-[linear-gradient(135deg,rgba(255,255,255,0.06)_49%,rgba(0,0,0,0.07)_50%)]',
		paper[view.note.color],
		view.selected && 'ring-2 ring-ink/60',
		// One branch owns the shadow outright. Listing `shadow-note` in the
		// base and `shadow-note-lift` in a conditional would leave the winner
		// up to stylesheet order.
		view.moving ? 'shadow-note-lift saturate-[1.04]' : 'shadow-note hover:shadow-note-lift'
	]}
	style:translate="{view.position.x}px {view.position.y}px"
	style:width="{view.position.width}px"
	style:z-index={view.moving ? 'var(--z-note-lifted)' : 'var(--z-note)'}
	use:elevate={{ active: view.moving, scale: 1.035 }}
	transition:pop={{ from: 0.9 }}
>
	<div class="flex h-[35px] flex-none items-center justify-between pt-[5px] pr-[7px] pl-[9px]">
		<button
			class="flex h-7 w-[38px] cursor-grab items-center gap-[3px] rounded-xs pl-1.5 opacity-45
				focus-ring transition-opacity duration-150 hover:bg-current/8 hover:opacity-80 active:cursor-grabbing"
			aria-label="Move note"
			onpointerdown={(event) => actions.beginDrag(event, view.note)}
		>
			<span class="size-[3px] rounded-full bg-current"></span>
			<span class="size-[3px] rounded-full bg-current"></span>
			<span class="size-[3px] rounded-full bg-current"></span>
		</button>
		<!--
			Revealed by hover, by selection, and by focus-within. That last one
			matters: without it every unhovered note leaves an invisible tab
			stop, and a board of thirty notes becomes thirty dead keystrokes.
		-->
		<button
			class={[
				'grid size-7 press cursor-pointer place-items-center rounded-xs focus-ring',
				'text-current/55 transition-opacity duration-150 hover:bg-danger/12 hover:text-danger',
				// Revealed means fully legible. Fading a control to half
				// opacity is a half-measure that only costs contrast.
				view.selected
					? 'opacity-100'
					: 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100'
			]}
			aria-label="Delete note"
			title="Delete note"
			onpointerdown={(event) => event.stopPropagation()}
			onclick={() => actions.delete(view.note.id)}
		>
			<Icon name="trash" size={14} />
		</button>
	</div>

	<textarea
		class="min-h-0 w-full flex-1 resize-none rounded-b-[7px_13px] bg-transparent px-[18px]
			pt-1.5 pb-[15px] text-base font-medium text-current
			caret-current focus-ring-inset select-text placeholder:text-current/55"
		value={view.note.text}
		aria-label="Note text"
		placeholder="Type a thought…"
		oninput={(event) => actions.changeText(view.note, event.currentTarget.value)}
		onfocus={() => actions.select(view.note.id)}></textarea>
</article>

<style>
	/*
	 * Scoped because it targets the textarea's scrollbar pseudo-elements,
	 * which utilities cannot reach. The thumb stays invisible until the note
	 * is hovered or focused so a wall of notes reads as paper, not as a grid
	 * of scroll containers.
	 */
	textarea {
		scrollbar-color: transparent transparent;
	}

	.sticky-note:hover textarea,
	textarea:focus {
		scrollbar-color: currentcolor transparent;
	}

	textarea::-webkit-scrollbar-thumb {
		background: transparent;
	}

	.sticky-note:hover textarea::-webkit-scrollbar-thumb,
	textarea:focus::-webkit-scrollbar-thumb {
		background: color-mix(in oklab, currentcolor 32%, transparent);
	}
</style>
