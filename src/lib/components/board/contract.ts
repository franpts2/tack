import type { BoardSection, Note } from '$lib/board';
import type { NotePosition, Rectangle } from '$lib/board-layout';

export type CanvasInteractionKind = 'pan' | 'note' | 'section' | 'resize';

export interface BoardSectionView {
	section: BoardSection;
	position: Rectangle;
	noteCount: number;
	selected: boolean;
}

export interface StickyNoteView {
	note: Note;
	position: NotePosition;
	selected: boolean;
	moving: boolean;
}

export interface BoardSectionActions {
	select: (sectionId: string) => void;
	changeTitle: (section: BoardSection, title: string) => void;
	commitTitle: (section: BoardSection) => void;
	beginDrag: (event: PointerEvent, section: BoardSection) => void;
	beginResize: (event: PointerEvent, section: BoardSection) => void;
	toggleLayout: (section: BoardSection) => void;
	delete: (section: BoardSection) => void;
}

export interface StickyNoteActions {
	select: (noteId: string) => void;
	changeText: (note: Note, text: string) => void;
	beginDrag: (event: PointerEvent, note: Note) => void;
	delete: (noteId: string) => void;
}

export interface CanvasControlsActions {
	addNote: () => void | Promise<void>;
	addSection: () => void | Promise<void>;
	setZoom: (scale: number) => void;
	fitBoard: () => void;
}

export interface BoardCanvasActions {
	beginPan: (event: PointerEvent) => void;
	wheel: (event: WheelEvent) => void;
	section: BoardSectionActions;
	note: StickyNoteActions;
	controls: CanvasControlsActions;
}
