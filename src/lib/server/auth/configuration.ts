import { dev } from '$app/environment';
import { authPolicy } from '../auth-policy.js';

export const sessionCookie = 'tack_session';
export const developmentUserIdPrefix = 'development-';
export const developmentUserId = `${developmentUserIdPrefix}janedoe`;
export const developmentAccount = {
	username: 'janedoe',
	password: 'Tack-Janedoe-Dev-2026!'
} as const;

export function isDevelopmentUserId(userId: string): boolean {
	return userId.startsWith(developmentUserIdPrefix);
}

export function authIsConfigured(platform: App.Platform | undefined): boolean {
	return Boolean(platform?.env.DB) || dev;
}

export function normalizeUsername(value: string): string | undefined {
	const username = value.trim().toLowerCase();
	return authPolicy.username.pattern.test(username) ? username : undefined;
}

export function sessionCookieOptions(secure: boolean) {
	return {
		path: '/',
		httpOnly: true,
		sameSite: 'strict' as const,
		secure,
		maxAge: authPolicy.session.durationSeconds
	};
}
