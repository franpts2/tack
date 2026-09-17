<script lang="ts">
	import Icon from '../Icon.svelte';
	import type { BoardSectionActions, BoardSectionView } from './contract';

	interface Props {
		view: BoardSectionView;
		actions: BoardSectionActions;
	}

	let { view, actions }: Props = $props();
</script>

<section
	data-section-id={view.section.id}
	class:selected={view.selected}
	class:stack-section={view.section.layout === 'stack'}
	class="board-section"
	style={`transform: translate(${view.position.x}px, ${view.position.y}px); width: ${view.position.width}px; height: ${view.position.height}px;`}
>
	<header class="section-header">
		<div class="section-identity">
			<button
				class="section-drag"
				aria-label={`Move ${view.section.title} section`}
				title="Move section"
				onpointerdown={(event) => actions.beginDrag(event, view.section)}
			>
				<span class="section-grip"><i></i><i></i><i></i></span>
			</button>
			<input
				class="section-title"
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
			<small>{view.noteCount}</small>
		</div>
		<div class="section-actions">
			<button
				class="layout-toggle"
				aria-label={`${view.section.layout} layout. Switch ${view.section.title} to ${view.section.layout === 'stack' ? 'freeform' : 'stack'} layout`}
				title={`Switch to ${view.section.layout === 'stack' ? 'freeform' : 'stack'}`}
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
				class="delete-section"
				aria-label={`Delete ${view.section.title} section`}
				title="Delete section and keep its notes"
				onpointerdown={(event) => event.stopPropagation()}
				onclick={() => actions.delete(view.section)}
			>
				<Icon name="trash" size={14} />
			</button>
		</div>
	</header>

	<button
		class="resize-handle"
		aria-label={`Resize ${view.section.title} section`}
		onpointerdown={(event) => actions.beginResize(event, view.section)}
	>
		<span></span><span></span><span></span>
	</button>
</section>

<style>
	button {
		border: 0;
		background: none;
	}

	.board-section {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 1;
		border: 1px solid rgba(93, 101, 86, 0.19);
		border-radius: 19px;
		background: rgba(255, 255, 255, 0.42);
		box-shadow: 0 5px 18px rgba(53, 59, 47, 0.025);
	}

	.board-section.stack-section {
		background: rgba(255, 255, 255, 0.56);
	}

	.board-section.selected {
		border-color: #858c7d;
		box-shadow: 0 0 0 2px rgba(133, 140, 125, 0.08);
	}

	.section-header {
		display: flex;
		height: 54px;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 8px 10px 8px 12px;
	}

	.section-identity,
	.section-actions {
		display: flex;
		align-items: center;
	}

	.section-identity {
		min-width: 0;
		flex: 1;
		gap: 5px;
	}

	.section-actions {
		flex: 0 0 auto;
		gap: 4px;
	}

	.section-drag {
		display: grid;
		width: 28px;
		height: 30px;
		flex: 0 0 28px;
		place-items: center;
		border-radius: 8px;
		cursor: grab;
	}

	.section-drag:active {
		cursor: grabbing;
	}

	.section-title {
		min-width: 40px;
		width: 100%;
		border: 0;
		border-bottom: 1px solid transparent;
		outline: 0;
		background: transparent;
		color: #252722;
		font-size: 13px;
		font-weight: 670;
		letter-spacing: -0.015em;
		transition: border-color 120ms ease;
	}

	.section-title:hover,
	.section-title:focus {
		border-color: #bfc3ba;
	}

	.section-identity small {
		display: grid;
		min-width: 20px;
		height: 20px;
		place-items: center;
		border-radius: 7px;
		background: rgba(68, 74, 63, 0.07);
		color: #777d72;
		font-size: 9px;
		font-weight: 700;
	}

	.section-grip {
		display: flex;
		gap: 2px;
	}

	.section-grip i {
		width: 2px;
		height: 11px;
		border-radius: 1px;
		background: #b6bab2;
	}

	.layout-toggle {
		display: flex;
		min-height: 28px;
		align-items: center;
		gap: 5px;
		border: 1px solid rgba(83, 90, 77, 0.1);
		border-radius: 8px;
		background: rgba(255, 255, 255, 0.62);
		padding: 5px 7px;
		color: #767c71;
		font-size: 9px;
		font-weight: 650;
		text-transform: capitalize;
		cursor: pointer;
	}

	.layout-toggle:hover {
		border-color: rgba(83, 90, 77, 0.22);
		color: #363a33;
	}

	.delete-section {
		display: grid;
		width: 28px;
		height: 28px;
		place-items: center;
		border-radius: 8px;
		color: #777d72;
		cursor: pointer;
		opacity: 0.58;
	}

	.delete-section:hover,
	.delete-section:focus-visible {
		background: rgba(125, 69, 69, 0.08);
		color: #914d4d;
		opacity: 1;
	}

	.resize-handle {
		position: absolute;
		right: 6px;
		bottom: 6px;
		display: grid;
		width: 30px;
		height: 30px;
		grid-template-columns: repeat(3, 2px);
		align-content: end;
		justify-content: end;
		gap: 2px;
		padding: 5px;
		cursor: nwse-resize;
		opacity: 0.45;
	}

	.resize-handle span {
		width: 2px;
		border-radius: 1px;
		background: #656b61;
	}

	.resize-handle span:nth-child(1) {
		height: 4px;
	}

	.resize-handle span:nth-child(2) {
		height: 7px;
	}

	.resize-handle span:nth-child(3) {
		height: 10px;
	}
</style>
