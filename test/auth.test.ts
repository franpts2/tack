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

	it('enforces account and client login limits and clears successful account attempts', async () => {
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
	});
});
