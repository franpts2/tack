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
	viewport: Viewport;
	sections: BoardSection[];
	notes: Note[];
}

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
	return structuredClone([productDirection, launchNotes, looseThoughts]);
}
