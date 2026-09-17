import { dev } from '$app/environment';
import { authPolicy } from '../auth-policy.js';
import { normalizeUsername } from './configuration';
import { sha256 } from './crypto';

export async function consumeLoginAttempt(
	platform: App.Platform | undefined,
	clientId: string,
	usernameInput: string
): Promise<boolean> {
	const database = platform?.env.DB;
	if (!database) return dev;
	const now = Date.now();
	const resetAt = now + authPolicy.loginRateLimit.windowMilliseconds;
	const username = normalizeUsername(usernameInput) ?? usernameInput.trim().toLowerCase();

	try {
		await database.prepare('DELETE FROM login_attempts WHERE reset_at <= ?').bind(now).run();
		const clientKey = await sha256(`client:${clientId}`);
		const recordAttempt = (key: string) =>
			database
				.prepare(
					`INSERT INTO login_attempts (client_key, attempt_count, reset_at) VALUES (?, 1, ?)
					 ON CONFLICT(client_key) DO UPDATE SET
					 attempt_count = login_attempts.attempt_count + 1
					 RETURNING attempt_count`
				)
				.bind(key, resetAt)
				.first<{ attempt_count: number }>();
		const clientAttempt = await recordAttempt(clientKey);
		if (
			!clientAttempt ||
			clientAttempt.attempt_count > authPolicy.loginRateLimit.maxAttempts.perClient
		) {
			return false;
		}

		const clientAndUsernameAttempt = await recordAttempt(
			await sha256(`account:${clientId}:${username}`)
		);
		return Boolean(
			clientAndUsernameAttempt &&
			clientAndUsernameAttempt.attempt_count <=
				authPolicy.loginRateLimit.maxAttempts.perClientAndUsername
		);
	} catch (error) {
		if (dev) return true;
		throw error;
	}
}

export async function clearLoginAttempts(
	platform: App.Platform | undefined,
	clientId: string,
	usernameInput: string
): Promise<void> {
	const database = platform?.env.DB;
	if (!database) return;
	const username = normalizeUsername(usernameInput) ?? usernameInput.trim().toLowerCase();
	try {
		await database
			.prepare('DELETE FROM login_attempts WHERE client_key = ?')
			.bind(await sha256(`account:${clientId}:${username}`))
			.run();
	} catch (error) {
		if (!dev) throw error;
	}
}
