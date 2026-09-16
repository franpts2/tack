import { describe, expect, it } from 'vitest';
import {
	boardGeometry,
	deleteSection,
	ensureStackHeight,
	fitViewport,
	projectBoard,
	reorderStackNote,
	toggleSectionLayout
} from '$lib/board-layout';
import {
	isPersistedWorkspaceState,
	isWorkspaceState,
	type Board,
	type WorkspaceState
} from '$lib/board';
import {
	createInitialWorkspace,
	normalizeWorkspace,
	protectedBoardId
} from '$lib/initial-workspace';

function createBoard(): Board {
	return {
		id: 'board',
		title: 'Board',
		accent: 'mint',
		viewport: { x: 0, y: 0, scale: 1 },
		sections: [
			{
				id: 'stack',
				title: 'Stack',
				layout: 'stack',
				x: 100,
				y: 50,
				width: 300,
				height: 220
			}
		],
		notes: [
			{ id: 'one', text: 'One', color: 'butter', x: 0, y: 0, sectionId: 'stack' },
			{ id: 'two', text: 'Two', color: 'sky', x: 0, y: 0, sectionId: 'stack' }
		]
	};
}

describe('workspace domain', () => {
	it('normalizes a workspace without mutating the submitted value', () => {
		const workspace = createInitialWorkspace();
		workspace.activeBoardId = 'missing';
		workspace.boards = workspace.boards.filter((board) => board.id !== protectedBoardId);
		workspace.boards[0].protected = true;
		const submitted = structuredClone(workspace);

		const normalized = normalizeWorkspace(workspace);

		expect(workspace).toEqual(submitted);
		expect(normalized.activeBoardId).toBe(protectedBoardId);
		expect(normalized.boards[0]).toMatchObject({ id: protectedBoardId, protected: true });
		expect(normalized.boards[1].protected).toBeUndefined();
	});

	it('rejects duplicate identities and dangling section references', () => {
		const board = createBoard();
		const workspace: WorkspaceState = { version: 1, activeBoardId: board.id, boards: [board] };
		expect(isWorkspaceState(workspace)).toBe(true);

		const duplicateNotes = structuredClone(workspace);
		duplicateNotes.boards[0].notes[1].id = duplicateNotes.boards[0].notes[0].id;
		expect(isWorkspaceState(duplicateNotes)).toBe(false);

		const danglingSection = structuredClone(workspace);
		danglingSection.boards[0].notes[0].sectionId = 'missing';
		expect(isWorkspaceState(danglingSection)).toBe(false);

		const duplicateBoards = structuredClone(workspace);
		duplicateBoards.boards.push(structuredClone(duplicateBoards.boards[0]));
		expect(isWorkspaceState(duplicateBoards)).toBe(false);
	});

	it('repairs workspaces accepted by the previous validator', () => {
		const board = createBoard();
		board.id = '';
		board.sections.push(structuredClone(board.sections[0]));
		board.notes[1].id = board.notes[0].id;
		board.notes[1].sectionId = 'missing';
		const legacy: WorkspaceState = { version: 1, activeBoardId: '', boards: [board] };

		expect(isPersistedWorkspaceState(legacy)).toBe(true);
		expect(isWorkspaceState(legacy)).toBe(false);
		const normalized = normalizeWorkspace(legacy);
		expect(isWorkspaceState(normalized)).toBe(true);
		expect(normalized.activeBoardId).toBe('board');
		expect(
			normalized.boards.find((candidate) => candidate.id === 'board')?.notes[1].sectionId
		).toBeUndefined();
	});
});

describe('board layout', () => {
	it('projects and materializes stack positions from one geometry policy', () => {
		const board = createBoard();
		const section = board.sections[0];
		const projection = projectBoard(board);

		expect(projection.notePositions.get('one')).toEqual({ x: 114, y: 114, width: 272 });
		expect(projection.notePositions.get('two')).toEqual({ x: 114, y: 276, width: 272 });
		ensureStackHeight(section, projection);
		expect(section.height).toBe(416);

		toggleSectionLayout(board, section);
		expect(section.layout).toBe('freeform');
		expect(board.notes.map(({ x, y }) => ({ x, y }))).toEqual([
			{ x: 114, y: 114 },
			{ x: 114, y: 276 }
		]);
	});

	it('reorders stack notes and preserves projected positions when deleting a section', () => {
		const board = createBoard();
		const section = board.sections[0];
		reorderStackNote(board, board.notes[0], section, 400);
		expect(board.notes.map((note) => note.id)).toEqual(['two', 'one']);

		deleteSection(board, section);
		expect(board.sections).toEqual([]);
		expect(board.notes.every((note) => note.sectionId === undefined)).toBe(true);
		expect(board.notes.map(({ x, y }) => ({ x, y }))).toEqual([
			{ x: 114, y: 114 },
			{ x: 114, y: 276 }
		]);
	});

	it('returns the shared default viewport for an empty board', () => {
		const board = createBoard();
		board.sections = [];
		board.notes = [];
		expect(fitViewport(board, { width: 800, height: 600 })).toEqual(boardGeometry.viewport.default);
	});
});
