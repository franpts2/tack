import {
	NOTE_COLORS,
	SECTION_LAYOUTS,
	type Board,
	type BoardSection,
	type Note,
	type WorkspaceState
} from './board';
import { protectedBoardId } from './workspace-policy';

const noteColorValues = new Set<unknown>(NOTE_COLORS);
const sectionLayoutValues = new Set<unknown>(SECTION_LAYOUTS);

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
	const allowedKeys = new Set(keys);
	return Object.keys(value).every((key) => allowedKeys.has(key));
}

function isIdentifier(value: unknown): value is string {
	return typeof value === 'string' && value.length > 0;
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function isDimension(value: unknown): value is number {
	return isFiniteNumber(value) && value > 0;
}

function hasUniqueIds(items: Array<{ id: string }>): boolean {
	return new Set(items.map((item) => item.id)).size === items.length;
}

function isPersistedNote(value: unknown): value is Note {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.text === 'string' &&
		noteColorValues.has(value.color) &&
		typeof value.x === 'number' &&
		Number.isFinite(value.x) &&
		typeof value.y === 'number' &&
		Number.isFinite(value.y) &&
		(value.sectionId === undefined || typeof value.sectionId === 'string')
	);
}

function isPersistedSection(value: unknown): value is BoardSection {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.title === 'string' &&
		sectionLayoutValues.has(value.layout) &&
		typeof value.x === 'number' &&
		Number.isFinite(value.x) &&
		typeof value.y === 'number' &&
		Number.isFinite(value.y) &&
		typeof value.width === 'number' &&
		Number.isFinite(value.width) &&
		value.width > 0 &&
		typeof value.height === 'number' &&
		Number.isFinite(value.height) &&
		value.height > 0
	);
}

function isPersistedBoard(value: unknown): value is Board {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.title === 'string' &&
		noteColorValues.has(value.accent) &&
		(value.protected === undefined || typeof value.protected === 'boolean') &&
		isRecord(value.viewport) &&
		typeof value.viewport.x === 'number' &&
		Number.isFinite(value.viewport.x) &&
		typeof value.viewport.y === 'number' &&
		Number.isFinite(value.viewport.y) &&
		typeof value.viewport.scale === 'number' &&
		Number.isFinite(value.viewport.scale) &&
		value.viewport.scale > 0 &&
		Array.isArray(value.sections) &&
		value.sections.every(isPersistedSection) &&
		Array.isArray(value.notes) &&
		value.notes.every(isPersistedNote)
	);
}

function isNote(value: unknown): value is Note {
	return (
		isRecord(value) &&
		hasOnlyKeys(value, ['id', 'text', 'color', 'x', 'y', 'sectionId']) &&
		isIdentifier(value.id) &&
		typeof value.text === 'string' &&
		noteColorValues.has(value.color) &&
		isFiniteNumber(value.x) &&
		isFiniteNumber(value.y) &&
		(value.sectionId === undefined || isIdentifier(value.sectionId))
	);
}

function isSection(value: unknown): value is BoardSection {
	return (
		isRecord(value) &&
		hasOnlyKeys(value, ['id', 'title', 'layout', 'x', 'y', 'width', 'height']) &&
		isIdentifier(value.id) &&
		typeof value.title === 'string' &&
		sectionLayoutValues.has(value.layout) &&
		isFiniteNumber(value.x) &&
		isFiniteNumber(value.y) &&
		isDimension(value.width) &&
		isDimension(value.height)
	);
}

function isBoard(value: unknown): value is Board {
	return (
		isRecord(value) &&
		hasOnlyKeys(value, ['id', 'title', 'accent', 'protected', 'viewport', 'sections', 'notes']) &&
		isIdentifier(value.id) &&
		typeof value.title === 'string' &&
		noteColorValues.has(value.accent) &&
		(value.protected === undefined || typeof value.protected === 'boolean') &&
		isRecord(value.viewport) &&
		hasOnlyKeys(value.viewport, ['x', 'y', 'scale']) &&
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

// Persisted version 1 rows are intentionally accepted more broadly so normalization can repair
// values written before strict boundary validation was introduced.
export function isPersistedWorkspaceState(value: unknown): value is WorkspaceState {
	return (
		isRecord(value) &&
		value.version === 1 &&
		typeof value.activeBoardId === 'string' &&
		Array.isArray(value.boards) &&
		value.boards.every(isPersistedBoard)
	);
}

export function isWorkspaceState(value: unknown): value is WorkspaceState {
	if (
		!isRecord(value) ||
		!hasOnlyKeys(value, ['version', 'activeBoardId', 'boards']) ||
		value.version !== 1 ||
		!isIdentifier(value.activeBoardId) ||
		!Array.isArray(value.boards) ||
		value.boards.length === 0 ||
		!value.boards.every(isBoard) ||
		!hasUniqueIds(value.boards)
	) {
		return false;
	}

	if (
		!value.boards.some((board) => board.id === value.activeBoardId) ||
		value.boards.filter((board) => board.protected).length !== 1 ||
		!value.boards.some((board) => board.id === protectedBoardId && board.protected)
	) {
		return false;
	}
	return value.boards.every((board) => {
		if (!hasUniqueIds(board.sections) || !hasUniqueIds(board.notes)) return false;
		const sectionIds = new Set(board.sections.map((section) => section.id));
		return board.notes.every(
			(note) => note.sectionId === undefined || sectionIds.has(note.sectionId)
		);
	});
}
