import type { TransitionConfig } from 'svelte/transition';
import { prefersReducedMotion, springEasing, springs, type SpringConfig } from './index';

/**
 * Svelte transitions built on spring curves.
 *
 * These animate the independent `scale` and `translate` CSS properties rather
 * than `transform`, so they compose with any transform a gesture is driving
 * on the same element instead of fighting it.
 *
 * Every transition here is used with `transition:` rather than separate `in:`
 * and `out:`, which keeps the enter and exit paths symmetric: if something
 * arrives from the left it leaves to the left.
 */

const linear = (t: number) => t;

/** Reduced motion keeps the state change legible without moving anything. */
function crossFade(duration = 140): TransitionConfig {
	return { duration, easing: linear, css: (t) => `opacity: ${t}` };
}

export interface PopParams {
	spring?: SpringConfig;
	/** Starting scale. Below ~0.9 the element reads as flying in, not appearing. */
	from?: number;
	/**
	 * Anchor the scale to whatever spawned this. A popover that grows from
	 * its trigger keeps the spatial relationship obvious; one that grows from
	 * its own centre severs it.
	 */
	origin?: string;
	delay?: number;
}

/** Scale-and-fade from an anchored origin. */
export function pop(node: Element, params: PopParams = {}): TransitionConfig {
	const { spring: config = springs.snap, from = 0.94, origin, delay = 0 } = params;

	if (origin && node instanceof HTMLElement) node.style.transformOrigin = origin;
	if (prefersReducedMotion()) return { ...crossFade(), delay };

	const { duration, easing } = springEasing(config);
	return {
		delay,
		duration,
		easing,
		css: (t) => `opacity: ${Math.min(t, 1)}; scale: ${from + (1 - from) * t}`
	};
}

export interface SheetParams {
	spring?: SpringConfig;
	/** Which edge the sheet is attached to. It leaves the way it came. */
	edge?: 'left' | 'right' | 'top' | 'bottom';
	distance?: string;
}

/** A drawer or sheet sliding in from, and back out to, one edge. */
export function sheet(node: Element, params: SheetParams = {}): TransitionConfig {
	const { spring: config = springs.sheet, edge = 'left', distance = '100%' } = params;

	if (prefersReducedMotion()) return crossFade(160);

	const { duration, easing } = springEasing(config);
	const axis = edge === 'left' || edge === 'right' ? 'X' : 'Y';
	const sign = edge === 'left' || edge === 'top' ? -1 : 1;

	return {
		duration,
		easing,
		css: (t, u) =>
			`translate: ${axis === 'X' ? `calc(${sign * u} * ${distance}) 0` : `0 calc(${sign * u} * ${distance})`}`
	};
}

export interface MaterializeParams {
	spring?: SpringConfig;
	blur?: number;
	from?: number;
}

/**
 * For glass surfaces: the blur builds as the surface scales in, so it reads
 * as a real material arriving rather than a rectangle being faded up.
 */
export function materialize(node: Element, params: MaterializeParams = {}): TransitionConfig {
	const { spring: config = springs.snap, blur = 20, from = 0.96 } = params;

	if (prefersReducedMotion()) return crossFade();

	const { duration, easing } = springEasing(config);
	return {
		duration,
		easing,
		css: (t) => {
			const progress = Math.min(t, 1);
			return `opacity: ${progress};
				scale: ${from + (1 - from) * t};
				backdrop-filter: blur(${blur * progress}px) saturate(${100 + 80 * progress}%);
				-webkit-backdrop-filter: blur(${blur * progress}px) saturate(${100 + 80 * progress}%)`;
		}
	};
}

/** A banner dropping in from the edge it is pinned to. */
export function banner(node: Element, params: { spring?: SpringConfig } = {}): TransitionConfig {
	const { spring: config = springs.snap } = params;

	if (prefersReducedMotion()) return crossFade();

	const { duration, easing } = springEasing(config);
	return {
		duration,
		easing,
		css: (t, u) => `opacity: ${Math.min(t, 1)}; translate: 0 ${-u * 100}%`
	};
}

/** Plain opacity, for things that genuinely should not move. */
export function dissolve(node: Element, params: { duration?: number } = {}): TransitionConfig {
	return crossFade(params.duration ?? 180);
}
