<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import {
		boardGeometry,
		clamp,
		createDefaultViewport,
		deleteSection as deleteBoardSection,
		ensureStackHeight,
		fitViewport,
		projectBoard,
		reorderStackNote,
		requiredStackHeight,
		toggleSectionLayout as toggleBoardSectionLayout,
		type Point
	} from '$lib/board-layout';
	import BoardCanvas from '$lib/components/board/BoardCanvas.svelte';
	import type { BoardCanvasActions } from '$lib/components/board/contract';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import BoardsSidebar from '$lib/components/workspace/BoardsSidebar.svelte';
	import WorkspaceTopbar from '$lib/components/workspace/WorkspaceTopbar.svelte';
	import { glide, springs, springTo, VelocityTracker } from '$lib/motion';
	import { NOTE_COLORS, type Board, type BoardSection, type Note, type Viewport } from '$lib/board';
	import { saveWorkspaceRequest } from '$lib/client/workspace-api';
	import { WorkspaceSync, type WorkspaceSyncState } from '$lib/client/workspace-sync';
	import { workspacePolicy } from '$lib/workspace-policy';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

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
				notes: Array<{ index: number; x: number; y: number }>;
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

	// These are intentionally local, mutable copies of the server-loaded workspace.
	// svelte-ignore state_referenced_locally
	let boards = $state(data.workspace.boards);
	// svelte-ignore state_referenced_locally
	let activeBoardId = $state(data.workspace.activeBoardId);
	let canvasElement = $state() as HTMLElement;
	let boardTitleInput = $state() as HTMLInputElement;
	let interaction = $state<Interaction>();
	let selectedNoteId = $state<string>();
	let selectedSectionId = $state<string>();
	let sidebarOpen = $state(false);
	let sidebarCollapsed = $state(false);
	let cameraMoving = $state(false);
	let syncState = $state<WorkspaceSyncState>('saved');
	let syncMessage = $state('');
	let boardPendingDelete = $state<Board>();
	let cameraTimer: ReturnType<typeof setTimeout> | undefined;
	let allowPageExit = false;
	let accountChannel: BroadcastChannel | undefined;

	// The camera is either being dragged or animating, never both. Holding the
	// cancel handle is what makes a gliding canvas grabbable: the next
	// pointerdown stops the animation dead and takes over from wherever it is.
	let stopCamera: (() => void) | undefined;
	const panVelocityX = new VelocityTracker();
	const panVelocityY = new VelocityTracker();

	let activeBoard = $derived(boards.find((board) => board.id === activeBoardId) ?? boards[0]);
	let boardProjection = $derived(projectBoard(activeBoard));
	let displayViewport = $derived({
		x: clampViewportOffset(activeBoard.viewport.x),
		y: clampViewportOffset(activeBoard.viewport.y),
		scale: clamp(
			activeBoard.viewport.scale,
			workspacePolicy.viewport.minScale,
			workspacePolicy.viewport.maxScale
		)
	});
	const workspaceSync = new WorkspaceSync({
		initialRevision: untrack(() => data.workspaceRevision),
		getWorkspace: () => ({
			version: 1,
			activeBoardId,
			boards: $state.snapshot(boards)
		}),
		save: (workspace, revision) => saveWorkspaceRequest(data.userId, workspace, revision),
		onStatusChange: (status) => {
			syncState = status.state;
			syncMessage = status.message;
		},
		onRevisionChange: (workspaceRevision) => {
			accountChannel?.postMessage({ userId: data.userId, workspaceRevision });
		}
	});

	onMount(() => {
		const channel = new BroadcastChannel('tack-account');
		accountChannel = channel;
		channel.onmessage = (event) => {
			if (event.data?.userId !== data.userId) {
				if (syncState === 'saved') reloadWorkspace();
				else workspaceSync.notifyAccountChanged();
				return;
			}
			workspaceSync.notifyRemoteRevision(event.data?.workspaceRevision);
		};
		channel.postMessage({ userId: data.userId });

		const handleOnline = () => {
			if (syncState === 'error') retryWorkspaceSave();
		};
		const handleVisibilityChange = () => {
			if (document.visibilityState === 'hidden') workspaceSync.flush();
		};
		const handleBeforeUnload = (event: BeforeUnloadEvent) => {
			if (allowPageExit || syncState === 'saved') return;
			event.preventDefault();
		};
		window.addEventListener('online', handleOnline);
		window.addEventListener('beforeunload', handleBeforeUnload);
		document.addEventListener('visibilitychange', handleVisibilityChange);
		return () => {
			channel.close();
			accountChannel = undefined;
			workspaceSync.dispose();
			stopCamera?.();
			stopCamera = undefined;
			clearTimeout(cameraTimer);
			window.removeEventListener('online', handleOnline);
			window.removeEventListener('beforeunload', handleBeforeUnload);
			document.removeEventListener('visibilitychange', handleVisibilityChange);
		};
	});

	function reloadWorkspace() {
		allowPageExit = true;
		location.reload();
	}

	function retryWorkspaceSave() {
		if (syncState !== 'saving') workspaceSync.retry();
	}

	function markWorkspaceDirty() {
		workspaceSync.markDirty();
	}

	function clampCoordinate(value: number) {
		return clamp(
			value,
			-workspacePolicy.coordinate.maxAbsoluteValue,
			workspacePolicy.coordinate.maxAbsoluteValue
		);
	}

	function clampViewportOffset(value: number) {
		return clamp(
			value,
			-workspacePolicy.viewport.maxAbsoluteOffset,
			workspacePolicy.viewport.maxAbsoluteOffset
		);
	}

	function displaySection(section: BoardSection) {
		return {
			x: clampCoordinate(section.x),
			y: clampCoordinate(section.y),
			width: clamp(section.width, 1, workspacePolicy.section.maxDimension),
			height: clamp(section.height, 1, workspacePolicy.section.maxDimension)
		};
	}

	function snapViewport(board: Board = activeBoard) {
		const density = window.devicePixelRatio || 1;
		board.viewport.x = clampViewportOffset(Math.round(board.viewport.x * density) / density);
		board.viewport.y = clampViewportOffset(Math.round(board.viewport.y * density) / density);
	}

	function markCameraMoving() {
		const board = activeBoard;
		cameraMoving = true;
		clearTimeout(cameraTimer);
		cameraTimer = setTimeout(() => {
			snapViewport(board);
			markWorkspaceDirty();
			cameraMoving = false;
		}, 120);
	}

	/** Stop any camera animation and commit where it got to. */
	function cancelCameraAnimation() {
		if (!stopCamera) return;
		stopCamera();
		stopCamera = undefined;
		cameraMoving = false;
		snapViewport();
		markWorkspaceDirty();
	}

	function finishCameraAnimation(board: Board) {
		stopCamera = undefined;
		cameraMoving = false;
		snapViewport(board);
		markWorkspaceDirty();
	}

	/**
	 * Continue a pan at the exact speed the pointer left, then decelerate.
	 *
	 * The two axes glide as independent springs. A single decay applied to the
	 * 2D distance desynchronises the moment the horizontal and vertical
	 * velocities differ, which is most of the time, and the canvas visibly
	 * curves as it settles.
	 */
	function glideCamera(velocityX: number, velocityY: number) {
		const board = activeBoard;
		cameraMoving = true;
		clearTimeout(cameraTimer);

		let remaining = 2;
		const settle = () => {
			remaining -= 1;
			if (remaining === 0) finishCameraAnimation(board);
		};

		const cancelX = glide({
			from: board.viewport.x,
			velocity: velocityX,
			onUpdate: (value) => (board.viewport.x = clampViewportOffset(value)),
			onComplete: settle
		});
		const cancelY = glide({
			from: board.viewport.y,
			velocity: velocityY,
			onUpdate: (value) => (board.viewport.y = clampViewportOffset(value)),
			onComplete: settle
		});

		stopCamera = () => {
			cancelX();
			cancelY();
		};
	}

	/**
	 * Spring the zoom while holding one screen point still.
	 *
	 * Only the scale is animated; x and y are re-derived from it every frame.
	 * Interpolating all three independently lets the anchor drift, and the
	 * board appears to slide sideways while it zooms.
	 */
	function zoomAround(targetScale: number, anchorX: number, anchorY: number) {
		const board = activeBoard;
		const base = displayViewport;
		const worldX = (anchorX - base.x) / base.scale;
		const worldY = (anchorY - base.y) / base.scale;

		cancelCameraAnimation();
		cameraMoving = true;
		clearTimeout(cameraTimer);

		stopCamera = springTo({
			from: base.scale,
			to: targetScale,
			config: springs.move,
			onUpdate: (scale) => {
				board.viewport.scale = scale;
				board.viewport.x = clampViewportOffset(anchorX - worldX * scale);
				board.viewport.y = clampViewportOffset(anchorY - worldY * scale);
			},
			onComplete: () => finishCameraAnimation(board)
		});
	}

	/** Spring the whole camera to a new position and scale. */
	function animateCameraTo(target: Viewport) {
		const board = activeBoard;
		const from = displayViewport;

		cancelCameraAnimation();
		cameraMoving = true;
		clearTimeout(cameraTimer);

		stopCamera = springTo({
			from: 0,
			to: 1,
			config: springs.move,
			onUpdate: (progress) => {
				board.viewport.x = clampViewportOffset(from.x + (target.x - from.x) * progress);
				board.viewport.y = clampViewportOffset(from.y + (target.y - from.y) * progress);
				board.viewport.scale = from.scale + (target.scale - from.scale) * progress;
			},
			onComplete: () => finishCameraAnimation(board)
		});
	}

	function pointToWorld(clientX: number, clientY: number) {
		const bounds = canvasElement.getBoundingClientRect();
		return {
			x: (clientX - bounds.left - displayViewport.x) / displayViewport.scale,
			y: (clientY - bounds.top - displayViewport.y) / displayViewport.scale
		};
	}

	function sectionForNote(note: Note) {
		return activeBoard.sections.find((section) => section.id === note.sectionId);
	}

	function stackNotes(sectionId: string) {
		return boardProjection.notesBySection.get(sectionId) ?? [];
	}

	function notePosition(note: Note) {
		return (
			boardProjection.notePositions.get(note.id) ?? {
				x: note.x,
				y: note.y,
				width: boardGeometry.note.width
			}
		);
	}

	function selectBoard(boardId: string) {
		const changed = boardId !== activeBoardId;
		// Never let one board's momentum keep writing to the viewport after
		// the user has moved to another one.
		stopCamera?.();
		stopCamera = undefined;
		clearTimeout(cameraTimer);
		cameraMoving = false;
		activeBoardId = boardId;
		selectedNoteId = undefined;
		selectedSectionId = undefined;
		interaction = undefined;
		sidebarOpen = false;
		if (changed) markWorkspaceDirty();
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
			accent: NOTE_COLORS[boards.length % NOTE_COLORS.length],
			viewport: createDefaultViewport(),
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
		const title = activeBoard.title.trim() || 'Untitled board';
		if (title !== activeBoard.title) {
			activeBoard.title = title;
			markWorkspaceDirty();
		}
	}

	function deleteBoard(board: Board) {
		if (board.protected || boards.length === 1) return;
		boardPendingDelete = board;
	}

	function confirmDeleteBoard() {
		const board = boardPendingDelete;
		boardPendingDelete = undefined;
		if (!board) return;

		const index = boards.findIndex((candidate) => candidate.id === board.id);
		if (index === -1) return;

		boards.splice(index, 1);
		if (board.id === activeBoardId) selectBoard(boards[Math.min(index, boards.length - 1)].id);
		else markWorkspaceDirty();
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
			color: NOTE_COLORS[activeBoard.notes.length % NOTE_COLORS.length],
			x: clampCoordinate(
				selectedSection ? selectedSection.x + 24 : center.x - boardGeometry.note.width / 2
			),
			y: clampCoordinate(
				selectedSection ? selectedSection.y + 90 : center.y - boardGeometry.note.height / 2
			),
			sectionId: selectedSection?.id
		};

		activeBoard.notes.push(note);
		if (selectedSection) ensureStackHeight(selectedSection, projectBoard(activeBoard));
		markWorkspaceDirty();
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
			x: clampCoordinate(center.x - 270),
			y: clampCoordinate(center.y - 180),
			width: 540,
			height: 360
		};

		activeBoard.sections.push(section);
		markWorkspaceDirty();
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
		if (index !== -1) {
			activeBoard.notes.splice(index, 1);
			markWorkspaceDirty();
		}
		if (selectedNoteId === noteId) selectedNoteId = undefined;
	}

	function finishSectionTitle(section: BoardSection) {
		const title = section.title.trim() || 'Untitled section';
		if (title !== section.title) {
			section.title = title;
			markWorkspaceDirty();
		}
	}

	function deleteSection(section: BoardSection) {
		deleteBoardSection(activeBoard, section);
		markWorkspaceDirty();
		if (selectedSectionId === section.id) selectedSectionId = undefined;
	}

	function beginPan(event: PointerEvent) {
		if (event.button !== 0 && event.button !== 1) return;
		if ((event.target as Element).closest('button, input, textarea')) return;

		event.preventDefault();
		// Grabbing a canvas that is still gliding must redirect it, not queue
		// behind it. Stop the animation and start from where it actually is.
		cancelCameraAnimation();
		selectedNoteId = undefined;
		selectedSectionId = undefined;
		panVelocityX.reset();
		panVelocityY.reset();
		panVelocityX.sample(event.clientX);
		panVelocityY.sample(event.clientY);
		interaction = {
			kind: 'pan',
			pointerId: event.pointerId,
			startClientX: event.clientX,
			startClientY: event.clientY,
			startViewportX: displayViewport.x,
			startViewportY: displayViewport.y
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
			notes: activeBoard.notes.flatMap((note, index) =>
				note.sectionId === section.id && section.layout === 'freeform'
					? [{ index, x: note.x, y: note.y }]
					: []
			)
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

	function moveNote(interactionState: Extract<Interaction, { kind: 'note' }>, point: Point) {
		const note = activeBoard.notes.find((candidate) => candidate.id === interactionState.noteId);
		if (!note) return;

		if (interactionState.stackSectionId) {
			const section = activeBoard.sections.find(
				(candidate) => candidate.id === interactionState.stackSectionId
			);
			if (!section) return;
			const sectionBounds = displaySection(section);

			const outsideSection =
				point.x < sectionBounds.x - 32 ||
				point.x > sectionBounds.x + sectionBounds.width + 32 ||
				point.y < sectionBounds.y - 32 ||
				point.y > sectionBounds.y + sectionBounds.height + 32;

			if (!outsideSection) {
				reorderStackNote(activeBoard, note, section, point.y);
				return;
			}

			note.sectionId = undefined;
			note.x = clampCoordinate(point.x - boardGeometry.note.width / 2);
			note.y = clampCoordinate(point.y - 24);
			interactionState.stackSectionId = undefined;
			interactionState.startWorldX = point.x;
			interactionState.startWorldY = point.y;
			interactionState.startNoteX = note.x;
			interactionState.startNoteY = note.y;
			return;
		}

		note.x = clampCoordinate(
			interactionState.startNoteX + (point.x - interactionState.startWorldX)
		);
		note.y = clampCoordinate(
			interactionState.startNoteY + (point.y - interactionState.startWorldY)
		);
	}

	function handlePointerMove(event: PointerEvent) {
		if (!interaction || event.pointerId !== interaction.pointerId) return;

		if (interaction.kind === 'pan') {
			markCameraMoving();
			panVelocityX.sample(event.clientX);
			panVelocityY.sample(event.clientY);
			activeBoard.viewport.x = clampViewportOffset(
				interaction.startViewportX + event.clientX - interaction.startClientX
			);
			activeBoard.viewport.y = clampViewportOffset(
				interaction.startViewportY + event.clientY - interaction.startClientY
			);
			markWorkspaceDirty();
			return;
		}

		const point = pointToWorld(event.clientX, event.clientY);

		if (interaction.kind === 'note') {
			moveNote(interaction, point);
			markWorkspaceDirty();
			return;
		}

		const sectionInteraction = interaction;
		const section = activeBoard.sections.find(
			(candidate) => candidate.id === sectionInteraction.sectionId
		);
		if (!section) return;

		if (interaction.kind === 'section') {
			section.x = clampCoordinate(interaction.startSectionX + point.x - interaction.startWorldX);
			section.y = clampCoordinate(interaction.startSectionY + point.y - interaction.startWorldY);
			const deltaX = section.x - interaction.startSectionX;
			const deltaY = section.y - interaction.startSectionY;
			for (const initialNote of interaction.notes) {
				const note = activeBoard.notes[initialNote.index];
				if (note) {
					note.x = clampCoordinate(initialNote.x + deltaX);
					note.y = clampCoordinate(initialNote.y + deltaY);
				}
			}
			markWorkspaceDirty();
			return;
		}

		section.width = clamp(
			interaction.startWidth + point.x - interaction.startWorldX,
			boardGeometry.section.minWidth,
			workspacePolicy.section.maxDimension
		);
		section.height = clamp(
			Math.max(
				section.layout === 'stack' ? requiredStackHeight(stackNotes(section.id).length) : 0,
				interaction.startHeight + point.y - interaction.startWorldY
			),
			boardGeometry.section.minHeight,
			workspacePolicy.section.maxDimension
		);
		markWorkspaceDirty();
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
				const centerY = position.y + boardGeometry.note.height / 2;
				const containingSection = [...activeBoard.sections].reverse().find((section) => {
					const sectionBounds = displaySection(section);
					return (
						centerX > sectionBounds.x &&
						centerX < sectionBounds.x + sectionBounds.width &&
						centerY > sectionBounds.y &&
						centerY < sectionBounds.y + sectionBounds.height
					);
				});
				const sectionChanged = note.sectionId !== containingSection?.id;
				note.sectionId = containingSection?.id;
				if (containingSection) ensureStackHeight(containingSection, projectBoard(activeBoard));
				if (sectionChanged) markWorkspaceDirty();
			}
		}

		interaction = undefined;
		if (!finishedPan) return;

		clearTimeout(cameraTimer);

		// Below this the pointer was placed, not thrown, and momentum would
		// read as the canvas drifting away on its own.
		const velocityX = panVelocityX.velocity();
		const velocityY = panVelocityY.velocity();
		if (Math.hypot(velocityX, velocityY) > 120) {
			glideCamera(velocityX, velocityY);
			return;
		}

		snapViewport();
		markWorkspaceDirty();
		cameraMoving = false;
	}

	function handleWheel(event: WheelEvent) {
		const viewport = activeBoard.viewport;
		const baseViewport = displayViewport;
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
		cancelCameraAnimation();
		markCameraMoving();

		if (event.ctrlKey || event.metaKey) {
			const bounds = canvasElement.getBoundingClientRect();
			const pointerX = event.clientX - bounds.left;
			const pointerY = event.clientY - bounds.top;
			const worldX = (pointerX - baseViewport.x) / baseViewport.scale;
			const worldY = (pointerY - baseViewport.y) / baseViewport.scale;
			const nextScale = clamp(
				baseViewport.scale * Math.exp(-event.deltaY * 0.008),
				boardGeometry.viewport.minScale,
				boardGeometry.viewport.maxScale
			);
			viewport.x = clampViewportOffset(pointerX - worldX * nextScale);
			viewport.y = clampViewportOffset(pointerY - worldY * nextScale);
			viewport.scale = nextScale;
			markWorkspaceDirty();
			return;
		}

		viewport.x = clampViewportOffset(baseViewport.x - event.deltaX);
		viewport.y = clampViewportOffset(baseViewport.y - event.deltaY);
		markWorkspaceDirty();
	}

	function setZoom(nextScale: number) {
		const bounds = canvasElement.getBoundingClientRect();
		const target = clamp(
			nextScale,
			boardGeometry.viewport.minScale,
			boardGeometry.viewport.maxScale
		);
		// Zoom around the middle of the viewport: whatever you were looking at
		// stays where it was instead of sliding off to a corner.
		zoomAround(target, bounds.width / 2, bounds.height / 2);
	}

	function fitBoard() {
		const bounds = canvasElement.getBoundingClientRect();
		animateCameraTo(fitViewport(activeBoard, bounds));
	}

	function toggleSectionLayout(section: BoardSection) {
		toggleBoardSectionLayout(activeBoard, section);
		markWorkspaceDirty();
	}

	function handleKeydown(event: KeyboardEvent) {
		const target = event.target;
		const isEditing = target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement;
		if (isEditing) return;
		// While a modal is asking a question, canvas shortcuts must not fire
		// behind it — Backspace in particular would silently delete a note.
		if (boardPendingDelete) return;
		const hasModifier = event.altKey || event.ctrlKey || event.metaKey;

		if (!hasModifier && (event.key === 'Backspace' || event.key === 'Delete') && selectedNoteId) {
			event.preventDefault();
			deleteNote(selectedNoteId);
		} else if (event.key === 'Escape') {
			selectedNoteId = undefined;
			selectedSectionId = undefined;
		} else if (!hasModifier && event.key === '0') {
			event.preventDefault();
			fitBoard();
		} else if (!hasModifier && (event.key === '=' || event.key === '+')) {
			event.preventDefault();
			setZoom(displayViewport.scale + 0.1);
		} else if (!hasModifier && event.key === '-') {
			event.preventDefault();
			setZoom(displayViewport.scale - 0.1);
		}
	}

	let sectionViews = $derived(
		activeBoard.sections.map((section) => ({
			section,
			position: displaySection(section),
			noteCount: stackNotes(section.id).length,
			selected: section.id === selectedSectionId
		}))
	);
	let noteViews = $derived(
		activeBoard.notes.map((note) => ({
			note,
			position: notePosition(note),
			selected: note.id === selectedNoteId,
			moving: interaction?.kind === 'note' && interaction.noteId === note.id
		}))
	);

	const canvasActions: BoardCanvasActions = {
		beginPan,
		wheel: handleWheel,
		section: {
			select: (sectionId) => {
				selectedSectionId = sectionId;
				selectedNoteId = undefined;
			},
			changeTitle: (section, title) => {
				section.title = title;
				markWorkspaceDirty();
			},
			commitTitle: finishSectionTitle,
			beginDrag: beginSectionDrag,
			beginResize: beginSectionResize,
			toggleLayout: toggleSectionLayout,
			delete: deleteSection
		},
		note: {
			select: (noteId) => {
				selectedNoteId = noteId;
				selectedSectionId = undefined;
			},
			changeText: (note, text) => {
				note.text = text;
				markWorkspaceDirty();
			},
			beginDrag: beginNoteDrag,
			delete: deleteNote
		},
		controls: {
			addNote,
			addSection,
			setZoom,
			fitBoard
		}
	};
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

