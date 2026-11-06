import {
	authIsConfigured,
	changePassword,
	createSession,
	sessionCookie,
	sessionCookieOptions
} from '$lib/server/auth';
import { authPolicy } from '$lib/server/auth-policy.js';
import { changePasswordSchema, toFieldErrors } from '$lib/server/auth/form-schemas';
import { hasMediaType } from '$lib/server/http';
import { readRequestText, RequestBodyTooLargeError } from '$lib/server/request-body';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	username: locals.username
});

export const actions: Actions = {
	default: async ({ cookies, locals, platform, request, url }) => {
		if (!authIsConfigured(platform)) return fail(503, { unavailable: true });

		if (!hasMediaType(request, 'application/x-www-form-urlencoded')) {
			return fail(400, { invalid: true });
		}

		let formBody: string;
		try {
			formBody = await readRequestText(request, authPolicy.registrationRequest.maxBytes);
		} catch (error) {
			return error instanceof RequestBodyTooLargeError
				? fail(413, { tooLarge: true })
				: fail(400, { invalid: true });
		}

		const form = new URLSearchParams(formBody);
		const parsed = changePasswordSchema.safeParse({
			currentPassword: form.get('currentPassword') ?? '',
			password: form.get('password') ?? '',
			confirmPassword: form.get('confirmPassword') ?? ''
		});
		if (!parsed.success) {
			return fail(400, { fieldErrors: toFieldErrors(parsed.error.issues) });
		}

		let result;
		try {
			result = await changePassword(
				platform,
				{
					id: locals.userId,
					username: locals.username,
					sessionVersion: locals.sessionVersion
				},
				parsed.data.currentPassword,
				parsed.data.password
			);
		} catch (cause) {
			console.error('Failed to change a password', cause);
			return fail(503, { unavailable: true });
		}
		if ('failure' in result) {
			if (result.failure === 'invalid-password') {
				const fieldErrors: Record<string, string> = {
					password: `Password must be at least ${authPolicy.password.minLength} characters.`
				};
				return fail(400, { fieldErrors });
			}
			if (result.failure === 'unavailable') return fail(503, { unavailable: true });
			const fieldErrors: Record<string, string> = {
				currentPassword: 'That password is not correct.'
			};
			return fail(400, { fieldErrors });
		}

		let token: string;
		try {
			token = await createSession(platform, result.user);
		} catch (cause) {
			console.error('Failed to create an authenticated session', cause);
			return fail(503, { unavailable: true });
		}
		cookies.set(sessionCookie, token, sessionCookieOptions(url.protocol === 'https:'));
		return { changed: true, recoveryCode: result.recoveryCode };
	}
};
