import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import type { Cookies } from '@sveltejs/kit';

export const sessionCookie = 'tack_session';
export const developmentAccount = {
	username: 'janedoe',
	password: 'Tack-Janedoe-Dev-2026!'
} as const;

const sessionLifetime = 60 * 60 * 24 * 30;
const usernamePattern = /^[a-z0-9][a-z0-9_-]{2,31}$/;

export interface AuthConfig {
	users: Record<string, string>;
	sessionSecret: string;
}

export function normalizeUsername(value: string): string | undefined {
	const username = value.trim().toLowerCase();
	return usernamePattern.test(username) ? username : undefined;
}

function parseUsers(value: string): Record<string, string> | undefined {
	try {
		const parsed: unknown = JSON.parse(value);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;

		const users: Record<string, string> = Object.create(null);
		for (const [key, password] of Object.entries(parsed)) {
			const username = normalizeUsername(key);
			if (
				!username ||
				typeof password !== 'string' ||
				password.length === 0 ||
				password.length > 256
			) {
				return undefined;
			}
			if (Object.hasOwn(users, username)) return undefined;
			users[username] = password;
		}
		return Object.keys(users).length > 0 ? users : undefined;
	} catch {
		return undefined;
	}
}

export function getAuthConfig(platform: App.Platform | undefined): AuthConfig | undefined {
	const configuredUsers = platform?.env.TACK_USERS ?? env.TACK_USERS;
	const users = configuredUsers
		? parseUsers(configuredUsers)
		: dev
			? { [developmentAccount.username]: developmentAccount.password }
			: undefined;
	const sessionSecret =
		platform?.env.TACK_SESSION_SECRET ??
		env.TACK_SESSION_SECRET ??
		(dev ? 'tack-development-session-secret' : undefined);
	if (!users || !sessionSecret) return undefined;
	return { users, sessionSecret };
}

function encodeBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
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

async function credentialTag(username: string, password: string, secret: string): Promise<string> {
	return sign(`account:${username}:${password}`, secret);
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

async function passwordMatches(input: string, expected: string): Promise<boolean> {
	const digest = async (value: string) =>
		encodeBase64Url(
			new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
		);
	const [inputHash, expectedHash] = await Promise.all([digest(input), digest(expected)]);
	return equalConstantTime(inputHash, expectedHash);
}

export async function authenticateAccount(
	usernameInput: string,
	password: string,
	users: Record<string, string>
): Promise<string | undefined> {
	const username = normalizeUsername(usernameInput);
	if (!username) return undefined;
	const accountExists = Object.hasOwn(users, username);
	const expectedPassword = accountExists ? users[username] : 'invalid-account-password';
	const matches = await passwordMatches(password, expectedPassword);
	return accountExists && matches ? username : undefined;
}

export async function createSessionToken(
	username: string,
	password: string,
	secret: string
): Promise<string> {
	const expiresAt = Math.floor(Date.now() / 1000) + sessionLifetime;
	const tag = await credentialTag(username, password, secret);
	const payload = `${username}.${expiresAt.toString(36)}.${tag}`;
	return `${payload}.${await sign(payload, secret)}`;
}

export async function verifySessionToken(
	token: string | undefined,
	config: AuthConfig
): Promise<string | undefined> {
	if (!token) return undefined;
	const [usernameInput, expiresInput, tag, signature, extra] = token.split('.');
	const username = normalizeUsername(usernameInput ?? '');
	if (!username || !expiresInput || !tag || !signature || extra) return undefined;
	const password = config.users[username];
	if (!password) return undefined;
	const expiresAt = Number.parseInt(expiresInput, 36);
	if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return undefined;
	const payload = `${username}.${expiresInput}.${tag}`;
	const [validSignature, currentTag] = await Promise.all([
		sign(payload, config.sessionSecret),
		credentialTag(username, password, config.sessionSecret)
	]);
	return equalConstantTime(signature, validSignature) && equalConstantTime(tag, currentTag)
		? username
		: undefined;
}

export async function getAuthenticatedUser(
	cookies: Cookies,
	platform: App.Platform | undefined
): Promise<string | undefined> {
	const config = getAuthConfig(platform);
	if (!config) return undefined;
	return verifySessionToken(cookies.get(sessionCookie), config);
}

export async function consumeLoginAttempt(
	platform: App.Platform | undefined,
	clientId: string
): Promise<boolean> {
	const namespace = platform?.env.WORKSPACE;
	if (!namespace) return true;
	const stub = namespace.get(namespace.idFromName(`login:${clientId}`));
	const response = await stub.fetch('https://workspace.internal/login-attempt', { method: 'POST' });
	if (dev && !response.ok) return true;
	if (response.status === 429) return false;
	if (!response.ok) throw new Error(`Login rate limit failed with ${response.status}`);
	return true;
}

export async function clearLoginAttempts(
	platform: App.Platform | undefined,
	clientId: string
): Promise<void> {
	const namespace = platform?.env.WORKSPACE;
	if (!namespace) return;
	const stub = namespace.get(namespace.idFromName(`login:${clientId}`));
	const response = await stub.fetch('https://workspace.internal/login-attempt', {
		method: 'DELETE'
	});
	if (!response.ok && !dev)
		throw new Error(`Login rate limit reset failed with ${response.status}`);
}

export function sessionCookieOptions(secure: boolean) {
	return {
		path: '/',
		httpOnly: true,
		sameSite: 'strict' as const,
		secure,
		maxAge: sessionLifetime
	};
}
