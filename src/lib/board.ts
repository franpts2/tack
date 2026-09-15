export type NoteColor = 'butter' | 'blush' | 'mint' | 'lilac' | 'sky';
export type SectionLayout = 'freeform' | 'stack';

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

const noteColorValues = new Set<unknown>(['butter', 'blush', 'mint', 'lilac', 'sky']);
const sectionLayoutValues = new Set<unknown>(['freeform', 'stack']);

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object';
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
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

export function isWorkspaceState(value: unknown): value is WorkspaceState {
	return (
		isRecord(value) &&
		value.version === 1 &&
		typeof value.activeBoardId === 'string' &&
		Array.isArray(value.boards) &&
		value.boards.every(isBoard)
	);
}

export const protectedBoardId = 'mr-division';

const mrDivision: Board = {
	id: protectedBoardId,
	title: 'mr division',
	accent: 'mint',
	protected: true,
	viewport: { x: -640.542, y: 228.314, scale: 1.17089 },
	sections: [
		{
			id: 'mr-to-do',
			title: 'TO DO',
			layout: 'freeform',
			x: 1139.03,
			y: -103.157,
			width: 540,
			height: 360
		},
		{
			id: 'mr-doing',
			title: 'doing',
			layout: 'freeform',
			x: 1700.86,
			y: -100.142,
			width: 540,
			height: 360
		},
		{
			id: 'mr-in-review',
			title: 'IN REVIEW',
			layout: 'freeform',
			x: 1144,
			y: 274.594,
			width: 540,
			height: 360
		},
		{
			id: 'mr-merged',
			title: 'MERGED!!!!',
			layout: 'freeform',
			x: 1708.32,
			y: 273.109,
			width: 540,
			height: 360
		}
	],
	notes: [
		{
			id: 'mr-6',
			text: 'MR6\nSearch-match navigation, reveal behavior, final live/resize/geometry polish',
			color: 'butter',
			x: 1416.72,
			y: 45.9883,
			sectionId: 'mr-to-do'
		},
		{
			id: 'mr-5',
			text: 'MR5\nTimeline overview, range selection, zoom/brush/reset controls',
			color: 'blush',
			x: 1159.55,
			y: 11.4219,
			sectionId: 'mr-to-do'
		},
		{
			id: 'mr-4',
			text: 'MR4\nHorizontal scrolling, wheel/touch/keyboard navigation, viewport state',
			color: 'mint',
			x: 1750.72,
			y: -26.6875,
			sectionId: 'mr-doing'
		},
		{
			id: 'mr-3',
			text: 'MR3\n25k-row virtualization, global geometry, efficient live updates',
			color: 'lilac',
			x: 1973.51,
			y: 9.77734,
			sectionId: 'mr-doing'
		},
		{
			id: 'mr-2',
			text: 'MR2\nFoundational rendering, labels, tooltips, short bars, empty states',
			color: 'sky',
			x: 1233.76,
			y: 370.043,
			sectionId: 'mr-in-review'
		},
		{
			id: 'mr-1',
			text: 'MR1\nAtomic cached instance refetch',
			color: 'butter',
			x: 1780.14,
			y: 362.09,
			sectionId: 'mr-merged'
		}
	]
};

const productDirection: Board = {
	id: 'product-direction',
	title: 'Product direction',
	accent: 'butter',
	viewport: { x: 64, y: 132, scale: 0.9 },
	sections: [
		{
			id: 'principles',
			title: 'What should feel true',
			layout: 'freeform',
			x: 40,
			y: 80,
			width: 660,
			height: 420
		},
		{
			id: 'next-up',
			title: 'Next up',
			layout: 'stack',
			x: 790,
			y: 32,
			width: 300,
			height: 590
		}
	],
	notes: [
		{
			id: 'note-light',
			text: 'A board should feel lighter than a document.',
			color: 'butter',
			x: 96,
			y: 160,
			sectionId: 'principles'
		},
		{
			id: 'note-space',
			text: 'Space is part of the thinking, not empty UI.',
			color: 'sky',
			x: 352,
			y: 128,
			sectionId: 'principles'
		},
		{
			id: 'note-playful',
			text: 'Playful, never toy-like.',
			color: 'blush',
			x: 224,
			y: 330,
			sectionId: 'principles'
		},
		{
			id: 'note-gesture',
			text: 'Make canvas gestures feel effortless.',
			color: 'mint',
			x: 0,
			y: 0,
			sectionId: 'next-up'
		},
		{
			id: 'note-structure',
			text: 'Let a section switch between loose and ordered.',
			color: 'lilac',
			x: 0,
			y: 0,
			sectionId: 'next-up'
		},
		{
			id: 'note-save',
			text: 'Save quietly. Make recovery obvious.',
			color: 'butter',
			x: 0,
			y: 0,
			sectionId: 'next-up'
		},
		{
			id: 'note-question',
			text: 'What is the smallest useful board?',
			color: 'lilac',
			x: 440,
			y: -120
		}
	]
};

const launchNotes: Board = {
	id: 'launch-notes',
	title: 'Launch notes',
	accent: 'blush',
	viewport: { x: 120, y: 90, scale: 0.95 },
	sections: [
		{
			id: 'launch-story',
			title: 'The story',
			layout: 'freeform',
			x: 80,
			y: 80,
			width: 620,
			height: 390
		},
		{
			id: 'launch-checklist',
			title: 'Before sharing',
			layout: 'stack',
			x: 790,
			y: 90,
			width: 290,
			height: 430
		}
	],
	notes: [
		{
			id: 'launch-one-place',
			text: 'Thoughts need one calm place to land.',
			color: 'blush',
			x: 130,
			y: 170,
			sectionId: 'launch-story'
		},
		{
			id: 'launch-shape',
			text: 'Move ideas around until the shape appears.',
			color: 'mint',
			x: 390,
			y: 220,
			sectionId: 'launch-story'
		},
		{
			id: 'launch-copy',
			text: 'Tighten the welcome copy.',
			color: 'butter',
			x: 0,
			y: 0,
			sectionId: 'launch-checklist'
		},
		{
			id: 'launch-keyboard',
			text: 'Check the keyboard flow.',
			color: 'sky',
			x: 0,
			y: 0,
			sectionId: 'launch-checklist'
		}
	]
};

const looseThoughts: Board = {
	id: 'loose-thoughts',
	title: 'Loose thoughts',
	accent: 'mint',
	viewport: { x: 210, y: 160, scale: 1 },
	sections: [],
	notes: [
		{
			id: 'loose-distance',
			text: 'Distance can show how closely ideas belong.',
			color: 'mint',
			x: 50,
			y: 70
		},
		{
			id: 'loose-labels',
			text: 'Maybe labels are a later problem.',
			color: 'butter',
			x: 330,
			y: 250
		},
		{
			id: 'loose-quiet',
			text: 'Controls should become quiet when the canvas is in motion.',
			color: 'sky',
			x: 610,
			y: 40
		}
	]
};

export function createInitialBoards(): Board[] {
	return structuredClone([mrDivision, productDirection, launchNotes, looseThoughts]);
}

export function createInitialWorkspace(): WorkspaceState {
	return {
		version: 1,
		activeBoardId: protectedBoardId,
		boards: createInitialBoards()
	};
}

export function ensureProtectedBoard(boards: Board[]): Board[] {
	const board = boards.find((candidate) => candidate.id === protectedBoardId);
	if (board) {
		board.protected = true;
		return boards;
	}

	boards.unshift(structuredClone(mrDivision));
	return boards;
}
