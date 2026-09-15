import { deleteSession, sessionCookie, sessionCookieOptions } from '$lib/server/auth';
import { redirect, type RequestHandler } from '@sveltejs/kit';

export const POST: RequestHandler = async ({ cookies, platform, url }) => {
	try {
		await deleteSession(platform, cookies.get(sessionCookie));
	} catch (error) {
		console.error('Failed to delete an authenticated session', error);
	}
	cookies.delete(sessionCookie, sessionCookieOptions(url.protocol === 'https:'));
	redirect(303, '/login');
};
