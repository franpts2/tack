export const protectedBoardId = 'mr-division';

export const workspacePolicy = Object.freeze({
	section: Object.freeze({
		interactiveMinWidth: 260,
		interactiveMinHeight: 220,
		maxDimension: 1_000_000_000
	}),
	coordinate: Object.freeze({ maxAbsoluteValue: 1_000_000_000 }),
	viewport: Object.freeze({ minScale: 0.35, maxScale: 2, maxAbsoluteOffset: 2_500_000_000 })
});
