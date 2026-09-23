import { createGeneratorEasing, generateLinearEasing, inertia, spring } from 'motion';

/**
 * Motion primitives for Tack.
 *
 * Apple describes springs with two designer-facing numbers rather than the
 * physics triplet: `response` (how quickly the value reaches its target) and
 * `damping ratio` (how much it overshoots). Motion's modern spring API maps
 * onto those almost exactly — `visualDuration` is response, and `bounce` is
 * `1 - dampingRatio` — so the values below are Apple's, transcribed.
 *
 * The rule those values encode: critically damped by default, and bounce
 * only where the gesture itself carried momentum. Overshoot on a menu that
 * merely appeared looks like a bug; overshoot on a note you just threw looks
 * like physics.
 */

export interface SpringConfig {
	/** Apple's "response", in seconds. Not a duration — a spring has none. */
	visualDuration: number;
	/** `1 - dampingRatio`. 0 is critically damped: fast, graceful, no bounce. */
	bounce: number;
}

export const springs = {
	/** Repositioning something. Apple ships damping 1.0 / response 0.4. */
	move: { visualDuration: 0.4, bounce: 0 },
	/** Chrome that simply appears. Nothing threw it, so nothing bounces. */
	snap: { visualDuration: 0.26, bounce: 0 },
	/** Drawers and sheets. Apple ships damping 0.8 / response 0.3. */
	sheet: { visualDuration: 0.3, bounce: 0.2 },
	/** Settling after a throw. The bounce is earned by the flick. */
	settle: { visualDuration: 0.38, bounce: 0.22 },
	/** Picking an object up. Fast, with just enough overshoot to feel grabbed. */
	lift: { visualDuration: 0.22, bounce: 0.14 }
} as const satisfies Record<string, SpringConfig>;

export type SpringName = keyof typeof springs;

/** Milliseconds a spring needs to visually settle, plus its progress curve. */
export interface SampledSpring {
	duration: number;
	easing: (t: number) => number;
}

const sampled = new Map<string, SampledSpring>();

/**
 * Sample a spring into a normalised progress function.
 *
 * Svelte transitions want `{ duration, easing }` and build a WAAPI keyframe
 * set from them, which runs on the compositor. Handing Svelte a spring's own
 * curve gets real spring motion out of that fast path — including overshoot,
 * because the returned easing is free to exceed 1.
 */
export function springEasing(config: SpringConfig): SampledSpring {
	const key = `${config.visualDuration}:${config.bounce}`;
	const cached = sampled.get(key);
	if (cached) return cached;

	const generated = createGeneratorEasing(
		{ visualDuration: config.visualDuration, bounce: config.bounce },
		100,
		spring
	) as { ease: (t: number) => number; duration: number };

	const result: SampledSpring = {
		duration: generated.duration * 1000,
		easing: generated.ease
	};
	sampled.set(key, result);
	return result;
}

/**
 * The same spring expressed as a CSS `linear()` timing function.
 *
 * Worth knowing when this is the right tool: a CSS transition already
 * animates from the element's *current* computed value, so it survives being
 * interrupted and reversed mid-flight. What it cannot do is inherit a
 * gesture's release velocity. So anything a finger was touching gets a real
 * spring; anything toggled by a button can take this and run on the
 * compositor for free.
 */
export function springCurve(config: SpringConfig): { easing: string; duration: number } {
	const { duration, easing } = springEasing(config);
	return { easing: generateLinearEasing(easing, duration), duration };
}

/* ------------------------------------------------------------- preferences */

