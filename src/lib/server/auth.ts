import { dev } from '$app/environment';
import type { Cookies } from '@sveltejs/kit';
import { authPolicy } from './auth-policy.js';

export const sessionCookie = 'tack_session';
export const developmentUserId = 'development-janedoe';
export const developmentAccount = {
	username: 'janedoe',
	password: 'Tack-Janedoe-Dev-2026!'
} as const;

const DEVELOPMENT_SESSION_SIGNING_SECRET = 'tack-development-session-secret';

export interface AuthenticatedUser {
	id: string;
	username: string;
	sessionVersion: number;
}

interface UserRow {
	id: string;
	username: string;
	password_salt: string;
	password_hash: string;
	password_iterations: number;
	session_version: number;
}

interface SessionRow {
	id: string;
	username: string;
	session_version: number;
}

export function authIsConfigured(platform: App.Platform | undefined): boolean {
	return Boolean(platform?.env.DB) || dev;
}

export function normalizeUsername(value: string): string | undefined {
	const username = value.trim().toLowerCase();
	return authPolicy.username.pattern.test(username) ? username : undefined;
}

function encodeBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
	const base64 = value.replaceAll('-', '+').replaceAll('_', '/');
	const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index += 1) {
		bytes[index] = binary.charCodeAt(index);
	}
	return bytes;
}

const FALLBACK_PASSWORD_RECORD = Object.freeze({
	salt: encodeBase64Url(new Uint8Array(authPolicy.password.pbkdf2.saltLengthBytes)),
	hash: encodeBase64Url(new Uint8Array(authPolicy.password.pbkdf2.derivedKeyLengthBytes)),
	iterations: authPolicy.password.pbkdf2.iterations
});

async function sha256(value: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
	return encodeBase64Url(new Uint8Array(digest));
}

async function sign(value: string, secret: string): Promise<string> {
	const key = await crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
	return encodeBase64Url(new Uint8Array(signature));
}

function equalConstantTime(left: string, right: string): boolean {
	const leftBytes = new TextEncoder().encode(left);
	const rightBytes = new TextEncoder().encode(right);
	let difference = leftBytes.length ^ rightBytes.length;
	for (let index = 0; index < Math.max(leftBytes.length, rightBytes.length); index += 1) {
		difference |= leftBytes[index % leftBytes.length] ^ rightBytes[index % rightBytes.length];
	}
	return difference === 0;
}

async function derivePassword(password: string, salt: string, iterations: number): Promise<string> {
	if (
		!Number.isInteger(iterations) ||
		iterations < 1 ||
		iterations > authPolicy.password.pbkdf2.iterations
	) {
		throw new Error('Unsupported password iteration count');
	}
	const key = await crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(password),
		'PBKDF2',
		false,
		['deriveBits']
	);
	const bits = await crypto.subtle.deriveBits(
		{
			name: 'PBKDF2',
			hash: 'SHA-256',
			iterations,
			salt: decodeBase64Url(salt)
		},
		key,
		authPolicy.password.pbkdf2.derivedKeyLengthBytes * 8
	);
	return encodeBase64Url(new Uint8Array(bits));
}

async function devPasswordMatches(password: string): Promise<boolean> {
	const [input, expected] = await Promise.all([
		sha256(password),
		sha256(developmentAccount.password)
	]);
	return equalConstantTime(input, expected);
}

export async function authenticateAccount(
	platform: App.Platform | undefined,
	usernameInput: string,
	password: string
): Promise<AuthenticatedUser | undefined> {
	const username = normalizeUsername(usernameInput);
	if (!username) return undefined;

	let user: UserRow | null = null;
	const database = platform?.env.DB;
	if (database) {
		try {
			user = await database
				.prepare(
					`SELECT id, username, password_salt, password_hash, password_iterations, session_version
					 FROM users WHERE username = ?`
				)
				.bind(username)
				.first<UserRow>();
		} catch (error) {
			if (!dev) throw error;
		}
	}

	if (user) {
		const passwordHash = await derivePassword(
			password,
			user.password_salt,
			user.password_iterations
		);
		return equalConstantTime(passwordHash, user.password_hash)
			? { id: user.id, username: user.username, sessionVersion: user.session_version }
			: undefined;
	}

	if (dev && username === developmentAccount.username && (await devPasswordMatches(password))) {
		return { id: developmentUserId, username, sessionVersion: 1 };
	}

	await derivePassword(
		password,
		FALLBACK_PASSWORD_RECORD.salt,
		FALLBACK_PASSWORD_RECORD.iterations
	).then((hash) => equalConstantTime(hash, FALLBACK_PASSWORD_RECORD.hash));
	return undefined;
}

function createDevSession(user: AuthenticatedUser): Promise<string> {
	const expiresAt = Math.floor(Date.now() / 1000) + authPolicy.session.durationSeconds;
	const payload = `${user.username}.${expiresAt.toString(36)}`;
	return sign(payload, DEVELOPMENT_SESSION_SIGNING_SECRET).then(
		(signature) => `dev.${payload}.${signature}`
	);
}

async function readDevSession(token: string): Promise<AuthenticatedUser | undefined> {
	const [prefix, usernameInput, expiresInput, signature, extra] = token.split('.');
	const username = normalizeUsername(usernameInput ?? '');
	if (
		prefix !== 'dev' ||
		username !== developmentAccount.username ||
		!expiresInput ||
		!signature ||
		extra
	) {
		return undefined;
	}
	const expiresAt = Number.parseInt(expiresInput, 36);
	if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return undefined;
	const expected = await sign(`${username}.${expiresInput}`, DEVELOPMENT_SESSION_SIGNING_SECRET);
	return equalConstantTime(signature, expected)
		? { id: developmentUserId, username, sessionVersion: 1 }
		: undefined;
}

export async function createSession(
	platform: App.Platform | undefined,
	user: AuthenticatedUser
): Promise<string> {
	const database = platform?.env.DB;
	if (database && user.id !== developmentUserId) {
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

	if (dev && user.id === developmentUserId) return createDevSession(user);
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

	return dev && token.startsWith('dev.') ? readDevSession(token) : undefined;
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

export function sessionCookieOptions(secure: boolean) {
	return {
		path: '/',
		httpOnly: true,
		sameSite: 'strict' as const,
		secure,
		maxAge: authPolicy.session.durationSeconds
	};
}
