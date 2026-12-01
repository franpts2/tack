import { dev } from '$app/environment';
import {
	authenticateAccount,
	authIsConfigured,
	clearLoginAttempts,
	consumeLoginAttempt,
	createSession,
	getAuthenticatedUser,
	sessionCookie,
	sessionCookieOptions
} from '$lib/server/auth';
import { authPolicy } from '$lib/server/auth-policy.js';
import { loginSchema, toFieldErrors } from '$lib/server/auth/form-schemas';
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
			return fail(400, { incorrect: true, username: '' });
		}
		let formBody: string;
		try {
			formBody = await readRequestText(request, authPolicy.loginRequest.maxBytes);
		} catch (error) {
			return error instanceof RequestBodyTooLargeError
				? fail(413, { tooLarge: true, username: '' })
				: fail(400, { incorrect: true, username: '' });
		}
		const form = new URLSearchParams(formBody);
		const parsed = loginSchema.safeParse({
			username: form.get('username') ?? '',
			password: form.get('password') ?? ''
		});
		if (!parsed.success) {
			return fail(400, {
				fieldErrors: toFieldErrors(parsed.error.issues),
				username: (form.get('username') ?? '').slice(0, authPolicy.username.maxSubmittedLength)
			});
		}
		const { username: submittedUsername, password } = parsed.data;

		let clientId: string | undefined;
		try {
			clientId = getClientAddress();
		} catch {
			clientId = request.headers.get('cf-connecting-ip') ?? undefined;
		}
		if (!clientId && dev) clientId = 'development';
		if (!clientId) return fail(503, { unavailable: true, username: submittedUsername });
		try {
			if (!(await consumeLoginAttempt(platform, clientId, submittedUsername))) {
				return fail(429, { rateLimited: true, username: submittedUsername });
			}
		} catch (error) {
			console.error('Failed to consume a login attempt', error);
			return fail(503, { unavailable: true, username: submittedUsername });
		}

		let user;
		try {
			user = await authenticateAccount(platform, submittedUsername, password);
		} catch (error) {
			console.error('Failed to authenticate an account', error);
			return fail(503, { unavailable: true, username: submittedUsername });
		}
		if (!user) {
			return fail(400, { incorrect: true, username: submittedUsername });
		}
		await clearLoginAttempts(platform, clientId, submittedUsername).catch(() => undefined);

		let token: string;
		try {
			token = await createSession(platform, user);
		} catch (cause) {
			console.error('Failed to create an authenticated session', cause);
			return fail(503, { unavailable: true, username: submittedUsername });
		}
		cookies.set(sessionCookie, token, sessionCookieOptions(url.protocol === 'https:'));
		redirect(303, '/');
	}
};