export function prefersReducedMotion(): boolean {
	if (typeof window === 'undefined' || !window.matchMedia) return false;
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ----------------------------------------------------------------- physics */

/**
 * The deceleration time constant, in milliseconds — the one free parameter
 * in the whole momentum model.
 *
 * An exponential glide that begins at velocity `v` travels exactly
 * `v · τ/1000` before stopping, and sheds ~63% of its speed every τ. iOS
 * expresses the same curve as a per-millisecond `decelerationRate`, where
 * τ = -1 / ln(rate): its normal rate of 0.998 is τ ≈ 500ms, its fast rate of
 * 0.99 is τ ≈ 100ms. A canvas you are aiming wants to arrive sooner than a
 * scroll view you are skimming, so this sits between them.
 */
export const DECELERATION = 325;

/**
 * Where a flick is *going*, not where the finger left off.
 *
 * Exponential decay, the same curve `glide` actually runs — deliberately
 * derived from the same constant so that a prediction and the motion it
 * predicts can never disagree. The physics-textbook `v² / 2a` form is not
 * what iOS ships and feels wrong.
 */
export function project(velocity: number, timeConstant = DECELERATION): number {
	return velocity * (timeConstant / 1000);
}

/**
 * Progressive resistance past a boundary.
 *
 * A hard stop reads as "frozen". Continuous resistance reads as "responsive,
 * but there is nothing more here" — the further you pull, the less it follows.
 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
	if (dimension <= 0) return 0;
	return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/** Clamp with rubber-band overshoot instead of a hard edge. */
export function rubberbandClamp(
	value: number,
	min: number,
	max: number,
	dimension: number,
	constant = 0.55
): number {
	if (value < min) return min - rubberband(min - value, dimension, constant);
	if (value > max) return max + rubberband(value - max, dimension, constant);
	return value;
}

/* ---------------------------------------------------------------- velocity */

interface Sample {
	value: number;
	time: number;
}

/**
 * Tracks recent pointer samples so a gesture can hand its velocity to the
 * animation that follows it. Using only the last two events is far too noisy;
 * this looks back over a short window instead.
 */
export class VelocityTracker {
	#samples: Sample[] = [];
	readonly #window: number;

	constructor(windowMs = 100) {
		this.#window = windowMs;
	}

	sample(value: number, time: number = performance.now()): void {
		this.#samples.push({ value, time });
		const cutoff = time - this.#window * 2;
		while (this.#samples.length > 2 && this.#samples[0].time < cutoff) {
			this.#samples.shift();
		}
	}

	/** Velocity in units per second, measured across the tracked window. */
	velocity(now: number = performance.now()): number {
		if (this.#samples.length < 2) return 0;

		const last = this.#samples[this.#samples.length - 1];
		// A pointer that stopped moving before release has no velocity, even
		// though the samples before the pause still do.
		if (now - last.time > this.#window) return 0;

		let first = this.#samples[0];
		for (const candidate of this.#samples) {
			if (last.time - candidate.time <= this.#window) {
				first = candidate;
				break;
			}
		}

		const elapsed = last.time - first.time;
		if (elapsed <= 0) return 0;
		return ((last.value - first.value) / elapsed) * 1000;
	}

	reset(): void {
		this.#samples.length = 0;
	}
}

/* ------------------------------------------------------------------- glide */

export interface GlideOptions {
	from: number;
	velocity: number;
	min?: number;
	max?: number;
	onUpdate: (value: number) => void;
	onComplete?: () => void;
	/** Lower is snappier. See {@link DECELERATION}. */
	timeConstant?: number;
}

/**
 * Carry a gesture's velocity into a decelerating glide, springing back if it
 * overshoots a boundary.
 *
 * This is the seam between dragging and animating, and it is the detail that
 * most separates "fluid" from "fine": the motion has to continue at exactly
 * the speed the finger left, with no visible discontinuity.
 *
 * @returns a cancel function. Calling it mid-flight is safe and expected —
 * the user must be able to grab a moving canvas and redirect it.
 */
export function glide(options: GlideOptions): () => void {
	const { from, velocity, min, max, onUpdate, onComplete, timeConstant = DECELERATION } = options;

	if (prefersReducedMotion() || Math.abs(velocity) < 1) {
		const clamped = Math.min(Math.max(from, min ?? -Infinity), max ?? Infinity);
		if (clamped !== from) onUpdate(clamped);
		onComplete?.();
		return () => {};
	}

	const generator = inertia({
		keyframes: [from],
		velocity,
		// Motion travels `power · velocity`, and an exponential decay that
		// covers distance A over time constant τ *starts* at A/τ. So power
		// must be τ/1000, or the glide begins at a different speed than the
		// finger left at — the canvas visibly lurches on release. Motion's
		// 0.8 default against a 325ms constant is a 2.5x jump.
		power: timeConstant / 1000,
		timeConstant,
		bounceStiffness: 500,
		bounceDamping: 40,
		restDelta: 0.5,
		min,
		max
	});

	let frameId = 0;
	let startTime = 0;
	let cancelled = false;

	const step = (now: number) => {
		if (cancelled) return;
		if (!startTime) startTime = now;

		const state = generator.next(now - startTime);
		onUpdate(state.value);

		if (state.done) {
			onComplete?.();
			return;
		}
		frameId = requestAnimationFrame(step);
	};

	frameId = requestAnimationFrame(step);

	return () => {
		cancelled = true;
		cancelAnimationFrame(frameId);
	};
}

/**
 * Spring a single value to a target, starting from wherever it currently is.
 *
 * Always animating from the presentation value — never the logical target —
 * is what makes an interruption look like a redirection instead of a jump.
 *
 * @returns a cancel function.
 */
export function springTo(options: {
	from: number;
	to: number;
	velocity?: number;
	config?: SpringConfig;
	onUpdate: (value: number) => void;
	onComplete?: () => void;
}): () => void {
	const { from, to, velocity = 0, config = springs.move, onUpdate, onComplete } = options;

	if (prefersReducedMotion() || from === to) {
		onUpdate(to);
		onComplete?.();
		return () => {};
	}

	const generator = spring({
		keyframes: [from, to],
		velocity,
		visualDuration: config.visualDuration,
		bounce: config.bounce
	});

	let frameId = 0;
	let startTime = 0;
	let cancelled = false;

	const step = (now: number) => {
		if (cancelled) return;
		if (!startTime) startTime = now;

		const state = generator.next(now - startTime);
		onUpdate(state.value);

		if (state.done) {
			onUpdate(to);
			onComplete?.();
			return;
		}
		frameId = requestAnimationFrame(step);
	};

	frameId = requestAnimationFrame(step);

	return () => {
		cancelled = true;
		cancelAnimationFrame(frameId);
	};
}
