import { deleteSession, sessionCookie, sessionCookieOptions } from '$lib/server/auth';
import { redirect, type RequestHandler } from '@sveltejs/kit';

export const POST: RequestHandler = async ({ cookies, platform, url }) => {
	await deleteSession(platform, cookies.get(sessionCookie));
	cookies.delete(sessionCookie, sessionCookieOptions(url.protocol === 'https:'));
	redirect(303, '/login');
};