<div class="flex h-dvh overflow-hidden bg-canvas">
	<BoardsSidebar
		{boards}
		{activeBoardId}
		username={data.username}
		open={sidebarOpen}
		collapsed={sidebarCollapsed}
		onClose={() => (sidebarOpen = false)}
		onCollapse={() => (sidebarCollapsed = true)}
		onCreate={addBoard}
		onSelect={selectBoard}
		onEdit={editBoard}
		onDelete={deleteBoard}
	/>

	<section class="flex min-w-0 flex-1 flex-col">
		<WorkspaceTopbar
			bind:titleInput={boardTitleInput}
			title={activeBoard.title}
			{sidebarCollapsed}
			{syncState}
			{syncMessage}
			onOpenSidebar={openSidebar}
			onTitleInput={(title) => {
				activeBoard.title = title;
				markWorkspaceDirty();
			}}
			onTitleCommit={finishBoardTitle}
			onAddNote={addNote}
			onRetrySave={retryWorkspaceSave}
			onReloadWorkspace={reloadWorkspace}
		/>

		<BoardCanvas
			bind:canvasElement
			title={activeBoard.title}
			viewport={displayViewport}
			noteHeight={boardGeometry.note.height}
			{cameraMoving}
			interactionKind={interaction?.kind}
			sections={sectionViews}
			notes={noteViews}
			actions={canvasActions}
		/>
	</section>
</div>

<ConfirmDialog
	open={Boolean(boardPendingDelete)}
	title="Delete this board?"
	body={boardPendingDelete
		? `“${boardPendingDelete.title}” and all of its notes and sections will be removed. This cannot be undone.`
		: ''}
	confirmLabel="Delete board"
	onConfirm={confirmDeleteBoard}
	onCancel={() => (boardPendingDelete = undefined)}
/>
