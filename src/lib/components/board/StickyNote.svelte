<script lang="ts">
	import Icon from '../Icon.svelte';
	import type { StickyNoteActions, StickyNoteView } from './contract';

	interface Props {
		view: StickyNoteView;
		actions: StickyNoteActions;
	}

	let { view, actions }: Props = $props();
</script>

<article
	data-note-id={view.note.id}
	class="sticky-note {view.note.color}"
	class:selected={view.selected}
	class:moving={view.moving}
	style={`transform: translate(${view.position.x}px, ${view.position.y}px); width: ${view.position.width}px;`}
>
	<div class="note-topline">
		<button
			class="note-drag"
			aria-label="Move note"
			onpointerdown={(event) => actions.beginDrag(event, view.note)}
		>
			<span></span><span></span><span></span>
		</button>
		<button
			class="delete-note"
			aria-label="Delete note"
			title="Delete note"
			onpointerdown={(event) => event.stopPropagation()}
			onclick={() => actions.delete(view.note.id)}
		>
			<Icon name="trash" size={14} />
		</button>
	</div>
	<textarea
		value={view.note.text}
		aria-label="Note text"
		placeholder="Type a thought…"
		oninput={(event) => actions.changeText(view.note, event.currentTarget.value)}
		onfocus={() => actions.select(view.note.id)}></textarea>
</article>

<style>
	button {
		border: 0;
		background: none;
	}

	.sticky-note {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 3;
		display: flex;
		height: var(--note-height);
		flex-direction: column;
		border: 1px solid rgba(61, 65, 56, 0.07);
		border-radius: 7px 7px 13px 7px;
		box-shadow:
			0 10px 22px rgba(56, 61, 51, 0.11),
			0 2px 5px rgba(56, 61, 51, 0.05);
		transition:
			box-shadow 140ms ease,
			filter 140ms ease;
		transform-origin: center;
	}

	.sticky-note.butter {
		background: var(--note-butter);
	}

	.sticky-note.blush {
		background: var(--note-blush);
	}

	.sticky-note.mint {
		background: var(--note-mint);
	}

	.sticky-note.lilac {
		background: var(--note-lilac);
	}

	.sticky-note.sky {
		background: var(--note-sky);
	}

	.sticky-note::after {
		position: absolute;
		right: 0;
		bottom: 0;
		width: 19px;
		height: 19px;
		border-radius: 11px 0 11px 0;
		background: linear-gradient(135deg, rgba(255, 255, 255, 0.05) 49%, rgba(62, 67, 56, 0.06) 50%);
		content: '';
		pointer-events: none;
	}

	.sticky-note:hover {
		box-shadow:
			0 14px 28px rgba(56, 61, 51, 0.14),
			0 2px 5px rgba(56, 61, 51, 0.06);
	}

	.sticky-note.selected {
		box-shadow:
			0 0 0 2px #5d6258,
			0 15px 29px rgba(56, 61, 51, 0.15);
	}

	.sticky-note.moving {
		z-index: 8;
		filter: saturate(1.04);
	}

	.note-topline {
		display: flex;
		height: 35px;
		flex: 0 0 35px;
		align-items: center;
		justify-content: space-between;
		padding: 5px 7px 0 9px;
	}

	.note-drag {
		display: flex;
		width: 38px;
		height: 28px;
		align-items: center;
		gap: 3px;
		border-radius: 5px;
		padding-left: 6px;
		cursor: grab;
		opacity: 0.44;
	}

	.note-drag:hover {
		background: rgba(46, 50, 43, 0.07);
		opacity: 0.8;
	}

	.note-drag:active {
		cursor: grabbing;
	}

	.note-drag span {
		width: 3px;
		height: 3px;
		border-radius: 50%;
		background: currentColor;
	}

	.delete-note {
		display: grid;
		width: 28px;
		height: 28px;
		place-items: center;
		border-radius: 6px;
		cursor: pointer;
		opacity: 0;
		transition: opacity 120ms ease;
	}

	.sticky-note:hover .delete-note,
	.sticky-note.selected .delete-note,
	.delete-note:focus-visible {
		opacity: 0.46;
	}

	.delete-note:hover {
		background: rgba(55, 32, 32, 0.08);
		color: #7d4545;
		opacity: 1 !important;
	}

	.sticky-note textarea {
		width: 100%;
		height: 101px;
		overflow-x: hidden;
		overflow-y: auto;
		resize: none;
		border: 0;
		outline: 0;
		background: transparent;
		padding: 6px 18px 15px;
		color: #30332d;
		font-size: 14px;
		font-weight: 540;
		line-height: 1.45;
		letter-spacing: -0.012em;
		scrollbar-color: transparent transparent;
		scrollbar-width: thin;
		user-select: text;
	}

	.sticky-note textarea::-webkit-scrollbar {
		width: 7px;
	}

	.sticky-note textarea::-webkit-scrollbar-track,
	.sticky-note textarea::-webkit-scrollbar-corner {
		background: transparent;
	}

	.sticky-note textarea::-webkit-scrollbar-thumb {
		border: 2px solid transparent;
		border-radius: 999px;
		background: transparent;
		background-clip: padding-box;
	}

	.sticky-note:hover textarea,
	.sticky-note textarea:focus {
		scrollbar-color: rgba(48, 51, 45, 0.28) transparent;
	}

	.sticky-note:hover textarea::-webkit-scrollbar-thumb,
	.sticky-note textarea:focus::-webkit-scrollbar-thumb {
		background-color: rgba(48, 51, 45, 0.28);
	}

	.sticky-note textarea::placeholder {
		color: rgba(48, 51, 45, 0.38);
	}
</style>
