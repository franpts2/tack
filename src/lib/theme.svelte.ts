export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'tack-theme';
const PREFERENCES: ThemePreference[] = ['system', 'light', 'dark'];

function isPreference(value: unknown): value is ThemePreference {
	return typeof value === 'string' && (PREFERENCES as string[]).includes(value);
}

/**
 * Theme preference.
 *
 * Dark mode follows the operating system by default — that is what people
 * expect and it needs no UI. The override exists because the default is not
 * always right: the same person wants a dark editor at night and a light one
 * in a bright room, and the OS cannot know which.
 *
 * All the preference does is set `data-theme` on <html>. Every colour in the
 * app is a `light-dark()` pair keyed off `color-scheme`, so one attribute
 * flips the entire palette with no class juggling and no flash.
 */
class ThemeController {
	#preference = $state<ThemePreference>('system');

	get preference(): ThemePreference {
		return this.#preference;
	}

	/** Read the persisted choice. The inline boot script has already applied it. */
	load(): void {
		if (typeof localStorage === 'undefined') return;
		try {
			const stored = localStorage.getItem(STORAGE_KEY);
			if (isPreference(stored)) this.#preference = stored;
		} catch {
			// Storage can be unavailable in private modes. System default is fine.
		}
	}

	set(next: ThemePreference): void {
		this.#preference = next;
		if (typeof document === 'undefined') return;

		if (next === 'system') document.documentElement.removeAttribute('data-theme');
		else document.documentElement.setAttribute('data-theme', next);

		try {
			if (next === 'system') localStorage.removeItem(STORAGE_KEY);
			else localStorage.setItem(STORAGE_KEY, next);
		} catch {
			// Preference simply will not persist. The session still honours it.
		}
	}
}

export const theme = new ThemeController();
