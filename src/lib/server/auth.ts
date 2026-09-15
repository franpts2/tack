import { env } from '$env/dynamic/private';
import type { Cookies } from '@sveltejs/kit';

export const sessionCookie = 'tack_session';
const sessionLifetime = 60 * 60 * 24 * 30;

interface AuthConfig {
	password: string;
	sessionSecret: string;
}

export function getAuthConfig(platform: App.Platform | undefined): AuthConfig | undefined {
	const password = platform?.env.TACK_PASSWORD ?? env.TACK_PASSWORD;
	const sessionSecret = platform?.env.TACK_SESSION_SECRET ?? env.TACK_SESSION_SECRET;
	if (!password || !sessionSecret) return undefined;
	return { password, sessionSecret };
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

function equalConstantTime(left: string, right: string): boolean {
	const leftBytes = new TextEncoder().encode(left);
	const rightBytes = new TextEncoder().encode(right);
	let difference = leftBytes.length ^ rightBytes.length;
	for (let index = 0; index < Math.max(leftBytes.length, rightBytes.length); index += 1) {
		difference |= leftBytes[index % leftBytes.length] ^ rightBytes[index % rightBytes.length];
	}
	return difference === 0;
}

export async function passwordMatches(input: string, expected: string): Promise<boolean> {
	const digest = async (value: string) =>
		encodeBase64Url(
			new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
		);
	const [inputHash, expectedHash] = await Promise.all([digest(input), digest(expected)]);
	return equalConstantTime(inputHash, expectedHash);
}

export async function createSessionToken(secret: string): Promise<string> {
	const expiresAt = Math.floor(Date.now() / 1000) + sessionLifetime;
	const payload = expiresAt.toString(36);
	return `${payload}.${await sign(payload, secret)}`;
}

export async function verifySessionToken(
	token: string | undefined,
	secret: string
): Promise<boolean> {
	if (!token) return false;
	const [payload, signature, extra] = token.split('.');
	if (!payload || !signature || extra) return false;
	const expiresAt = Number.parseInt(payload, 36);
	if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return false;
	return equalConstantTime(signature, await sign(payload, secret));
}

export async function isAuthenticated(
	cookies: Cookies,
	platform: App.Platform | undefined
): Promise<boolean> {
	const config = getAuthConfig(platform);
	return config ? verifySessionToken(cookies.get(sessionCookie), config.sessionSecret) : false;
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
