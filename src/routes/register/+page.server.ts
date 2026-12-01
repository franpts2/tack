import { dev } from '$app/environment';
import {
	authIsConfigured,
	consumeRegistrationAttempt,
	createSession,
	getAuthenticatedUser,
	registerAccount,
	sessionCookie,
	sessionCookieOptions
} from '$lib/server/auth';
import { authPolicy } from '$lib/server/auth-policy.js';
import { registrationSchema, toFieldErrors } from '$lib/server/auth/form-schemas';
import { hasMediaType } from '$lib/server/http';
import { readRequestText, RequestBodyTooLargeError } from '$lib/server/request-body';
import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, platform }) => {
	let user;
	try {
		user = await getAuthenticatedUser(cookies, platform);
	} catch (cause) {
		console.error('Failed to read an authenticated session', cause);
		error(503, 'Authentication is temporarily unavailable');
	}
	return { signedIn: Boolean(user) };
};

export const actions: Actions = {
	default: async ({ cookies, getClientAddress, platform, request, url }) => {
		if (!authIsConfigured(platform)) return fail(503, { unavailable: true });

		if (!hasMediaType(request, 'application/x-www-form-urlencoded')) {
			return fail(400, { invalid: true, username: '' });
		}

		let formBody: string;
		try {
			formBody = await readRequestText(request, authPolicy.registrationRequest.maxBytes);
		} catch (error) {
			return error instanceof RequestBodyTooLargeError
				? fail(413, { tooLarge: true, username: '' })
				: fail(400, { invalid: true, username: '' });
		}

		const form = new URLSearchParams(formBody);
		const parsed = registrationSchema.safeParse({
			username: form.get('username') ?? '',
			password: form.get('password') ?? '',
			confirmPassword: form.get('confirmPassword') ?? ''
		});
		if (!parsed.success) {
			return fail(400, {
				fieldErrors: toFieldErrors(parsed.error.issues),
				username: (form.get('username') ?? '').slice(0, authPolicy.username.maxSubmittedLength)
			});
		}
		const { username, password } = parsed.data;

		let clientId: string | undefined;
		try {
			clientId = getClientAddress();
		} catch {
			clientId = request.headers.get('cf-connecting-ip') ?? undefined;
		}
		if (!clientId && dev) clientId = 'development';
		if (!clientId) return fail(503, { unavailable: true, username });

		try {
			if (!(await consumeRegistrationAttempt(platform, clientId, username))) {
				return fail(429, { rateLimited: true, username });
			}
		} catch (cause) {
			console.error('Failed to consume a registration attempt', cause);
			return fail(503, { unavailable: true, username });
		}

		let registration;
		try {
			registration = await registerAccount(platform, username, password);
		} catch (cause) {
			console.error('Failed to register an account', cause);
			return fail(503, { unavailable: true, username });
		}
		if ('failure' in registration) {
			if (registration.failure === 'taken') {
				return fail(400, { taken: true, username });
			}
			if (registration.failure === 'invalid-username') {
				const fieldErrors: Record<string, string> = {
					username: 'Use 3–32 letters, numbers, hyphens or underscores.'
				};
				return fail(400, { fieldErrors, username });
			}
			if (registration.failure === 'invalid-password') {
				const fieldErrors: Record<string, string> = {
					password: `Password must be at least ${authPolicy.password.minLength} characters.`
				};
				return fail(400, { fieldErrors, username });
			}
			return fail(503, { unavailable: true, username });
		}

		let token: string;
		try {
			token = await createSession(platform, registration.user);
		} catch (cause) {
			console.error('Failed to create an authenticated session', cause);
			return fail(503, { unavailable: true, username });
		}
		cookies.set(sessionCookie, token, sessionCookieOptions(url.protocol === 'https:'));
		return { recoveryCode: registration.recoveryCode, username };
	}
};
