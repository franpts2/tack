import { dev } from '$app/environment';
import { authPolicy } from '../auth-policy.js';
import { normalizeUsername } from './configuration';
import { createPasswordRecord } from './crypto';
import { createDevelopmentAccount } from './development-accounts';
import type { AuthenticatedUser } from './types';

export type RegistrationFailure = 'invalid-username' | 'invalid-password' | 'taken' | 'unavailable';

export type RegistrationResult = { user: AuthenticatedUser } | { failure: RegistrationFailure };

export async function registerAccount(
	platform: App.Platform | undefined,
	usernameInput: string,
	password: string
): Promise<RegistrationResult> {
	const username = normalizeUsername(usernameInput);
	if (!username) return { failure: 'invalid-username' };
	if (
		password.length < authPolicy.password.minLength ||
		password.length > authPolicy.password.maxLength
	) {
		return { failure: 'invalid-password' };
	}

	const database = platform?.env.DB;
	if (database) {
		try {
			const record = await createPasswordRecord(password);
			const id = crypto.randomUUID();
			const result = await database
				.prepare(
					`INSERT INTO users (
						id, username, password_salt, password_hash, password_iterations, session_version, created_at
					) VALUES (?, ?, ?, ?, ?, 1, ?)
					ON CONFLICT DO NOTHING`
				)
				.bind(id, username, record.salt, record.hash, record.iterations, Date.now())
				.run();
			return result.meta.changes === 1
				? { user: { id, username, sessionVersion: 1 } }
				: { failure: 'taken' };
		} catch (error) {
			// `vite dev` exposes the D1 binding before its local migrations have
			// been applied. Fall through to the in-memory development accounts.
			if (!dev) throw error;
		}
	}

	if (dev) {
		const account = await createDevelopmentAccount(username, password);
		return account
			? {
					user: {
						id: account.id,
						username: account.username,
						sessionVersion: account.sessionVersion
					}
				}
			: { failure: 'taken' };
	}

	return { failure: 'unavailable' };
}
