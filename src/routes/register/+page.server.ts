import { dev } from '$app/environment';
import {
	authIsConfigured,
	consumeRegistrationAttempt,
	createSession,
	getAuthenticatedUser,
	normalizeUsername,
	registerAccount,
	sessionCookie,
	sessionCookieOptions
} from '$lib/server/auth';
import { authPolicy } from '$lib/server/auth-policy.js';
import { hasMediaType } from '$lib/server/http';
import { readRequestText, RequestBodyTooLargeError } from '$lib/server/request-body';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, platform }) => {
	let user;
	try {
		user = await getAuthenticatedUser(cookies, platform);
	} catch (cause) {
		console.error('Failed to read an authenticated session', cause);
		error(503, 'Authentication is temporarily unavailable');
	}
	if (user) redirect(303, '/');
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
		const submittedUsername = form.get('username') ?? '';
		const password = form.get('password');
		const confirmation = form.get('confirmPassword');
		if (
			password === null ||
			confirmation === null ||
			submittedUsername.length > authPolicy.username.maxSubmittedLength ||
			password.length > authPolicy.password.maxLength ||
			confirmation.length > authPolicy.password.maxLength
		) {
			return fail(400, {
				invalid: true,
				username: submittedUsername.slice(0, authPolicy.username.maxSubmittedLength)
			});
		}
		if (!normalizeUsername(submittedUsername)) {
			return fail(400, { invalidUsername: true, username: submittedUsername });
		}
		if (
			password.length < authPolicy.password.minLength ||
			confirmation.length < authPolicy.password.minLength
		) {
			return fail(400, { weakPassword: true, username: submittedUsername });
		}
		if (password !== confirmation) {
			return fail(400, { mismatch: true, username: submittedUsername });
		}

		let clientId: string | undefined;
		try {
			clientId = getClientAddress();
		} catch {
			clientId = request.headers.get('cf-connecting-ip') ?? undefined;
		}
		if (!clientId && dev) clientId = 'development';
		if (!clientId) return fail(503, { unavailable: true, username: submittedUsername });

		try {
			if (!(await consumeRegistrationAttempt(platform, clientId, submittedUsername))) {
				return fail(429, { rateLimited: true, username: submittedUsername });
			}
		} catch (cause) {
			console.error('Failed to consume a registration attempt', cause);
			return fail(503, { unavailable: true, username: submittedUsername });
		}

		let registration;
		try {
			registration = await registerAccount(platform, submittedUsername, password);
		} catch (cause) {
			console.error('Failed to register an account', cause);
			return fail(503, { unavailable: true, username: submittedUsername });
		}
		if ('failure' in registration) {
			if (registration.failure === 'taken') {
				return fail(400, { taken: true, username: submittedUsername });
			}
			if (registration.failure === 'invalid-username') {
				return fail(400, { invalidUsername: true, username: submittedUsername });
			}
			if (registration.failure === 'invalid-password') {
				return fail(400, { weakPassword: true, username: submittedUsername });
			}
			return fail(503, { unavailable: true, username: submittedUsername });
		}

		let token: string;
		try {
			token = await createSession(platform, registration.user);
		} catch (cause) {
			console.error('Failed to create an authenticated session', cause);
			return fail(503, { unavailable: true, username: submittedUsername });
		}
		cookies.set(sessionCookie, token, sessionCookieOptions(url.protocol === 'https:'));
		redirect(303, '/');
	}
};
