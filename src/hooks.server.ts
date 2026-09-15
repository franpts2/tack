import { getAuthConfig, sessionCookie, verifySessionToken } from '$lib/server/auth';
import { redirect, type Handle } from '@sveltejs/kit';

export const handle: Handle = async ({ event, resolve }) => {
	if (event.url.pathname === '/login') return resolve(event);

	const config = getAuthConfig(event.platform);
	if (!config) return new Response('Tack authentication is not configured.', { status: 503 });

	const userId = await verifySessionToken(event.cookies.get(sessionCookie), config);
	if (!userId) {
		if (event.url.pathname.startsWith('/api/')) {
			return new Response('Unauthorized', { status: 401 });
		}
		redirect(303, '/login');
	}

	event.locals.userId = userId;
	return resolve(event);
};
