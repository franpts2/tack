import { authPolicy } from '../auth-policy.js';

export function encodeBase64Url(bytes: Uint8Array): string {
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

export async function sha256(value: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
	return encodeBase64Url(new Uint8Array(digest));
}

export async function sign(value: string, secret: string): Promise<string> {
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

export function equalConstantTime(left: string, right: string): boolean {
	const leftBytes = new TextEncoder().encode(left);
	const rightBytes = new TextEncoder().encode(right);
	let difference = leftBytes.length ^ rightBytes.length;
	for (let index = 0; index < Math.max(leftBytes.length, rightBytes.length); index += 1) {
		difference |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
	}
	return difference === 0;
}

export interface PasswordRecord {
	salt: string;
	hash: string;
	iterations: number;
}

export async function createPasswordRecord(password: string): Promise<PasswordRecord> {
	const salt = encodeBase64Url(
		crypto.getRandomValues(new Uint8Array(authPolicy.password.pbkdf2.saltLengthBytes))
	);
	const hash = await derivePassword(password, salt, authPolicy.password.pbkdf2.iterations);
	return { salt, hash, iterations: authPolicy.password.pbkdf2.iterations };
}

export async function derivePassword(
	password: string,
	salt: string,
	iterations: number
): Promise<string> {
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
