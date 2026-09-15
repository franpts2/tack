<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount, tick } from 'svelte';
	import Icon from '$lib/components/Icon.svelte';
	import {
		type Board,
		type BoardSection,
		type Note,
		type NoteColor,
		type WorkspaceState
	} from '$lib/board';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const NOTE_WIDTH = 216;
	const NOTE_HEIGHT = 150;
	const STACK_GAP = 12;
	const SECTION_HEADER_HEIGHT = 64;
	const MIN_SCALE = 0.35;
	const MAX_SCALE = 2;
	const noteColors: NoteColor[] = ['butter', 'blush', 'mint', 'lilac', 'sky'];

	type Interaction =
		| {
				kind: 'pan';
				pointerId: number;
				startClientX: number;
				startClientY: number;
				startViewportX: number;
				startViewportY: number;
		  }
		| {
				kind: 'note';
				pointerId: number;
				noteId: string;
				startWorldX: number;
				startWorldY: number;
				startNoteX: number;
				startNoteY: number;
				stackSectionId?: string;
		  }
		| {
				kind: 'section';
				pointerId: number;
				sectionId: string;
				startWorldX: number;
				startWorldY: number;
				startSectionX: number;
				startSectionY: number;
				notes: Array<{ id: string; x: number; y: number }>;
		  }
		| {
				kind: 'resize';
				pointerId: number;
				sectionId: string;
				startWorldX: number;
				startWorldY: number;
				startWidth: number;
				startHeight: number;
		  };
	type SyncState = 'saved' | 'pending' | 'saving' | 'error' | 'conflict';

	const syncCopy: Record<SyncState, { label: string; title: string }> = {
		saved: { label: 'Saved', title: 'All changes are saved' },
		pending: { label: 'Unsaved', title: 'Changes are waiting to save' },
		saving: { label: 'Saving', title: 'Saving changes' },
		error: { label: 'Save paused', title: 'Changes could not be saved' },
		conflict: { label: 'Reload needed', title: 'This workspace changed elsewhere' }
	};

	// These are intentionally local, mutable copies of the server-loaded workspace.
	// svelte-ignore state_referenced_locally
	let boards = $state(data.workspace.boards);
	// svelte-ignore state_referenced_locally
	let activeBoardId = $state(data.workspace.activeBoardId);
	let canvasElement: HTMLElement;
	let boardTitleInput: HTMLInputElement;
	let interaction = $state<Interaction>();
	let selectedNoteId = $state<string>();
	let selectedSectionId = $state<string>();
	let sidebarOpen = $state(false);
	let sidebarCollapsed = $state(false);
	let cameraMoving = $state(false);
	let syncState = $state<SyncState>('saved');
	let syncMessage = $state('');
	let autosaveReady = false;
	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	let cameraTimer: ReturnType<typeof setTimeout> | undefined;
	let saveChain = Promise.resolve();
	let latestWorkspace: WorkspaceState | undefined;
	let workspaceVersion = 0;
	let syncBlocked = false;
	let allowPageExit = false;
	let accountChannel: BroadcastChannel | undefined;
	// svelte-ignore state_referenced_locally
	let workspaceRevision = data.workspaceRevision;

	let activeBoard = $derived(boards.find((board) => board.id === activeBoardId) ?? boards[0]);
	let zoomLabel = $derived(`${Math.round(activeBoard.viewport.scale * 100)}%`);

	onMount(() => {
		const channel = new BroadcastChannel('tack-account');
		accountChannel = channel;
		channel.onmessage = (event) => {
			if (event.data?.userId !== data.userId) {
				reloadWorkspace();
				return;
			}
			if (
				Number.isInteger(event.data?.workspaceRevision) &&
				event.data.workspaceRevision > workspaceRevision
			) {
				showSyncConflict('A newer version was saved in another tab.');
			}
		};
		channel.postMessage({ userId: data.userId });

		const handleOnline = () => {
			if (syncState === 'error') retryWorkspaceSave();
		};
		const handleBeforeUnload = (event: BeforeUnloadEvent) => {
			if (allowPageExit || syncState === 'saved') return;
			event.preventDefault();
		};
		window.addEventListener('online', handleOnline);
		window.addEventListener('beforeunload', handleBeforeUnload);
		return () => {
			channel.close();
			window.removeEventListener('online', handleOnline);
			window.removeEventListener('beforeunload', handleBeforeUnload);
		};
	});

	function showSyncConflict(message: string) {
		syncBlocked = true;
		clearTimeout(saveTimer);
		syncState = 'conflict';
		syncMessage = message;
	}

	function reloadWorkspace() {
		allowPageExit = true;
		location.reload();
	}

	async function saveWorkspaceSnapshot(workspace: WorkspaceState, version: number) {
		if (syncBlocked) return;
		syncState = 'saving';

		try {
			const response = await fetch('/api/workspace', {
				method: 'PUT',
				headers: {
					'content-type': 'application/json',
					'x-tack-user': data.userId
				},
				body: JSON.stringify({ workspace, revision: workspaceRevision })
			});
			if (response.status === 409) {
				const reason = await response.text();
				showSyncConflict(
					reason === 'Account changed'
						? 'Your signed-in account changed in another tab.'
						: 'A newer version was saved in another tab.'
				);
				return;
			}
			if (!response.ok) throw new Error(`Workspace save failed with ${response.status}`);
			const result: unknown = await response.json();
			if (
				!result ||
				typeof result !== 'object' ||
				!Number.isInteger((result as { revision?: unknown }).revision)
			) {
				throw new Error('Workspace save returned an invalid revision');
			}
			workspaceRevision = (result as { revision: number }).revision;
			accountChannel?.postMessage({ userId: data.userId, workspaceRevision });
			syncMessage = '';
			syncState = version === workspaceVersion ? 'saved' : 'pending';
		} catch (error) {
			console.error(error);
			if (!syncBlocked) {
				syncState = 'error';
				syncMessage = 'Your changes are still here. Check your connection and try again.';
			}
		}
	}

	function queueWorkspaceSave(workspace: WorkspaceState, version: number) {
		saveChain = saveChain.then(() => saveWorkspaceSnapshot(workspace, version));
	}

	function retryWorkspaceSave() {
		if (!latestWorkspace || syncBlocked || syncState === 'saving') return;
		syncState = 'pending';
		syncMessage = '';
		queueWorkspaceSave(latestWorkspace, workspaceVersion);
	}

	$effect(() => {
		const workspace: WorkspaceState = {
			version: 1,
			activeBoardId,
			boards: $state.snapshot(boards)
		};
		latestWorkspace = workspace;

		if (!autosaveReady) {
			autosaveReady = true;
			return;
		}
		workspaceVersion += 1;
		if (syncBlocked) return;
		syncState = 'pending';
		syncMessage = '';

		clearTimeout(saveTimer);
		const version = workspaceVersion;
		saveTimer = setTimeout(() => queueWorkspaceSave(workspace, version), 450);
		return () => clearTimeout(saveTimer);
	});

	function clamp(value: number, min: number, max: number) {
		return Math.min(Math.max(value, min), max);
	}

	function snapViewport() {
		const density = window.devicePixelRatio || 1;
		activeBoard.viewport.x = Math.round(activeBoard.viewport.x * density) / density;
		activeBoard.viewport.y = Math.round(activeBoard.viewport.y * density) / density;
	}

	function markCameraMoving() {
		cameraMoving = true;
		clearTimeout(cameraTimer);
		cameraTimer = setTimeout(() => {
			snapViewport();
			cameraMoving = false;
		}, 120);
	}

	function pointToWorld(clientX: number, clientY: number) {
		const bounds = canvasElement.getBoundingClientRect();
		return {
			x: (clientX - bounds.left - activeBoard.viewport.x) / activeBoard.viewport.scale,
			y: (clientY - bounds.top - activeBoard.viewport.y) / activeBoard.viewport.scale
		};
	}

	function sectionForNote(note: Note) {
		return activeBoard.sections.find((section) => section.id === note.sectionId);
	}

	function stackNotes(sectionId: string) {
		return activeBoard.notes.filter((note) => note.sectionId === sectionId);
	}

	function notePosition(note: Note) {
		const section = sectionForNote(note);

		if (section?.layout === 'stack') {
			const index = stackNotes(section.id).findIndex((candidate) => candidate.id === note.id);
			return {
				x: section.x + 14,
				y: section.y + SECTION_HEADER_HEIGHT + index * (NOTE_HEIGHT + STACK_GAP),
				width: section.width - 28
			};
		}

		return { x: note.x, y: note.y, width: NOTE_WIDTH };
	}

	function selectBoard(boardId: string) {
		activeBoardId = boardId;
		selectedNoteId = undefined;
		selectedSectionId = undefined;
		interaction = undefined;
		sidebarOpen = false;
	}

	function openSidebar() {
		sidebarCollapsed = false;
		if (window.matchMedia('(max-width: 820px)').matches) sidebarOpen = true;
	}

	function addBoard() {
		const boardNumber = boards.length + 1;
		const board: Board = {
			id: crypto.randomUUID(),
			title: `Untitled board ${boardNumber}`,
			accent: noteColors[boards.length % noteColors.length],
			viewport: { x: 160, y: 120, scale: 1 },
			sections: [],
			notes: []
		};

		boards.push(board);
		selectBoard(board.id);
	}

	async function editBoard(boardId: string) {
		selectBoard(boardId);
		await tick();
		boardTitleInput.focus();
		boardTitleInput.select();
	}

	function finishBoardTitle() {
		activeBoard.title = activeBoard.title.trim() || 'Untitled board';
	}

	function deleteBoard(board: Board) {
		if (board.protected || boards.length === 1) return;
		if (!confirm(`Delete "${board.title}" and all of its notes and sections?`)) return;

		const index = boards.findIndex((candidate) => candidate.id === board.id);
		boards.splice(index, 1);
		if (board.id === activeBoardId) selectBoard(boards[Math.min(index, boards.length - 1)].id);
	}

	async function addNote() {
		const bounds = canvasElement.getBoundingClientRect();
		const center = pointToWorld(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
		const selectedSection = activeBoard.sections.find(
			(section) => section.id === selectedSectionId
		);
		const note: Note = {
			id: crypto.randomUUID(),
			text: '',
			color: noteColors[activeBoard.notes.length % noteColors.length],
			x: selectedSection ? selectedSection.x + 24 : center.x - NOTE_WIDTH / 2,
			y: selectedSection ? selectedSection.y + 90 : center.y - NOTE_HEIGHT / 2,
			sectionId: selectedSection?.id
		};

		activeBoard.notes.push(note);
		selectedNoteId = note.id;
		selectedSectionId = undefined;
		await tick();
		document.querySelector<HTMLTextAreaElement>(`[data-note-id="${note.id}"] textarea`)?.focus();
	}

	async function addSection() {
		const bounds = canvasElement.getBoundingClientRect();
		const center = pointToWorld(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
		const section: BoardSection = {
			id: crypto.randomUUID(),
			title: 'New section',
			layout: 'freeform',
			x: center.x - 270,
			y: center.y - 180,
			width: 540,
			height: 360
		};

		activeBoard.sections.push(section);
		selectedSectionId = section.id;
		selectedNoteId = undefined;
		await tick();
		const title = document.querySelector<HTMLInputElement>(
			`[data-section-id="${section.id}"] .section-title`
		);
		title?.focus();
		title?.select();
	}

	function deleteNote(noteId: string) {
		const index = activeBoard.notes.findIndex((note) => note.id === noteId);
		if (index !== -1) activeBoard.notes.splice(index, 1);
		if (selectedNoteId === noteId) selectedNoteId = undefined;
	}

	function finishSectionTitle(section: BoardSection) {
		section.title = section.title.trim() || 'Untitled section';
	}

	function deleteSection(section: BoardSection) {
		const notes = activeBoard.notes
			.filter((note) => note.sectionId === section.id)
			.map((note) => ({ note, position: notePosition(note) }));

		for (const { note, position } of notes) {
			note.x = position.x;
			note.y = position.y;
			note.sectionId = undefined;
		}

		const index = activeBoard.sections.findIndex((candidate) => candidate.id === section.id);
		if (index !== -1) activeBoard.sections.splice(index, 1);
		if (selectedSectionId === section.id) selectedSectionId = undefined;
	}

	function beginPan(event: PointerEvent) {
		if (event.button !== 0 && event.button !== 1) return;
		if ((event.target as Element).closest('button, input, textarea')) return;

		event.preventDefault();
		selectedNoteId = undefined;
		selectedSectionId = undefined;
		interaction = {
			kind: 'pan',
			pointerId: event.pointerId,
			startClientX: event.clientX,
			startClientY: event.clientY,
			startViewportX: activeBoard.viewport.x,
			startViewportY: activeBoard.viewport.y
		};
	}

	function beginNoteDrag(event: PointerEvent, note: Note) {
		if (event.button !== 0) return;
		event.stopPropagation();
		event.preventDefault();

		const point = pointToWorld(event.clientX, event.clientY);
		const position = notePosition(note);
		const section = sectionForNote(note);
		selectedNoteId = note.id;
		selectedSectionId = undefined;
		interaction = {
			kind: 'note',
			pointerId: event.pointerId,
			noteId: note.id,
			startWorldX: point.x,
			startWorldY: point.y,
			startNoteX: position.x,
			startNoteY: position.y,
			stackSectionId: section?.layout === 'stack' ? section.id : undefined
		};
	}

	function beginSectionDrag(event: PointerEvent, section: BoardSection) {
		if (event.button !== 0) return;
		event.stopPropagation();
		event.preventDefault();

		const point = pointToWorld(event.clientX, event.clientY);
		interaction = {
			kind: 'section',
			pointerId: event.pointerId,
			sectionId: section.id,
			startWorldX: point.x,
			startWorldY: point.y,
			startSectionX: section.x,
			startSectionY: section.y,
			notes: activeBoard.notes
				.filter((note) => note.sectionId === section.id && section.layout === 'freeform')
				.map((note) => ({ id: note.id, x: note.x, y: note.y }))
		};
		selectedSectionId = section.id;
		selectedNoteId = undefined;
	}

	function beginSectionResize(event: PointerEvent, section: BoardSection) {
		if (event.button !== 0) return;
		event.stopPropagation();
		event.preventDefault();

		const point = pointToWorld(event.clientX, event.clientY);
		interaction = {
			kind: 'resize',
			pointerId: event.pointerId,
			sectionId: section.id,
			startWorldX: point.x,
			startWorldY: point.y,
			startWidth: section.width,
			startHeight: section.height
		};
		selectedSectionId = section.id;
		selectedNoteId = undefined;
	}

	function reorderStackNote(note: Note, section: BoardSection, worldY: number) {
		const notes = stackNotes(section.id);
		const currentIndex = notes.findIndex((candidate) => candidate.id === note.id);
		const targetIndex = clamp(
			Math.floor(
				(worldY - section.y - SECTION_HEADER_HEIGHT + NOTE_HEIGHT / 2) / (NOTE_HEIGHT + STACK_GAP)
			),
			0,
			notes.length - 1
		);

		if (currentIndex === targetIndex) return;

		const targetId = notes[targetIndex].id;
		const globalIndex = activeBoard.notes.findIndex((candidate) => candidate.id === note.id);
		const [movedNote] = activeBoard.notes.splice(globalIndex, 1);
		const targetGlobalIndex = activeBoard.notes.findIndex((candidate) => candidate.id === targetId);
		activeBoard.notes.splice(
			currentIndex < targetIndex ? targetGlobalIndex + 1 : targetGlobalIndex,
			0,
			movedNote
		);
	}

	function moveNote(interactionState: Extract<Interaction, { kind: 'note' }>, point: Point) {
		const note = activeBoard.notes.find((candidate) => candidate.id === interactionState.noteId);
		if (!note) return;

		if (interactionState.stackSectionId) {
			const section = activeBoard.sections.find(
				(candidate) => candidate.id === interactionState.stackSectionId
			);
			if (!section) return;

			const outsideSection =
				point.x < section.x - 32 ||
				point.x > section.x + section.width + 32 ||
				point.y < section.y - 32 ||
				point.y > section.y + section.height + 32;

			if (!outsideSection) {
				reorderStackNote(note, section, point.y);
				return;
			}

			note.sectionId = undefined;
			note.x = point.x - NOTE_WIDTH / 2;
			note.y = point.y - 24;
			interactionState.stackSectionId = undefined;
			interactionState.startWorldX = point.x;
			interactionState.startWorldY = point.y;
			interactionState.startNoteX = note.x;
			interactionState.startNoteY = note.y;
			return;
		}

		note.x = interactionState.startNoteX + (point.x - interactionState.startWorldX);
		note.y = interactionState.startNoteY + (point.y - interactionState.startWorldY);
	}

	interface Point {
		x: number;
		y: number;
	}

	function handlePointerMove(event: PointerEvent) {
		if (!interaction || event.pointerId !== interaction.pointerId) return;

		if (interaction.kind === 'pan') {
			markCameraMoving();
			activeBoard.viewport.x =
				interaction.startViewportX + event.clientX - interaction.startClientX;
			activeBoard.viewport.y =
				interaction.startViewportY + event.clientY - interaction.startClientY;
			return;
		}

		const point = pointToWorld(event.clientX, event.clientY);

		if (interaction.kind === 'note') {
			moveNote(interaction, point);
			return;
		}

		const sectionInteraction = interaction;
		const section = activeBoard.sections.find(
			(candidate) => candidate.id === sectionInteraction.sectionId
		);
		if (!section) return;

		if (interaction.kind === 'section') {
			const deltaX = point.x - interaction.startWorldX;
			const deltaY = point.y - interaction.startWorldY;
			section.x = interaction.startSectionX + deltaX;
			section.y = interaction.startSectionY + deltaY;
			for (const initialNote of interaction.notes) {
				const note = activeBoard.notes.find((candidate) => candidate.id === initialNote.id);
				if (note) {
					note.x = initialNote.x + deltaX;
					note.y = initialNote.y + deltaY;
				}
			}
			return;
		}

		section.width = Math.max(260, interaction.startWidth + point.x - interaction.startWorldX);
		section.height = Math.max(220, interaction.startHeight + point.y - interaction.startWorldY);
	}

	function finishInteraction(event: PointerEvent) {
		if (!interaction || event.pointerId !== interaction.pointerId) return;
		const finishedPan = interaction.kind === 'pan';

		if (interaction.kind === 'note' && !interaction.stackSectionId) {
			const noteInteraction = interaction;
			const note = activeBoard.notes.find((candidate) => candidate.id === noteInteraction.noteId);
			if (note) {
				const position = notePosition(note);
				const centerX = position.x + position.width / 2;
				const centerY = position.y + NOTE_HEIGHT / 2;
				const containingSection = [...activeBoard.sections]
					.reverse()
					.find(
						(section) =>
							centerX > section.x &&
							centerX < section.x + section.width &&
							centerY > section.y &&
							centerY < section.y + section.height
					);
				note.sectionId = containingSection?.id;
			}
		}

		interaction = undefined;
		if (finishedPan) {
			clearTimeout(cameraTimer);
			snapViewport();
			cameraMoving = false;
		}
	}

	function handleWheel(event: WheelEvent) {
		const viewport = activeBoard.viewport;
		const textarea = event.target instanceof HTMLTextAreaElement ? event.target : undefined;
		const maxScroll = textarea ? textarea.scrollHeight - textarea.clientHeight : 0;
		const canScrollTextarea =
			!event.ctrlKey &&
			!event.metaKey &&
			textarea &&
			((event.deltaY < 0 && textarea.scrollTop > 0) ||
				(event.deltaY > 0 && textarea.scrollTop < maxScroll - 1));

		if (canScrollTextarea) return;
		event.preventDefault();
		markCameraMoving();

		if (event.ctrlKey || event.metaKey) {
			const bounds = canvasElement.getBoundingClientRect();
			const pointerX = event.clientX - bounds.left;
			const pointerY = event.clientY - bounds.top;
			const worldX = (pointerX - viewport.x) / viewport.scale;
			const worldY = (pointerY - viewport.y) / viewport.scale;
			const nextScale = clamp(
				viewport.scale * Math.exp(-event.deltaY * 0.008),
				MIN_SCALE,
				MAX_SCALE
			);
			viewport.x = pointerX - worldX * nextScale;
			viewport.y = pointerY - worldY * nextScale;
			viewport.scale = nextScale;
			return;
		}

		viewport.x -= event.deltaX;
		viewport.y -= event.deltaY;
	}

	function setZoom(nextScale: number) {
		const bounds = canvasElement.getBoundingClientRect();
		const viewport = activeBoard.viewport;
		const centerX = bounds.width / 2;
		const centerY = bounds.height / 2;
		const worldX = (centerX - viewport.x) / viewport.scale;
		const worldY = (centerY - viewport.y) / viewport.scale;
		viewport.scale = clamp(nextScale, MIN_SCALE, MAX_SCALE);
		viewport.x = centerX - worldX * viewport.scale;
		viewport.y = centerY - worldY * viewport.scale;
		snapViewport();
	}

	function fitBoard() {
		const items = [
			...activeBoard.sections.map((section) => ({
				x: section.x,
				y: section.y,
				width: section.width,
				height: section.height
			})),
			...activeBoard.notes.map((note) => ({ ...notePosition(note), height: NOTE_HEIGHT }))
		];
		if (items.length === 0) {
			activeBoard.viewport = { x: 160, y: 120, scale: 1 };
			return;
		}

		const minX = Math.min(...items.map((item) => item.x));
		const minY = Math.min(...items.map((item) => item.y));
		const maxX = Math.max(...items.map((item) => item.x + item.width));
		const maxY = Math.max(...items.map((item) => item.y + item.height));
		const bounds = canvasElement.getBoundingClientRect();
		const padding = bounds.width < 720 ? 56 : 120;
		const scale = clamp(
			Math.min(
				(bounds.width - padding * 2) / (maxX - minX),
				(bounds.height - padding * 2) / (maxY - minY)
			),
			MIN_SCALE,
			1.1
		);

		activeBoard.viewport.scale = scale;
		activeBoard.viewport.x = bounds.width / 2 - ((minX + maxX) / 2) * scale;
		activeBoard.viewport.y = bounds.height / 2 - ((minY + maxY) / 2) * scale;
		snapViewport();
	}

	function toggleSectionLayout(event: MouseEvent, section: BoardSection) {
		event.stopPropagation();

		if (section.layout === 'stack') {
			stackNotes(section.id).forEach((note, index) => {
				note.x = section.x + 18;
				note.y = section.y + SECTION_HEADER_HEIGHT + index * (NOTE_HEIGHT + STACK_GAP);
			});
			section.layout = 'freeform';
			return;
		}

		section.layout = 'stack';
		const contentHeight =
			SECTION_HEADER_HEIGHT + stackNotes(section.id).length * (NOTE_HEIGHT + STACK_GAP) + 28;
		section.height = Math.max(section.height, contentHeight);
	}

	function handleKeydown(event: KeyboardEvent) {
		const target = event.target;
		const isEditing = target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement;
		if (isEditing) return;

		if ((event.key === 'Backspace' || event.key === 'Delete') && selectedNoteId) {
			event.preventDefault();
			deleteNote(selectedNoteId);
		} else if (event.key === 'Escape') {
			selectedNoteId = undefined;
			selectedSectionId = undefined;
		} else if (event.key === '0') {
			fitBoard();
		} else if (event.key === '=' || event.key === '+') {
			setZoom(activeBoard.viewport.scale + 0.1);
		} else if (event.key === '-') {
			setZoom(activeBoard.viewport.scale - 0.1);
		}
	}
</script>

<svelte:head>
	<title>{activeBoard.title} · Tack</title>
	<meta
		name="description"
		content="Tack is a calm spatial board for arranging notes and shaping ideas."
	/>
</svelte:head>

<svelte:window
	onpointermove={handlePointerMove}
	onpointerup={finishInteraction}
	onpointercancel={finishInteraction}
	onkeydown={handleKeydown}
/>

<div class:sidebar-open={sidebarOpen} class:sidebar-collapsed={sidebarCollapsed} class="app-shell">
	<button class="sidebar-scrim" aria-label="Close boards" onclick={() => (sidebarOpen = false)}
	></button>

	<aside class="sidebar" aria-label="Boards sidebar">
		<div class="brand-row">
			<a class="brand" href={resolve('/')} aria-label="Tack home">
				<span class="brand-mark"><span></span></span>
				<span>Tack</span>
			</a>
			<button
				class="desktop-collapse"
				aria-label="Collapse boards sidebar"
				title="Collapse sidebar"
				onclick={() => (sidebarCollapsed = true)}
			>
				<Icon name="panel-left" size={16} />
			</button>
			<button class="mobile-close" aria-label="Close boards" onclick={() => (sidebarOpen = false)}>
				<Icon name="close" size={17} />
			</button>
		</div>

		<div class="workspace-card">
			<div class="avatar">{data.username.slice(0, 2).toUpperCase()}</div>
			<div>
				<strong>My workspace</strong>
				<span>@{data.username}</span>
			</div>
		</div>

		<div class="board-heading">
			<span>Boards</span>
			<button aria-label="Create board" title="Create board" onclick={addBoard}>
				<Icon name="add" size={16} />
			</button>
		</div>

		<nav class="board-list" aria-label="Your boards">
			{#each boards as board (board.id)}
				<div class:active={board.id === activeBoardId} class="board-list-item">
					<button
						class="board-select"
						aria-current={board.id === activeBoardId ? 'page' : undefined}
						onclick={() => selectBoard(board.id)}
					>
						<span class="board-swatch {board.accent}">
							<Icon name="board" size={16} strokeWidth={1.7} />
						</span>
						<span class="board-copy">
							<strong>{board.title}</strong>
							<small>{board.notes.length} {board.notes.length === 1 ? 'note' : 'notes'}</small>
						</span>
					</button>
					<div class="board-actions">
						<button
							aria-label={`Edit ${board.title}`}
							title="Edit board"
							onclick={() => editBoard(board.id)}
						>
							<Icon name="edit" size={14} />
						</button>
						<button
							aria-label={`Delete ${board.title}`}
							title={board.protected
								? 'This recovered board is protected'
								: boards.length === 1
									? 'At least one board is required'
									: 'Delete board'}
							disabled={board.protected || boards.length === 1}
							onclick={() => deleteBoard(board)}
						>
							<Icon name="trash" size={14} />
						</button>
					</div>
				</div>
			{/each}
		</nav>

		<div class="sidebar-foot">
			<div class="privacy-dot"></div>
			<div class="privacy-copy">
				<strong>{data.username}</strong>
				<span>This workspace is private</span>
			</div>
			<form method="POST" action="/logout">
				<button type="submit">Log out</button>
			</form>
		</div>
	</aside>

	<section class="workspace">
		<header class="topbar">
			<div class="title-group">
				<button class="menu-button" aria-label="Open boards" onclick={openSidebar}>
					<Icon name="menu" />
				</button>
				<div>
					<span class="eyebrow">Board</span>
					<h1>
						<input
							bind:this={boardTitleInput}
							bind:value={activeBoard.title}
							aria-label="Board title"
							spellcheck="false"
							onblur={finishBoardTitle}
							onkeydown={(event) => {
								if (event.key === 'Enter') event.currentTarget.blur();
							}}
						/>
						<span class="title-edit-icon"><Icon name="edit" size={12} /></span>
					</h1>
				</div>
			</div>

			<div class="topbar-actions">
				<div class="session-status {syncState}" role="status" title={syncCopy[syncState].title}>
					<span></span>
					{syncCopy[syncState].label}
				</div>
				<button class="add-note-button" aria-label="Add note" onclick={addNote}>
					<Icon name="add" size={17} />
					<span>Add note</span>
				</button>
			</div>
		</header>

		{#if syncState === 'error' || syncState === 'conflict'}
			<div class="sync-alert {syncState}" role="alert">
				<span class="sync-alert-mark"></span>
				<p>
					<strong>{syncState === 'conflict' ? 'Workspace changed' : 'Changes not saved'}</strong>
					<span>{syncMessage}</span>
				</p>
				<button onclick={syncState === 'conflict' ? reloadWorkspace : retryWorkspaceSave}>
					{syncState === 'conflict' ? 'Reload workspace' : 'Try again'}
				</button>
			</div>
		{/if}

		<main
			bind:this={canvasElement}
			class:panning={interaction?.kind === 'pan'}
			class:dragging={interaction?.kind === 'note' || interaction?.kind === 'section'}
			class:camera-moving={cameraMoving}
			class="canvas"
			style={`--grid-size: ${24 * activeBoard.viewport.scale}px; --grid-x: ${activeBoard.viewport.x}px; --grid-y: ${activeBoard.viewport.y}px;`}
			aria-label={`${activeBoard.title} canvas`}
			onpointerdown={beginPan}
			onwheel={handleWheel}
		>
			<div
				class="world"
				style={`transform: translate(${activeBoard.viewport.x}px, ${activeBoard.viewport.y}px) scale(${activeBoard.viewport.scale});`}
			>
				{#each activeBoard.sections as section (section.id)}
					<section
						data-section-id={section.id}
						class:selected={section.id === selectedSectionId}
						class:stack-section={section.layout === 'stack'}
						class="board-section"
						style={`transform: translate(${section.x}px, ${section.y}px); width: ${section.width}px; height: ${section.height}px;`}
					>
						<header class="section-header">
							<div class="section-identity">
								<button
									class="section-drag"
									aria-label={`Move ${section.title} section`}
									title="Move section"
									onpointerdown={(event) => beginSectionDrag(event, section)}
								>
									<span class="section-grip"><i></i><i></i><i></i></span>
								</button>
								<input
									class="section-title"
									bind:value={section.title}
									aria-label="Section title"
									spellcheck="false"
									onfocus={() => {
										selectedSectionId = section.id;
										selectedNoteId = undefined;
									}}
									onblur={() => finishSectionTitle(section)}
									onkeydown={(event) => {
										if (event.key === 'Enter') event.currentTarget.blur();
									}}
								/>
								<small>{stackNotes(section.id).length}</small>
							</div>
							<div class="section-actions">
								<button
									class="layout-toggle"
									aria-label={`${section.layout} layout. Switch ${section.title} to ${section.layout === 'stack' ? 'freeform' : 'stack'} layout`}
									title={`Switch to ${section.layout === 'stack' ? 'freeform' : 'stack'}`}
									onpointerdown={(event) => event.stopPropagation()}
									onclick={(event) => toggleSectionLayout(event, section)}
								>
									<Icon name={section.layout === 'stack' ? 'stack' : 'freeform'} size={15} />
									<span>{section.layout}</span>
								</button>
								<button
									class="delete-section"
									aria-label={`Delete ${section.title} section`}
									title="Delete section and keep its notes"
									onpointerdown={(event) => event.stopPropagation()}
									onclick={() => deleteSection(section)}
								>
									<Icon name="trash" size={14} />
								</button>
							</div>
						</header>

						<button
							class="resize-handle"
							aria-label={`Resize ${section.title} section`}
							onpointerdown={(event) => beginSectionResize(event, section)}
						>
							<span></span><span></span><span></span>
						</button>
					</section>
				{/each}

				{#each activeBoard.notes as note (note.id)}
					{@const position = notePosition(note)}
					<article
						data-note-id={note.id}
						class="sticky-note {note.color}"
						class:selected={note.id === selectedNoteId}
						class:moving={interaction?.kind === 'note' && interaction.noteId === note.id}
						style={`transform: translate(${position.x}px, ${position.y}px); width: ${position.width}px;`}
					>
						<div class="note-topline">
							<button
								class="note-drag"
								aria-label="Move note"
								onpointerdown={(event) => beginNoteDrag(event, note)}
							>
								<span></span><span></span><span></span>
							</button>
							<button
								class="delete-note"
								aria-label="Delete note"
								title="Delete note"
								onpointerdown={(event) => event.stopPropagation()}
								onclick={() => deleteNote(note.id)}
							>
								<Icon name="trash" size={14} />
							</button>
						</div>
						<textarea
							bind:value={note.text}
							aria-label="Note text"
							placeholder="Type a thought…"
							onfocus={() => {
								selectedNoteId = note.id;
								selectedSectionId = undefined;
							}}></textarea>
					</article>
				{/each}
			</div>

			{#if activeBoard.sections.length === 0 && activeBoard.notes.length === 0}
				<div class="empty-state">
					<div class="empty-mark"><span></span></div>
					<h2>A blank bit of space</h2>
					<p>Start with one thought or give a group of ideas a home.</p>
					<div>
						<button onpointerdown={(event) => event.stopPropagation()} onclick={addNote}>
							<Icon name="note" size={16} /> Add note
						</button>
						<button onpointerdown={(event) => event.stopPropagation()} onclick={addSection}>
							<Icon name="freeform" size={16} /> Add section
						</button>
					</div>
				</div>
			{/if}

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
				<button aria-label="Add a note" title="Add note" onclick={addNote}>
					<Icon name="note" />
				</button>
				<button aria-label="Add a section" title="Add section" onclick={addSection}>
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
				<button
					aria-label="Zoom out"
					title="Zoom out"
					onclick={() => setZoom(activeBoard.viewport.scale - 0.1)}
				>
					<Icon name="zoom-out" size={16} />
				</button>
				<button class="zoom-label" aria-label={`${zoomLabel}. Fit board in view`} onclick={fitBoard}
					>{zoomLabel}</button
				>
				<button
					aria-label="Zoom in"
					title="Zoom in"
					onclick={() => setZoom(activeBoard.viewport.scale + 0.1)}
				>
					<Icon name="zoom-in" size={16} />
				</button>
				<button
					class="fit-button"
					aria-label="Fit board in view"
					title="Fit board"
					onclick={fitBoard}
				>
					<Icon name="fit" size={15} />
				</button>
			</div>
		</main>
	</section>
</div>

<style>
	:global(:root) {
		--line: #e5e8e1;
		--muted: #686e64;
		--panel: rgba(255, 255, 255, 0.92);
		--soft-shadow: 0 12px 32px rgba(45, 50, 39, 0.09);
	}

	button {
		border: 0;
		background: none;
	}

	.app-shell {
		display: flex;
		height: 100dvh;
		background: #f8f9f6;
	}

	.sidebar {
		position: relative;
		z-index: 30;
		display: flex;
		width: 236px;
		flex: 0 0 236px;
		flex-direction: column;
		border-right: 1px solid var(--line);
		background: #fbfcfa;
		padding: 20px 14px 14px;
		overflow: hidden;
		transition:
			width 180ms ease,
			flex-basis 180ms ease,
			padding 180ms ease,
			border-color 180ms ease;
	}

	.brand-row,
	.brand,
	.workspace-card,
	.board-heading,
	.board-select,
	.sidebar-foot,
	.title-group,
	.topbar-actions,
	.session-status,
	.add-note-button,
	.section-drag,
	.layout-toggle,
	.note-topline,
	.empty-state > div,
	.tool-palette,
	.canvas-hint,
	.zoom-controls {
		display: flex;
		align-items: center;
	}

	.brand-row {
		justify-content: space-between;
		padding: 0 8px;
	}

	.brand {
		gap: 9px;
		color: #21231f;
		font-size: 20px;
		font-weight: 700;
		letter-spacing: -0.04em;
		text-decoration: none;
	}

	.brand-mark {
		position: relative;
		display: grid;
		width: 27px;
		height: 27px;
		place-items: center;
		transform: rotate(-7deg);
		border: 1px solid #252722;
		border-radius: 9px 9px 11px 9px;
		background: #f7da75;
		box-shadow: 2px 2px 0 #252722;
	}

	.brand-mark span {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: #252722;
		box-shadow: 5px 5px 0 -1px #252722;
	}

	.mobile-close,
	.menu-button {
		display: none;
	}

	.desktop-collapse,
	.menu-button {
		width: 30px;
		height: 30px;
		place-items: center;
		border: 1px solid var(--line);
		border-radius: 8px;
		background: white;
		color: #62685f;
		cursor: pointer;
	}

	.desktop-collapse {
		display: grid;
		flex: 0 0 30px;
	}

	.desktop-collapse:hover,
	.menu-button:hover {
		border-color: #d9ddd4;
		background: #f0f2ed;
		color: #252722;
	}

	.workspace-card {
		gap: 10px;
		margin: 29px 4px 20px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: white;
		padding: 10px;
		box-shadow: 0 3px 12px rgba(40, 44, 36, 0.035);
	}

	.avatar {
		display: grid;
		width: 34px;
		height: 34px;
		flex: 0 0 34px;
		place-items: center;
		border-radius: 10px;
		background: #dfe9de;
		color: #3f5441;
		font-size: 11px;
		font-weight: 750;
	}

	.workspace-card div:last-child,
	.privacy-copy {
		display: flex;
		min-width: 0;
		flex-direction: column;
	}

	.workspace-card strong,
	.sidebar-foot strong {
		font-size: 12px;
		font-weight: 650;
	}

	.workspace-card span,
	.sidebar-foot span {
		margin-top: 2px;
		color: var(--muted);
		font-size: 10px;
	}

	.board-heading {
		justify-content: space-between;
		padding: 0 8px 7px 10px;
		color: #62685f;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.11em;
		text-transform: uppercase;
	}

	.board-heading button {
		display: grid;
	}

	.board-heading button,
	.mobile-close {
		width: 28px;
		height: 28px;
		place-items: center;
		border-radius: 8px;
		cursor: pointer;
	}

	.board-heading button:hover,
	.mobile-close:hover {
		background: #eef0eb;
		color: #252722;
	}

	.board-list {
		display: flex;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		gap: 3px;
		overflow: auto;
	}

	.board-list-item {
		position: relative;
		border-radius: 11px;
		transition: background 140ms ease;
	}

	.board-select {
		width: 100%;
		gap: 10px;
		border-radius: 11px;
		padding: 8px 60px 8px 8px;
		text-align: left;
		cursor: pointer;
	}

	.board-list-item:hover {
		background: #f0f2ed;
	}

	.board-list-item.active {
		background: #ebece7;
	}

	.board-actions {
		position: absolute;
		top: 50%;
		right: 5px;
		display: flex;
		gap: 1px;
		transform: translateY(-50%);
		opacity: 0;
		transition: opacity 120ms ease;
		pointer-events: none;
	}

	.board-list-item:hover .board-actions,
	.board-list-item:focus-within .board-actions,
	.board-list-item.active .board-actions {
		opacity: 1;
		pointer-events: auto;
	}

	.board-actions button {
		display: grid;
		width: 25px;
		height: 28px;
		place-items: center;
		border-radius: 7px;
		color: #686e64;
		cursor: pointer;
	}

	.board-actions button:hover {
		background: rgba(255, 255, 255, 0.72);
		color: #282b26;
	}

	.board-actions button:last-child:hover {
		color: #914d4d;
	}

	.board-actions button:disabled {
		cursor: not-allowed;
		opacity: 0.35;
	}

	.board-swatch {
		display: grid;
		width: 34px;
		height: 34px;
		flex: 0 0 34px;
		place-items: center;
		border: 1px solid rgba(52, 56, 48, 0.09);
		border-radius: 9px;
		color: rgba(38, 42, 34, 0.65);
	}

	.board-swatch.butter,
	.sticky-note.butter {
		background: #ffefaa;
	}

	.board-swatch.blush,
	.sticky-note.blush {
		background: #ffd9dc;
	}

	.board-swatch.mint,
	.sticky-note.mint {
		background: #d9eed8;
	}

	.board-swatch.lilac,
	.sticky-note.lilac {
		background: #e7dcf6;
	}

	.board-swatch.sky,
	.sticky-note.sky {
		background: #d9eafa;
	}

	.board-copy {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
	}

	.board-copy strong {
		overflow: hidden;
		font-size: 12px;
		font-weight: 620;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.board-copy small {
		margin-top: 3px;
		color: #62685f;
		font-size: 10px;
	}

	.sidebar-foot {
		gap: 10px;
		border-top: 1px solid var(--line);
		padding: 14px 9px 2px;
	}

	.sidebar-foot form {
		margin-left: auto;
	}

	.sidebar-foot button {
		border: 0;
		background: none;
		padding: 5px 0 5px 5px;
		color: var(--muted);
		font-size: 10px;
		cursor: pointer;
	}

	.sidebar-foot button:hover {
		color: var(--ink);
	}

	.privacy-dot {
		width: 9px;
		height: 9px;
		border: 2px solid white;
		border-radius: 50%;
		background: #78a57b;
		box-shadow: 0 0 0 1px #78a57b;
	}

	.workspace {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
	}

	.topbar {
		position: relative;
		z-index: 20;
		display: flex;
		height: 66px;
		flex: 0 0 66px;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid var(--line);
		background: rgba(251, 252, 250, 0.92);
		padding: 0 18px 0 24px;
		backdrop-filter: blur(16px);
	}

	.title-group {
		gap: 11px;
	}

	.eyebrow {
		display: block;
		margin-bottom: 1px;
		color: #686e64;
		font-size: 9px;
		font-weight: 700;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}

	h1 {
		display: flex;
		align-items: center;
		gap: 5px;
		margin: 0;
		font-size: 16px;
		font-weight: 650;
		letter-spacing: -0.025em;
	}

	h1 input {
		width: min(300px, 42vw);
		border: 0;
		border-bottom: 1px solid transparent;
		outline: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		letter-spacing: inherit;
		transition: border-color 120ms ease;
	}

	.title-edit-icon {
		display: flex;
		color: #969b92;
		opacity: 0;
		transition: opacity 120ms ease;
	}

	h1:hover input,
	h1 input:focus {
		border-color: #bfc3ba;
	}

	h1:hover .title-edit-icon,
	h1:focus-within .title-edit-icon {
		opacity: 1;
	}

	.topbar-actions {
		gap: 12px;
	}

	.session-status {
		gap: 7px;
		border: 1px solid #e1e4dd;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.7);
		padding: 5px 8px;
		color: #686e64;
		font-size: 10px;
		font-weight: 620;
	}

	.session-status > span {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: #78a57b;
	}

	.session-status.pending > span {
		background: #d69a45;
	}

	.session-status.saving > span {
		background: #7d92ad;
		animation: sync-pulse 900ms ease-in-out infinite alternate;
	}

	.session-status.error,
	.session-status.conflict {
		border-color: #e1c8a8;
		background: #fff9ee;
		color: #765a34;
	}

	.session-status.error > span,
	.session-status.conflict > span {
		background: #c7803f;
	}

	.sync-alert {
		display: flex;
		min-height: 46px;
		flex: 0 0 auto;
		align-items: center;
		gap: 10px;
		border-bottom: 1px solid #ead6b9;
		background: #fff9ed;
		padding: 8px 18px 8px 24px;
		color: #674f2e;
	}

	.sync-alert.conflict {
		border-color: #d9d1e7;
		background: #faf7ff;
		color: #554b67;
	}

	.sync-alert-mark {
		width: 8px;
		height: 8px;
		flex: 0 0 8px;
		border-radius: 50%;
		background: #c7803f;
		box-shadow: 0 0 0 4px rgba(199, 128, 63, 0.11);
	}

	.sync-alert.conflict .sync-alert-mark {
		background: #817097;
		box-shadow: 0 0 0 4px rgba(129, 112, 151, 0.11);
	}

	.sync-alert p {
		display: flex;
		min-width: 0;
		flex: 1;
		align-items: baseline;
		gap: 8px;
		margin: 0;
		font-size: 11px;
	}

	.sync-alert strong {
		font-weight: 720;
	}

	.sync-alert p span {
		color: #897353;
	}

	.sync-alert.conflict p span {
		color: #7b7188;
	}

	.sync-alert button {
		flex: 0 0 auto;
		border: 1px solid rgba(103, 79, 46, 0.18);
		border-radius: 8px;
		background: rgba(255, 255, 255, 0.72);
		padding: 6px 9px;
		color: inherit;
		font-size: 10px;
		font-weight: 680;
		cursor: pointer;
	}

	.sync-alert button:hover {
		background: white;
	}

	@keyframes sync-pulse {
		from {
			opacity: 0.4;
		}
		to {
			opacity: 1;
		}
	}

	.add-note-button {
		gap: 7px;
		border-radius: 10px;
		background: #282b26;
		padding: 9px 13px;
		color: white;
		font-size: 11px;
		font-weight: 650;
		cursor: pointer;
		box-shadow: 0 3px 8px rgba(35, 38, 32, 0.14);
		transition:
			transform 140ms ease,
			background 140ms ease;
	}

	.add-note-button:hover {
		transform: translateY(-1px);
		background: #151713;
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
		gap: 5px;
		min-height: 28px;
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

	.sticky-note {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 3;
		display: flex;
		height: 150px;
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
		height: 35px;
		flex: 0 0 35px;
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

	.empty-state {
		position: absolute;
		top: 50%;
		left: 50%;
		z-index: 5;
		width: min(360px, calc(100% - 40px));
		transform: translate(-50%, -54%);
		text-align: center;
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

	.sidebar-scrim {
		display: none;
	}

	@media (min-width: 821px) {
		.sidebar-collapsed .sidebar {
			visibility: hidden;
			width: 0;
			flex-basis: 0;
			border-color: transparent;
			padding-right: 0;
			padding-left: 0;
		}

		.sidebar-collapsed .menu-button {
			display: grid;
		}
	}

	@media (max-width: 820px) {
		.sidebar {
			position: fixed;
			top: 0;
			bottom: 0;
			left: 0;
			width: 248px;
			transform: translateX(-102%);
			box-shadow: 18px 0 50px rgba(42, 47, 38, 0.14);
			transition: transform 180ms ease;
		}

		.sidebar-open .sidebar {
			transform: translateX(0);
		}

		.sidebar-scrim {
			position: fixed;
			inset: 0;
			z-index: 25;
			display: block;
			background: rgba(37, 40, 34, 0.2);
			opacity: 0;
			pointer-events: none;
			transition: opacity 180ms ease;
			backdrop-filter: blur(1px);
		}

		.sidebar-open .sidebar-scrim {
			opacity: 1;
			pointer-events: auto;
		}

		.mobile-close,
		.menu-button {
			display: grid;
		}

		.desktop-collapse {
			display: none;
		}

		.menu-button {
			width: 34px;
			height: 34px;
			place-items: center;
			border: 1px solid var(--line);
			border-radius: 9px;
			background: white;
			cursor: pointer;
		}

		.topbar {
			padding-left: 12px;
		}
	}

	@media (max-width: 580px) {
		.topbar {
			height: 60px;
			flex-basis: 60px;
			padding-right: 10px;
		}

		.eyebrow,
		.canvas-hint {
			display: none;
		}

		.session-status {
			padding: 5px 7px;
			font-size: 9px;
		}

		.sync-alert {
			padding: 8px 10px 8px 14px;
		}

		.sync-alert p span {
			display: none;
		}

		h1,
		h1 input {
			max-width: 135px;
			overflow: hidden;
			font-size: 14px;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.add-note-button {
			width: 36px;
			height: 36px;
			justify-content: center;
			padding: 0;
		}

		.add-note-button span {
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

	@media (prefers-reduced-motion: reduce) {
		*,
		*::before,
		*::after {
			scroll-behavior: auto !important;
			transition-duration: 0.01ms !important;
		}

		.session-status.saving > span {
			animation: none;
		}
	}
</style>
