import { env } from 'cloudflare:workers';
import type { Cookies } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import {
	authenticateAccount,
	clearLoginAttempts,
	consumeLoginAttempt,
	createSession,
	deleteSession,
	getAuthenticatedUser,
	sessionCookie
} from '$lib/server/auth';
import { actions as loginActions, load as loadLoginPage } from '../src/routes/login/+page.server';
import { platform, seedUser } from './helpers';

function cookiesWithSession(token: string): Cookies {
	return {
		get: (name: string) => (name === sessionCookie ? token : undefined)
	} as Cookies;
}

describe('D1 authentication', () => {
	it('authenticates normalized usernames and rejects an incorrect password', async () => {
		const fixture = await seedUser();

		await expect(
			authenticateAccount(platform, `  ${fixture.username.toUpperCase()}  `, fixture.password)
		).resolves.toEqual({ id: fixture.id, username: fixture.username, sessionVersion: 1 });
		await expect(
			authenticateAccount(platform, fixture.username, 'incorrect-password')
		).resolves.toBeUndefined();
	});

	it('stores hashed sessions and invalidates revoked or deleted sessions', async () => {
		const fixture = await seedUser();
		const user = await authenticateAccount(platform, fixture.username, fixture.password);
		expect(user).toBeDefined();

		const token = await createSession(platform, user!);
		const session = await env.DB.prepare('SELECT token_hash FROM sessions').first<{
			token_hash: string;
		}>();
		expect(session?.token_hash).not.toBe(token);
		await expect(getAuthenticatedUser(cookiesWithSession(token), platform)).resolves.toEqual(user);

		await env.DB.prepare('UPDATE users SET session_version = session_version + 1 WHERE id = ?')
			.bind(fixture.id)
			.run();
		await expect(
			getAuthenticatedUser(cookiesWithSession(token), platform)
		).resolves.toBeUndefined();

		const nextToken = await createSession(platform, { ...user!, sessionVersion: 2 });
		await deleteSession(platform, nextToken);
		await expect(
			getAuthenticatedUser(cookiesWithSession(nextToken), platform)
		).resolves.toBeUndefined();
	});

	it('redirects an authenticated user away from the login page', async () => {
		const fixture = await seedUser();
		const user = await authenticateAccount(platform, fixture.username, fixture.password);
		const token = await createSession(platform, user!);

		await expect(
			loadLoginPage({
				cookies: cookiesWithSession(token),
				platform,
				url: new URL('https://tack.test/login')
			} as Parameters<typeof loadLoginPage>[0])
		).rejects.toMatchObject({ status: 303, location: '/' });
	});

	it('rejects oversized login bodies without relying on a content-length header', async () => {
		const response = await loginActions.default({
			cookies: cookiesWithSession(''),
			getClientAddress: () => '127.0.0.1',
			platform,
			request: new Request('https://tack.test/login', {
				method: 'POST',
				body: 'x'.repeat(2_049),
				headers: { 'content-type': 'application/x-www-form-urlencoded' }
			}),
			url: new URL('https://tack.test/login')
		} as Parameters<typeof loginActions.default>[0]);

		expect(response).toMatchObject({ status: 413, data: { tooLarge: true } });
	});

	it('enforces client-and-username and client login limits without growing denied buckets', async () => {
		for (let attempt = 1; attempt <= 10; attempt += 1) {
			await expect(consumeLoginAttempt(platform, 'client-a', 'test-user')).resolves.toBe(true);
		}
		await expect(consumeLoginAttempt(platform, 'client-a', 'test-user')).resolves.toBe(false);

		await clearLoginAttempts(platform, 'client-a', 'test-user');
		await expect(consumeLoginAttempt(platform, 'client-a', 'test-user')).resolves.toBe(true);

		for (let attempt = 1; attempt <= 50; attempt += 1) {
			await expect(consumeLoginAttempt(platform, 'client-b', `user-${attempt}`)).resolves.toBe(
				true
			);
		}
		await expect(consumeLoginAttempt(platform, 'client-b', 'one-more-user')).resolves.toBe(false);
		const rowsBefore = await env.DB.prepare('SELECT COUNT(*) AS count FROM login_attempts').first<{
			count: number;
		}>();
		for (let attempt = 0; attempt < 10; attempt += 1) {
			await expect(
				consumeLoginAttempt(platform, 'client-b', `blocked-user-${attempt}`)
			).resolves.toBe(false);
		}
		const rowsAfter = await env.DB.prepare('SELECT COUNT(*) AS count FROM login_attempts').first<{
			count: number;
		}>();
		expect(rowsAfter?.count).toBe(rowsBefore?.count);
	});
});
