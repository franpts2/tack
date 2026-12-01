import { dev } from '$app/environment';
import type { Cookies } from '@sveltejs/kit';
import { authPolicy } from '../auth-policy.js';
import { isDevelopmentUserId, sessionCookie } from './configuration';
import { encodeBase64Url, equalConstantTime, sha256, sign } from './crypto';
import { findDevelopmentAccountById } from './development-accounts';
import type { AuthenticatedUser } from './types';

const DEVELOPMENT_SESSION_SIGNING_SECRET = 'tack-development-session-secret';

interface SessionRow {
	id: string;
	username: string;
	session_version: number;
}

function createDevelopmentSession(user: AuthenticatedUser): Promise<string> {
	const expiresAt = Math.floor(Date.now() / 1000) + authPolicy.session.durationSeconds;
	const payload = `${user.id}.${user.sessionVersion}.${expiresAt.toString(36)}`;
	return sign(payload, DEVELOPMENT_SESSION_SIGNING_SECRET).then(
		(signature) => `dev.${payload}.${signature}`
	);
}

async function readDevelopmentSession(token: string): Promise<AuthenticatedUser | undefined> {
	const [prefix, userId, versionInput, expiresInput, signature, extra] = token.split('.');
	if (prefix !== 'dev' || !userId || !versionInput || !expiresInput || !signature || extra) {
		return undefined;
	}

	const sessionVersion = Number.parseInt(versionInput, 10);
	const expiresAt = Number.parseInt(expiresInput, 36);
	if (
		!Number.isInteger(sessionVersion) ||
		!Number.isFinite(expiresAt) ||
		expiresAt <= Math.floor(Date.now() / 1000)
	) {
		return undefined;
	}

	const account = await findDevelopmentAccountById(userId);
	if (!account || account.sessionVersion !== sessionVersion) return undefined;

	const expected = await sign(
		`${userId}.${versionInput}.${expiresInput}`,
		DEVELOPMENT_SESSION_SIGNING_SECRET
	);
	return equalConstantTime(signature, expected)
		? { id: account.id, username: account.username, sessionVersion: account.sessionVersion }
		: undefined;
}

export async function createSession(
	platform: App.Platform | undefined,
	user: AuthenticatedUser
): Promise<string> {
	const database = platform?.env.DB;
	if (database && !isDevelopmentUserId(user.id)) {
		const token = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));
		const now = Date.now();
		await database.batch([
			database.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
			database
				.prepare(
					`INSERT INTO sessions (token_hash, user_id, session_version, expires_at, created_at)
					 VALUES (?, ?, ?, ?, ?)`
				)
				.bind(
					await sha256(token),
					user.id,
					user.sessionVersion,
					now + authPolicy.session.durationMilliseconds,
					now
				)
		]);
		return token;
	}

	if (dev && isDevelopmentUserId(user.id)) return createDevelopmentSession(user);
	throw new Error('D1 authentication is not configured');
}

export async function getAuthenticatedUser(
	cookies: Cookies,
	platform: App.Platform | undefined
): Promise<AuthenticatedUser | undefined> {
	const token = cookies.get(sessionCookie);
	if (!token) return undefined;

	const database = platform?.env.DB;
	if (database) {
		try {
			const row = await database
				.prepare(
					`SELECT users.id, users.username, users.session_version
					 FROM sessions JOIN users ON users.id = sessions.user_id
					 WHERE sessions.token_hash = ? AND sessions.expires_at > ?
					 AND sessions.session_version = users.session_version`
				)
				.bind(await sha256(token), Date.now())
				.first<SessionRow>();
			if (row) {
				return { id: row.id, username: row.username, sessionVersion: row.session_version };
			}
		} catch (error) {
			if (!dev) throw error;
		}
	}

	return dev && token.startsWith('dev.') ? readDevelopmentSession(token) : undefined;
}

export async function deleteSession(
	platform: App.Platform | undefined,
	token: string | undefined
): Promise<void> {
	const database = platform?.env.DB;
	if (!database || !token || token.startsWith('dev.')) return;
	await database
		.prepare('DELETE FROM sessions WHERE token_hash = ?')
		.bind(await sha256(token))
		.run();
}
