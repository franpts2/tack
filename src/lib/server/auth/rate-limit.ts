import { dev } from '$app/environment';
import { authPolicy } from '../auth-policy.js';
import { normalizeUsername } from './configuration';
import { sha256 } from './crypto';

interface AttemptLimits {
	readonly perClient: number;
	readonly perClientAndUsername: number;
}

interface AttemptRow {
	attempt_count: number;
}

function recordAttempt(database: D1Database, key: string, resetAt: number) {
	return database
		.prepare(
			`INSERT INTO login_attempts (client_key, attempt_count, reset_at) VALUES (?, 1, ?)
			 ON CONFLICT(client_key) DO UPDATE SET
			 attempt_count = login_attempts.attempt_count + 1
			 RETURNING attempt_count`
		)
		.bind(key, resetAt)
		.first<AttemptRow>();
}

async function consumeScopedAttempt(
	database: D1Database,
	clientKey: string,
	accountKey: string,
	resetAt: number,
	limits: AttemptLimits
): Promise<boolean> {
	await database.prepare('DELETE FROM login_attempts WHERE reset_at <= ?').bind(Date.now()).run();
	const clientAttempt = await recordAttempt(database, clientKey, resetAt);
	if (!clientAttempt || clientAttempt.attempt_count > limits.perClient) return false;

	const clientAndUsernameAttempt = await recordAttempt(database, accountKey, resetAt);
	return Boolean(
		clientAndUsernameAttempt &&
		clientAndUsernameAttempt.attempt_count <= limits.perClientAndUsername
	);
}

function rateLimitUsername(usernameInput: string): string {
	return normalizeUsername(usernameInput) ?? usernameInput.trim().toLowerCase();
}

export async function consumeLoginAttempt(
	platform: App.Platform | undefined,
	clientId: string,
	usernameInput: string
): Promise<boolean> {
	const database = platform?.env.DB;
	if (!database) return dev;
	const username = rateLimitUsername(usernameInput);

	try {
		return await consumeScopedAttempt(
			database,
			await sha256(`client:${clientId}`),
			await sha256(`account:${clientId}:${username}`),
			Date.now() + authPolicy.loginRateLimit.windowMilliseconds,
			authPolicy.loginRateLimit.maxAttempts
		);
	} catch (error) {
		if (dev) return true;
		throw error;
	}
}

export async function consumeRegistrationAttempt(
	platform: App.Platform | undefined,
	clientId: string,
	usernameInput: string
): Promise<boolean> {
	const database = platform?.env.DB;
	if (!database) return dev;
	const username = rateLimitUsername(usernameInput);

	try {
		return await consumeScopedAttempt(
			database,
			await sha256(`signup-client:${clientId}`),
			await sha256(`signup-account:${clientId}:${username}`),
			Date.now() + authPolicy.registrationRateLimit.windowMilliseconds,
			authPolicy.registrationRateLimit.maxAttempts
		);
	} catch (error) {
		if (dev) return true;
		throw error;
	}
}

export async function consumePasswordResetAttempt(
	platform: App.Platform | undefined,
	clientId: string,
	usernameInput: string
): Promise<boolean> {
	const database = platform?.env.DB;
	if (!database) return dev;
	const username = rateLimitUsername(usernameInput);

	try {
		return await consumeScopedAttempt(
			database,
			await sha256(`reset-client:${clientId}`),
			await sha256(`reset-account:${clientId}:${username}`),
			Date.now() + authPolicy.passwordResetRateLimit.windowMilliseconds,
			authPolicy.passwordResetRateLimit.maxAttempts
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
	const username = rateLimitUsername(usernameInput);
	try {
		await database
			.prepare('DELETE FROM login_attempts WHERE client_key = ?')
			.bind(await sha256(`account:${clientId}:${username}`))
			.run();
	} catch (error) {
		if (!dev) throw error;
	}
}
