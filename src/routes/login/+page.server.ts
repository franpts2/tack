import {
	createSessionToken,
	getAuthConfig,
	isAuthenticated,
	passwordMatches,
	sessionCookie,
	sessionCookieOptions
} from '$lib/server/auth';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, platform }) => {
	if (await isAuthenticated(cookies, platform)) redirect(303, '/');
};

export const actions: Actions = {
	default: async ({ cookies, platform, request, url }) => {
		const config = getAuthConfig(platform);
		if (!config) return fail(503, { unavailable: true });

		const form = await request.formData();
		const password = form.get('password');
		if (typeof password !== 'string' || !(await passwordMatches(password, config.password))) {
			return fail(400, { incorrect: true });
		}

		cookies.set(
			sessionCookie,
			await createSessionToken(config.sessionSecret),
			sessionCookieOptions(url.protocol === 'https:')
		);
		redirect(303, '/');
	}
};
