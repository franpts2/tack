import { dev } from '$app/environment';
import { authPolicy } from '../auth-policy.js';
import { developmentAccount, developmentUserId, normalizeUsername } from './configuration';
import { derivePassword, encodeBase64Url, equalConstantTime, sha256 } from './crypto';
import type { AuthenticatedUser } from './types';

interface UserRow {
	id: string;
	username: string;
	password_salt: string;
	password_hash: string;
	password_iterations: number;
	session_version: number;
}

const fallbackPasswordRecord = Object.freeze({
	salt: encodeBase64Url(new Uint8Array(authPolicy.password.pbkdf2.saltLengthBytes)),
	hash: encodeBase64Url(new Uint8Array(authPolicy.password.pbkdf2.derivedKeyLengthBytes)),
	iterations: authPolicy.password.pbkdf2.iterations
});

async function developmentPasswordMatches(password: string): Promise<boolean> {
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

	if (
		dev &&
		username === developmentAccount.username &&
		(await developmentPasswordMatches(password))
	) {
		return { id: developmentUserId, username, sessionVersion: 1 };
	}

	await derivePassword(
		password,
		fallbackPasswordRecord.salt,
		fallbackPasswordRecord.iterations
	).then((hash) => equalConstantTime(hash, fallbackPasswordRecord.hash));
	return undefined;
}
