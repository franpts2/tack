import { animate } from 'motion';
import type { Action } from 'svelte/action';
import { prefersReducedMotion, springs } from './index';

/**
 * Spring an element's scale between resting and lifted.
 *
 * Interruption is the point: every call stops the in-flight animation and
 * re-animates from the element's current *presentation* value, so grabbing
 * a note that is still settling redirects it instead of snapping it.
 *
 * This writes `transform`, leaving the independent `translate` property free
 * for whatever is positioning the element.
 */
export const elevate: Action<HTMLElement, { active: boolean; scale?: number }> = (
	node,
	params = { active: false }
) => {
	let controls: { stop: () => void } | undefined;
	let current = params.active;

	const apply = (active: boolean, immediate = false) => {
		const target = active ? (params.scale ?? 1.03) : 1;

		if (prefersReducedMotion()) {
			node.style.transform = target === 1 ? '' : `scale(${target})`;
			return;
		}

		controls?.stop();

		if (immediate) {
			node.style.transform = target === 1 ? '' : `scale(${target})`;
			return;
		}

		// Lifting is quick and slightly springy so the object feels grabbed.
		// Settling is allowed more bounce because a release carries momentum.
		const config = active ? springs.lift : springs.settle;
		controls = animate(
			node,
			{ scale: target },
			{ type: 'spring', visualDuration: config.visualDuration, bounce: config.bounce }
		);
	};

	if (params.active) apply(true, true);

	return {
		update(next) {
			params = next;
			if (next.active === current) return;
			current = next.active;
			apply(next.active);
		},
		destroy() {
			controls?.stop();
		}
	};
};

const FOCUSABLE = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[tabindex]:not([tabindex="-1"])'
].join(',');

/**
 * Keep keyboard focus inside a modal surface and give it back on close.
 *
 * Anything that dims the page behind it and swallows clicks has to do this,
 * or keyboard users end up tabbing into content they cannot see.
 */
export const trapFocus: Action<
	HTMLElement,
	{ active?: boolean; onEscape?: () => void } | undefined
> = (node, params = {}) => {
	let options = params ?? {};
	let restoreTo: HTMLElement | null = null;

	const focusable = () =>
		Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
			(element) => element.offsetParent !== null || element === document.activeElement
		);

	const handleKeydown = (event: KeyboardEvent) => {
		if (options.active === false) return;

		if (event.key === 'Escape' && options.onEscape) {
			event.preventDefault();
			event.stopPropagation();
			options.onEscape();
			return;
		}

		if (event.key !== 'Tab') return;

		const elements = focusable();
		if (elements.length === 0) return;

		const first = elements[0];
		const last = elements[elements.length - 1];
		const active = document.activeElement as HTMLElement | null;

		if (event.shiftKey && (active === first || !node.contains(active))) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && active === last) {
			event.preventDefault();
			first.focus();
		}
	};

	const activate = () => {
		restoreTo = document.activeElement as HTMLElement | null;
		// Let the entering transition start before stealing focus, so the
		// surface is on screen by the time the screen reader announces it.
		requestAnimationFrame(() => {
			if (node.contains(document.activeElement)) return;
			focusable()[0]?.focus();
		});
	};

	const release = () => {
		const target = restoreTo;
		restoreTo = null;
		// Only pull focus back if it is still inside the surface being closed;
		// if the user has already clicked elsewhere, leave them where they are.
		if (target && node.contains(document.activeElement)) target.focus?.();
	};

	if (options.active !== false) activate();
	node.addEventListener('keydown', handleKeydown);

	return {
		update(next) {
			const wasActive = options.active !== false;
			options = next ?? {};
			const isActive = options.active !== false;
			if (!wasActive && isActive) activate();
			else if (wasActive && !isActive) release();
		},
		destroy() {
			node.removeEventListener('keydown', handleKeydown);
			release();
		}
	};
};

/** Focus on mount, optionally selecting the existing value. */
export const autofocus: Action<HTMLElement, { select?: boolean } | undefined> = (
	node,
	params = {}
) => {
	requestAnimationFrame(() => {
		node.focus();
		if (params?.select && node instanceof HTMLInputElement) node.select();
	});
};
