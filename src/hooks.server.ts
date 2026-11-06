import { authIsConfigured, getAuthenticatedUser } from '$lib/server/auth';
import { redirect, type Handle } from '@sveltejs/kit';

const publicPaths = new Set(['/login', '/register', '/forgot-password']);

export const handle: Handle = async ({ event, resolve }) => {
	if (publicPaths.has(event.url.pathname)) return resolve(event);

	if (!authIsConfigured(event.platform)) {
		return new Response('Tack authentication is not configured.', { status: 503 });
	}

	let user;
	try {
		user = await getAuthenticatedUser(event.cookies, event.platform);
	} catch (error) {
		console.error('Failed to read an authenticated session', error);
		return new Response('Tack authentication is temporarily unavailable.', { status: 503 });
	}
	if (!user) {
		if (event.url.pathname.startsWith('/api/')) {
			return new Response('Unauthorized', { status: 401 });
		}
		redirect(303, '/login');
	}

	event.locals.userId = user.id;
	event.locals.username = user.username;
	event.locals.sessionVersion = user.sessionVersion;
	return resolve(event);
};
