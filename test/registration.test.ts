import { env } from 'cloudflare:workers';
import type { Cookies } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import {
	authenticateAccount,
	consumeLoginAttempt,
	consumeRegistrationAttempt,
	createSession,
	getAuthenticatedUser,
	registerAccount,
	sessionCookie
} from '$lib/server/auth';
import { loadWorkspace } from '$lib/server/workspace';
import {
	actions as registerActions,
	load as loadRegisterPage
} from '../src/routes/register/+page.server';
import { platform, seedUser } from './helpers';

const password = 'Correct-Horse-Battery-Staple';

function uniqueUsername(): string {
	return `reg-${crypto.randomUUID().slice(0, 8)}`;
}

function cookiesWithSession(token?: string): Cookies {
	return {
		get: (name: string) => (name === sessionCookie ? token : undefined)
	} as Cookies;
}

function registerRequest(body: string, contentType = 'application/x-www-form-urlencoded'): Request {
	return new Request('https://tack.test/register', {
		method: 'POST',
		body,
		headers: { 'content-type': contentType }
	});
}

describe('public registration', () => {
	it('creates an account with a hashed password and a working session', async () => {
		const username = uniqueUsername();
		const result = await registerAccount(platform, `  ${username.toUpperCase()}  `, password);
		expect('user' in result).toBe(true);
		if (!('user' in result)) return;

		expect(result.user.username).toBe(username);
		expect(result.user.sessionVersion).toBe(1);
		expect(result.recoveryCode).toMatch(/^[0-9A-F]{4}(-[0-9A-F]{4}){7}$/);

		const row = await env.DB.prepare(
			`SELECT password_hash, password_salt, password_iterations, recovery_code_hash
			 FROM users WHERE id = ?`
		)
			.bind(result.user.id)
			.first<{
				password_hash: string;
				password_salt: string;
				password_iterations: number;
				recovery_code_hash: string | null;
			}>();
		expect(row?.password_hash).not.toBe(password);
		expect(row?.password_salt).not.toBe('');
		expect(row?.password_iterations).toBe(100_000);
		expect(row?.recovery_code_hash).toBeTruthy();
		expect(row?.recovery_code_hash).not.toBe(result.recoveryCode);

		await expect(authenticateAccount(platform, username, password)).resolves.toEqual(result.user);

		const token = await createSession(platform, result.user);
		await expect(getAuthenticatedUser(cookiesWithSession(token), platform)).resolves.toEqual(
			result.user
		);

		const workspace = await loadWorkspace(platform, result.user.id);
		expect(workspace.revision).toBe(1);
		expect(workspace.workspace.boards.length).toBeGreaterThan(0);
	});

	it('rejects duplicate usernames case-insensitively', async () => {
		const username = uniqueUsername();
		await expect(registerAccount(platform, username, password)).resolves.toMatchObject({
			user: { username }
		});

		await expect(
			registerAccount(platform, ` ${username.toUpperCase()} `, password)
		).resolves.toEqual({ failure: 'taken' });

		const row = await env.DB.prepare(
			'SELECT COUNT(*) AS count FROM users WHERE username = ? COLLATE NOCASE'
		)
			.bind(username)
			.first<{ count: number }>();
		expect(row?.count).toBe(1);
	});

	it('rejects invalid usernames, weak passwords, and missing storage', async () => {
		await expect(registerAccount(platform, 'x', password)).resolves.toEqual({
			failure: 'invalid-username'
		});
		await expect(registerAccount(platform, uniqueUsername(), 'short')).resolves.toEqual({
			failure: 'invalid-password'
		});
		await expect(registerAccount(undefined, uniqueUsername(), password)).resolves.toEqual({
			failure: 'unavailable'
		});
	});

	it('rate-limits registration separately from login', async () => {
		const clientId = `client-${crypto.randomUUID()}`;
		const username = uniqueUsername();

		for (let attempt = 1; attempt <= 3; attempt += 1) {
			await expect(consumeRegistrationAttempt(platform, clientId, username)).resolves.toBe(true);
		}
		await expect(consumeRegistrationAttempt(platform, clientId, username)).resolves.toBe(false);

		await expect(consumeRegistrationAttempt(platform, clientId, uniqueUsername())).resolves.toBe(
			true
		);
		await expect(consumeRegistrationAttempt(platform, clientId, uniqueUsername())).resolves.toBe(
			false
		);

		// The signup buckets use their own keys and must not exhaust the login
		// limit for the same client.
		await expect(consumeLoginAttempt(platform, clientId, username)).resolves.toBe(true);
	});

	it('registers, signs in, and returns a recovery code through the form action', async () => {
		const username = uniqueUsername();
		const cookies = { set: vi.fn() } as unknown as Cookies;

		const response = await registerActions.default({
			cookies,
			getClientAddress: () => `route-${crypto.randomUUID()}`,
			platform,
			request: registerRequest(
				new URLSearchParams({
					username,
					password,
					confirmPassword: password
				}).toString()
			),
			url: new URL('https://tack.test/register')
		} as Parameters<typeof registerActions.default>[0]);

		expect(response).toMatchObject({ username, recoveryCode: expect.any(String) });
		expect(cookies.set).toHaveBeenCalledWith(
			sessionCookie,
			expect.any(String),
			expect.objectContaining({ httpOnly: true, secure: true, sameSite: 'strict' })
		);
		await expect(authenticateAccount(platform, username, password)).resolves.toBeDefined();
	});

	it('reports taken usernames and password mistakes through the form action', async () => {
		const username = uniqueUsername();
		await registerAccount(platform, username, password);

		const action = (values: Record<string, string>, clientId: string) =>
			registerActions.default({
				cookies: { set: vi.fn() } as unknown as Cookies,
				getClientAddress: () => clientId,
				platform,
				request: registerRequest(new URLSearchParams(values).toString()),
				url: new URL('https://tack.test/register')
			} as Parameters<typeof registerActions.default>[0]);

		await expect(
			action({ username, password, confirmPassword: password }, `route-${crypto.randomUUID()}`)
		).resolves.toMatchObject({ status: 400, data: { taken: true } });

		await expect(
			action(
				{ username: uniqueUsername(), password: 'short', confirmPassword: 'short' },
				`route-${crypto.randomUUID()}`
			)
		).resolves.toMatchObject({
			status: 400,
			data: { fieldErrors: { password: expect.any(String) } }
		});

		await expect(
			action({ username: 'x', password, confirmPassword: password }, `route-${crypto.randomUUID()}`)
		).resolves.toMatchObject({
			status: 400,
			data: { fieldErrors: { username: expect.any(String) } }
		});

		await expect(
			action(
				{ username: uniqueUsername(), password, confirmPassword: `${password}-other` },
				`route-${crypto.randomUUID()}`
			)
		).resolves.toMatchObject({
			status: 400,
			data: { fieldErrors: { confirmPassword: expect.any(String) } }
		});
	});

	it('rejects oversized registration bodies and wrong media types', async () => {
		const cookies = { set: vi.fn() } as unknown as Cookies;
		const base = {
			cookies,
			getClientAddress: () => `route-${crypto.randomUUID()}`,
			platform,
			url: new URL('https://tack.test/register')
		};

		await expect(
			registerActions.default({
				...base,
				request: registerRequest('x'.repeat(4_097))
			} as Parameters<typeof registerActions.default>[0])
		).resolves.toMatchObject({ status: 413, data: { tooLarge: true } });

		await expect(
			registerActions.default({
				...base,
				request: registerRequest('username=a', 'application/json')
			} as Parameters<typeof registerActions.default>[0])
		).resolves.toMatchObject({ status: 400, data: { invalid: true } });
	});

	it('redirects an authenticated user away from registration', async () => {
		const fixture = await seedUser();
		const user = await authenticateAccount(platform, fixture.username, fixture.password);
		const token = await createSession(platform, user!);

		await expect(
			loadRegisterPage({
				cookies: cookiesWithSession(token),
				platform
			} as Parameters<typeof loadRegisterPage>[0])
		).resolves.toEqual({ signedIn: true });

		await expect(
			loadRegisterPage({
				cookies: cookiesWithSession(),
				platform
			} as Parameters<typeof loadRegisterPage>[0])
		).resolves.toEqual({ signedIn: false });
	});
});
