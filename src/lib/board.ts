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
