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
import { type Board, type WorkspaceState } from '$lib/board';
import {
	createInitialWorkspace,
	normalizeWorkspace,
	protectedBoardId
} from '$lib/initial-workspace';
import { isPersistedWorkspaceState, isWorkspaceState } from '$lib/workspace-schema';
import { workspacePolicy } from '$lib/workspace-policy';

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
		board.id = protectedBoardId;
		board.protected = true;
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

	it('rejects workspaces outside the documented boundary', () => {
		const workspace = createInitialWorkspace();

		const missingActiveBoard = structuredClone(workspace);
		missingActiveBoard.activeBoardId = 'missing';
		expect(isWorkspaceState(missingActiveBoard)).toBe(false);

		const invalidSection = structuredClone(workspace);
		invalidSection.boards[0].sections[0].width = 0;
		expect(isWorkspaceState(invalidSection)).toBe(false);

		const nonFiniteCoordinate = structuredClone(workspace);
		nonFiniteCoordinate.boards[0].notes[0].x = Number.POSITIVE_INFINITY;
		expect(isWorkspaceState(nonFiniteCoordinate)).toBe(false);

		const unknownProperty = structuredClone(workspace) as WorkspaceState & { unexpected?: true };
		unknownProperty.unexpected = true;
		expect(isWorkspaceState(unknownProperty)).toBe(false);

		const missingProtectedBoard = structuredClone(workspace);
		missingProtectedBoard.boards = missingProtectedBoard.boards.filter(
			(board) => board.id !== protectedBoardId
		);
		missingProtectedBoard.activeBoardId = missingProtectedBoard.boards[0].id;
		expect(isWorkspaceState(missingProtectedBoard)).toBe(false);
	});

	it('preserves legacy values and strips unknown properties during normalization', () => {
		const legacy = createInitialWorkspace();
		legacy.boards[0].viewport.scale = 0.001;
		legacy.boards[0].sections[0].width = 1;
		legacy.boards[0].notes[0].x = workspacePolicy.coordinate.maxAbsoluteValue * 2;
		const legacyNote = legacy.boards[0]
			.notes[0] as (typeof legacy.boards)[number]['notes'][number] & {
			unexpected?: true;
		};
		legacyNote.unexpected = true;

		expect(isPersistedWorkspaceState(legacy)).toBe(true);
		const normalized = normalizeWorkspace(legacy);
		expect(isWorkspaceState(normalized)).toBe(true);
		expect(normalized.boards[0].viewport.scale).toBe(0.001);
		expect(normalized.boards[0].sections[0].width).toBe(1);
		expect(normalized.boards[0].notes[0].x).toBe(workspacePolicy.coordinate.maxAbsoluteValue * 2);
		expect(normalized.boards[0].notes[0]).not.toHaveProperty('unexpected');
	});

	it('preserves legacy content while repairing its identities', () => {
		const legacy = createInitialWorkspace();
		const template = legacy.boards[0].notes[0];
		legacy.boards[0].notes = Array.from({ length: 2_001 }, (_, index) => ({
			...template,
			id: `legacy-note-${index}`
		}));

		const normalized = normalizeWorkspace(legacy);
		expect(normalized.boards[0].notes).toHaveLength(2_001);
		expect(isWorkspaceState(normalized)).toBe(true);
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

	it('keeps materialized stack notes inside coordinate bounds', () => {
		const toggledBoard = createBoard();
		toggledBoard.sections[0].x = workspacePolicy.coordinate.maxAbsoluteValue;
		toggledBoard.sections[0].y = workspacePolicy.coordinate.maxAbsoluteValue;
		toggleSectionLayout(toggledBoard, toggledBoard.sections[0]);
		expect(toggledBoard.notes[0]).toMatchObject({
			x: workspacePolicy.coordinate.maxAbsoluteValue,
			y: workspacePolicy.coordinate.maxAbsoluteValue
		});

		const deletedBoard = createBoard();
		deletedBoard.sections[0].x = workspacePolicy.coordinate.maxAbsoluteValue;
		deletedBoard.sections[0].y = workspacePolicy.coordinate.maxAbsoluteValue;
		deleteSection(deletedBoard, deletedBoard.sections[0]);
		expect(deletedBoard.notes[0]).toMatchObject({
			x: workspacePolicy.coordinate.maxAbsoluteValue,
			y: workspacePolicy.coordinate.maxAbsoluteValue
		});
	});
});
