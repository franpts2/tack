export const NOTE_COLORS = ['butter', 'blush', 'mint', 'lilac', 'sky'] as const;
export const SECTION_LAYOUTS = ['freeform', 'stack'] as const;

export type NoteColor = (typeof NOTE_COLORS)[number];
export type SectionLayout = (typeof SECTION_LAYOUTS)[number];

export interface Viewport {
	x: number;
	y: number;
	scale: number;
}

export interface Note {
	id: string;
	text: string;
	color: NoteColor;
	x: number;
	y: number;
	sectionId?: string;
}

export interface BoardSection {
	id: string;
	title: string;
	layout: SectionLayout;
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface Board {
	id: string;
	title: string;
	accent: NoteColor;
	protected?: boolean;
	viewport: Viewport;
	sections: BoardSection[];
	notes: Note[];
}

export interface WorkspaceState {
	version: 1;
	activeBoardId: string;
	boards: Board[];
}

const noteColorValues = new Set<unknown>(NOTE_COLORS);
const sectionLayoutValues = new Set<unknown>(SECTION_LAYOUTS);

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object';
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function hasUniqueIds(items: Array<{ id: string }>): boolean {
	return new Set(items.map((item) => item.id)).size === items.length;
}

function isNote(value: unknown): value is Note {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.text === 'string' &&
		noteColorValues.has(value.color) &&
		isFiniteNumber(value.x) &&
		isFiniteNumber(value.y) &&
		(value.sectionId === undefined || typeof value.sectionId === 'string')
	);
}

function isSection(value: unknown): value is BoardSection {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.title === 'string' &&
		sectionLayoutValues.has(value.layout) &&
		isFiniteNumber(value.x) &&
		isFiniteNumber(value.y) &&
		isFiniteNumber(value.width) &&
		value.width > 0 &&
		isFiniteNumber(value.height) &&
		value.height > 0
	);
}

function isBoard(value: unknown): value is Board {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.title === 'string' &&
		noteColorValues.has(value.accent) &&
		(value.protected === undefined || typeof value.protected === 'boolean') &&
		isRecord(value.viewport) &&
		isFiniteNumber(value.viewport.x) &&
		isFiniteNumber(value.viewport.y) &&
		isFiniteNumber(value.viewport.scale) &&
		value.viewport.scale > 0 &&
		Array.isArray(value.sections) &&
		value.sections.every(isSection) &&
		Array.isArray(value.notes) &&
		value.notes.every(isNote)
	);
}

export function isPersistedWorkspaceState(value: unknown): value is WorkspaceState {
	return (
		isRecord(value) &&
		value.version === 1 &&
		typeof value.activeBoardId === 'string' &&
		Array.isArray(value.boards) &&
		value.boards.every(isBoard)
	);
}

export function isWorkspaceState(value: unknown): value is WorkspaceState {
	if (!isPersistedWorkspaceState(value) || !hasUniqueIds(value.boards)) return false;
	return value.boards.every((board) => {
		if (
			board.id.length === 0 ||
			board.sections.some((section) => section.id.length === 0) ||
			board.notes.some((note) => note.id.length === 0) ||
			!hasUniqueIds(board.sections) ||
			!hasUniqueIds(board.notes)
		) {
			return false;
		}
		const sectionIds = new Set(board.sections.map((section) => section.id));
		return board.notes.every(
			(note) => note.sectionId === undefined || sectionIds.has(note.sectionId)
		);
	});
}
