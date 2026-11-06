import { dev } from '$app/environment';
import {
	authIsConfigured,
	consumePasswordResetAttempt,
	getAuthenticatedUser,
	resetPasswordWithRecoveryCode
} from '$lib/server/auth';
import { authPolicy } from '$lib/server/auth-policy.js';
import { passwordResetSchema, toFieldErrors } from '$lib/server/auth/form-schemas';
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
	return {};
};

export const actions: Actions = {
	default: async ({ getClientAddress, platform, request }) => {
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
		const parsed = passwordResetSchema.safeParse({
			username: submittedUsername,
			recoveryCode: form.get('recoveryCode') ?? '',
			password: form.get('password') ?? '',
			confirmPassword: form.get('confirmPassword') ?? ''
		});
		if (!parsed.success) {
			return fail(400, {
				fieldErrors: toFieldErrors(parsed.error.issues),
				username: submittedUsername.slice(0, authPolicy.username.maxSubmittedLength)
			});
		}
		const { username, recoveryCode, password } = parsed.data;

		let clientId: string | undefined;
		try {
			clientId = getClientAddress();
		} catch {
			clientId = request.headers.get('cf-connecting-ip') ?? undefined;
		}
		if (!clientId && dev) clientId = 'development';
		if (!clientId) return fail(503, { unavailable: true, username });

		try {
			if (!(await consumePasswordResetAttempt(platform, clientId, username))) {
				return fail(429, { rateLimited: true, username });
			}
		} catch (cause) {
			console.error('Failed to consume a password reset attempt', cause);
			return fail(503, { unavailable: true, username });
		}

		let result;
		try {
			result = await resetPasswordWithRecoveryCode(platform, username, recoveryCode, password);
		} catch (cause) {
			console.error('Failed to reset a password', cause);
			return fail(503, { unavailable: true, username });
		}
		if ('failure' in result) {
			if (result.failure === 'invalid-password') {
				const fieldErrors: Record<string, string> = {
					password: `Password must be at least ${authPolicy.password.minLength} characters.`
				};
				return fail(400, { fieldErrors, username });
			}
			if (result.failure === 'unavailable') {
				return fail(503, { unavailable: true, username });
			}
			return fail(400, { invalid: true, username });
		}

		return { reset: true, recoveryCode: result.recoveryCode, username };
	}
};
