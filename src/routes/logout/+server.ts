import { sessionCookie, sessionCookieOptions } from '$lib/server/auth';
import { redirect, type RequestHandler } from '@sveltejs/kit';

export const POST: RequestHandler = ({ cookies, url }) => {
	cookies.delete(sessionCookie, sessionCookieOptions(url.protocol === 'https:'));
	redirect(303, '/login');
};
