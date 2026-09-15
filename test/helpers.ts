import { env } from 'cloudflare:workers';

export const platform = { env } as unknown as App.Platform;

function encodeBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function seedUser(
	options: { id?: string; username?: string; password?: string } = {}
) {
	const suffix = crypto.randomUUID().slice(0, 8);
	const id = options.id ?? `test-user-${suffix}`;
	const username = options.username ?? `test-${suffix}`;
	const password = options.password ?? 'Correct-Horse-Battery-Staple';
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const key = await crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(password),
		'PBKDF2',
		false,
		['deriveBits']
	);
	const hash = await crypto.subtle.deriveBits(
		{ name: 'PBKDF2', hash: 'SHA-256', iterations: 1_000, salt },
		key,
		256
	);

	await env.DB.prepare(
		`INSERT INTO users (
			id, username, password_salt, password_hash, password_iterations, session_version, created_at
		) VALUES (?, ?, ?, ?, 1000, 1, ?)`
	)
		.bind(id, username, encodeBase64Url(salt), encodeBase64Url(new Uint8Array(hash)), Date.now())
		.run();

	return { id, username, password };
}
