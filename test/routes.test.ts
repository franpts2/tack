import type { Cookies } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import { authenticateAccount, createSession, sessionCookie } from '$lib/server/auth';
import { handle } from '../src/hooks.server';
import { POST as logout } from '../src/routes/logout/+server';
import { platform, seedUser } from './helpers';

function createCookies(token?: string) {
	return {
		get: vi.fn((name: string) => (name === sessionCookie ? token : undefined)),
		delete: vi.fn()
	} as unknown as Cookies;
}

function handleRequest(
	url: string,
	cookies: Cookies,
	resolve = vi.fn(async () => new Response('ok'))
) {
	const event = {
		url: new URL(url),
		platform,
		cookies,
		locals: {}
	};
	return {
		event,
		resolve,
		response: handle({ event, resolve } as unknown as Parameters<typeof handle>[0])
	};
}

describe('authentication routes', () => {
	it('returns 401 for unauthenticated APIs and redirects browser routes', async () => {
		const api = handleRequest('https://tack.test/api/workspace', createCookies());
		await expect(api.response).resolves.toMatchObject({ status: 401 });
		expect(api.resolve).not.toHaveBeenCalled();

		const page = handleRequest('https://tack.test/', createCookies());
		await expect(page.response).rejects.toMatchObject({ status: 303, location: '/login' });
		expect(page.resolve).not.toHaveBeenCalled();
	});

	it('lets unauthenticated visitors reach the public auth pages', async () => {
		for (const path of ['/register', '/forgot-password']) {
			const request = handleRequest(`https://tack.test${path}`, createCookies());

			await expect(request.response).resolves.toMatchObject({ status: 200 });
			expect(request.resolve).toHaveBeenCalledOnce();
		}
	});

	it('adds the authenticated identity to locals before resolving', async () => {
		const fixture = await seedUser();
		const user = await authenticateAccount(platform, fixture.username, fixture.password);
		const token = await createSession(platform, user!);
		const request = handleRequest('https://tack.test/', createCookies(token));

		await expect(request.response).resolves.toMatchObject({ status: 200 });
		expect(request.event.locals).toEqual({
			userId: fixture.id,
			username: fixture.username,
			sessionVersion: 1
		});
		expect(request.resolve).toHaveBeenCalledOnce();
	});

	it('revokes the server session before clearing the logout cookie', async () => {
		const fixture = await seedUser();
		const user = await authenticateAccount(platform, fixture.username, fixture.password);
		const token = await createSession(platform, user!);
		const cookies = createCookies(token);

		await expect(
			logout({
				cookies,
				platform,
				url: new URL('https://tack.test/logout')
			} as Parameters<typeof logout>[0])
		).rejects.toMatchObject({ status: 303, location: '/login' });
		expect(cookies.delete).toHaveBeenCalledWith(
			sessionCookie,
			expect.objectContaining({ httpOnly: true, secure: true, sameSite: 'strict' })
		);
	});

	it('retains the logout cookie when server-side revocation fails', async () => {
		const cookies = createCookies('session-token');
		const failingDatabase = {
			prepare: () => ({
				bind: () => ({ run: () => Promise.reject(new Error('D1 unavailable')) })
			})
		} as unknown as D1Database;
		const failingPlatform = {
			...platform,
			env: { ...platform.env, DB: failingDatabase }
		};
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

		const response = await logout({
			cookies,
			platform: failingPlatform,
			url: new URL('https://tack.test/logout')
		} as Parameters<typeof logout>[0]);

		expect(response.status).toBe(503);
		expect(cookies.delete).not.toHaveBeenCalled();
		expect(consoleError).toHaveBeenCalledOnce();
		consoleError.mockRestore();
	});
});
