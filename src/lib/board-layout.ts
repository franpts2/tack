import type { Board, BoardSection, Note, Viewport } from './board';

export interface Point {
	x: number;
	y: number;
}

export interface Rectangle extends Point {
	width: number;
	height: number;
}

export interface NotePosition extends Point {
	width: number;
}

export interface BoardProjection {
	notePositions: Map<string, NotePosition>;
	notesBySection: Map<string, Note[]>;
}

export const boardGeometry = Object.freeze({
	note: Object.freeze({ width: 216, height: 150 }),
	stack: Object.freeze({ gap: 12, insetX: 14, contentOffsetY: 64, bottomPadding: 28 }),
	section: Object.freeze({ minWidth: 260, minHeight: 220 }),
	viewport: Object.freeze({
		minScale: 0.35,
		maxScale: 2,
		maxFitScale: 1.1,
		default: Object.freeze({ x: 160, y: 120, scale: 1 })
	})
});

export function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max);
}

export function createDefaultViewport(): Viewport {
	return { ...boardGeometry.viewport.default };
}

export function projectBoard(board: Board): BoardProjection {
	const sectionById = new Map(board.sections.map((section) => [section.id, section]));
	const notesBySection = new Map<string, Note[]>();
	const stackIndexByNoteId = new Map<string, number>();
	const notePositions = new Map<string, NotePosition>();

	for (const note of board.notes) {
		if (!note.sectionId) continue;
		const notes = notesBySection.get(note.sectionId) ?? [];
		stackIndexByNoteId.set(note.id, notes.length);
		notes.push(note);
		notesBySection.set(note.sectionId, notes);
	}

	for (const note of board.notes) {
		const section = note.sectionId ? sectionById.get(note.sectionId) : undefined;
		if (section?.layout === 'stack') {
			const index = stackIndexByNoteId.get(note.id) ?? 0;
			notePositions.set(note.id, {
				x: section.x + boardGeometry.stack.insetX,
				y:
					section.y +
					boardGeometry.stack.contentOffsetY +
					index * (boardGeometry.note.height + boardGeometry.stack.gap),
				width: section.width - boardGeometry.stack.insetX * 2
			});
			continue;
		}

		notePositions.set(note.id, {
			x: note.x,
			y: note.y,
			width: boardGeometry.note.width
		});
	}

	return { notePositions, notesBySection };
}

export function requiredStackHeight(noteCount: number): number {
	return (
		boardGeometry.stack.contentOffsetY +
		noteCount * (boardGeometry.note.height + boardGeometry.stack.gap) +
		boardGeometry.stack.bottomPadding
	);
}

export function ensureStackHeight(section: BoardSection, projection: BoardProjection): void {
	if (section.layout !== 'stack') return;
	section.height = Math.max(
		section.height,
		requiredStackHeight(projection.notesBySection.get(section.id)?.length ?? 0)
	);
}

export function toggleSectionLayout(board: Board, section: BoardSection): void {
	const projection = projectBoard(board);
	if (section.layout === 'stack') {
		for (const note of projection.notesBySection.get(section.id) ?? []) {
			const position = projection.notePositions.get(note.id);
			if (!position) continue;
			note.x = position.x;
			note.y = position.y;
		}
		section.layout = 'freeform';
		return;
	}

	section.layout = 'stack';
	ensureStackHeight(section, projection);
}

export function deleteSection(board: Board, section: BoardSection): void {
	const projection = projectBoard(board);
	for (const note of projection.notesBySection.get(section.id) ?? []) {
		const position = projection.notePositions.get(note.id);
		if (!position) continue;
		note.x = position.x;
		note.y = position.y;
		note.sectionId = undefined;
	}

	const index = board.sections.findIndex((candidate) => candidate.id === section.id);
	if (index !== -1) board.sections.splice(index, 1);
}

export function reorderStackNote(
	board: Board,
	note: Note,
	section: BoardSection,
	worldY: number
): void {
	const notes = projectBoard(board).notesBySection.get(section.id) ?? [];
	const currentIndex = notes.findIndex((candidate) => candidate.id === note.id);
	const targetIndex = clamp(
		Math.floor(
			(worldY - section.y - boardGeometry.stack.contentOffsetY + boardGeometry.note.height / 2) /
				(boardGeometry.note.height + boardGeometry.stack.gap)
		),
		0,
		notes.length - 1
	);
	if (currentIndex < 0 || currentIndex === targetIndex) return;

	const targetId = notes[targetIndex].id;
	const globalIndex = board.notes.findIndex((candidate) => candidate.id === note.id);
	const [movedNote] = board.notes.splice(globalIndex, 1);
	const targetGlobalIndex = board.notes.findIndex((candidate) => candidate.id === targetId);
	board.notes.splice(
		currentIndex < targetIndex ? targetGlobalIndex + 1 : targetGlobalIndex,
		0,
		movedNote
	);
}

export function fitViewport(board: Board, bounds: { width: number; height: number }): Viewport {
	const projection = projectBoard(board);
	const items: Rectangle[] = [
		...board.sections,
		...board.notes.map((note) => ({
			...(projection.notePositions.get(note.id) ?? {
				x: note.x,
				y: note.y,
				width: boardGeometry.note.width
			}),
			height: boardGeometry.note.height
		}))
	];
	if (items.length === 0) return createDefaultViewport();

	const minX = Math.min(...items.map((item) => item.x));
	const minY = Math.min(...items.map((item) => item.y));
	const maxX = Math.max(...items.map((item) => item.x + item.width));
	const maxY = Math.max(...items.map((item) => item.y + item.height));
	const padding = bounds.width < 720 ? 56 : 120;
	const scale = clamp(
		Math.min(
			(bounds.width - padding * 2) / (maxX - minX),
			(bounds.height - padding * 2) / (maxY - minY)
		),
		boardGeometry.viewport.minScale,
		boardGeometry.viewport.maxFitScale
	);

	return {
		scale,
		x: bounds.width / 2 - ((minX + maxX) / 2) * scale,
		y: bounds.height / 2 - ((minY + maxY) / 2) * scale
	};
}
