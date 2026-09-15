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
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, platform }) => {
	if (await getAuthenticatedUser(cookies, platform)) redirect(303, '/');
};

export const actions: Actions = {
	default: async ({ cookies, getClientAddress, platform, request, url }) => {
		if (!authIsConfigured(platform)) return fail(503, { unavailable: true });

		const form = await request.formData();
		const usernameInput = form.get('username');
		const password = form.get('password');
		const submittedUsername = typeof usernameInput === 'string' ? usernameInput : '';
		if (typeof password !== 'string' || submittedUsername.length > 64 || password.length > 256) {
			return fail(400, { incorrect: true, username: submittedUsername.slice(0, 64) });
		}

		let clientId = request.headers.get('cf-connecting-ip');
		try {
			clientId ??= getClientAddress();
		} catch {
			clientId = 'development';
		}
		try {
			if (!(await consumeLoginAttempt(platform, clientId))) {
				return fail(429, { rateLimited: true, username: submittedUsername });
			}
		} catch {
			return fail(503, { unavailable: true, username: submittedUsername });
		}

		let user;
		try {
			user = await authenticateAccount(platform, submittedUsername, password);
		} catch {
			return fail(503, { unavailable: true, username: submittedUsername });
		}
		if (!user) {
			return fail(400, { incorrect: true, username: submittedUsername });
		}
		await clearLoginAttempts(platform, clientId).catch(() => undefined);

		cookies.set(
			sessionCookie,
			await createSession(platform, user),
			sessionCookieOptions(url.protocol === 'https:')
		);
		redirect(303, '/');
	}
};
