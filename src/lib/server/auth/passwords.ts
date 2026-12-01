import { dev } from '$app/environment';
import { authPolicy } from '../auth-policy.js';
import { authenticateAccount } from './accounts';
import { isDevelopmentUserId, normalizeUsername } from './configuration';
import { createPasswordRecord, equalConstantTime, sha256 } from './crypto';
import type { PasswordRecord } from './crypto';
import { findDevelopmentAccountByName, updateDevelopmentPassword } from './development-accounts';
import { createRecoveryCode, hashRecoveryCode, normalizeRecoveryCode } from './recovery-code';
import type { AuthenticatedUser } from './types';

export type PasswordChangeFailure = 'invalid-credentials' | 'invalid-password' | 'unavailable';

export type PasswordChangeResult =
	{ user: AuthenticatedUser; recoveryCode: string } | { failure: PasswordChangeFailure };

interface RecoveryRow {
	id: string;
	username: string;
	recovery_code_hash: string | null;
	session_version: number;
}

interface PreparedPassword {
	password: PasswordRecord;
	recoveryCode: string;
	recoveryCodeHash: string;
}

async function preparePassword(password: string): Promise<PreparedPassword> {
	const recoveryCode = createRecoveryCode();
	const [record, recoveryCodeHash] = await Promise.all([
		createPasswordRecord(password),
		hashRecoveryCode(recoveryCode)
	]);
	return { password: record, recoveryCode, recoveryCodeHash };
}

function passwordIsValid(password: string): boolean {
	return (
		password.length >= authPolicy.password.minLength &&
		password.length <= authPolicy.password.maxLength
	);
}

export async function resetPasswordWithRecoveryCode(
	platform: App.Platform | undefined,
	usernameInput: string,
	recoveryCodeInput: string,
	newPassword: string
): Promise<PasswordChangeResult> {
	if (!passwordIsValid(newPassword)) return { failure: 'invalid-password' };

	const username = normalizeUsername(usernameInput);
	const recoveryCode = normalizeRecoveryCode(recoveryCodeInput);
	if (!username || !recoveryCode) return { failure: 'invalid-credentials' };

	const submittedHash = await sha256(recoveryCode);
	const database = platform?.env.DB;
	if (database) {
		try {
			const row = await database
				.prepare(
					`SELECT id, username, recovery_code_hash, session_version
					 FROM users WHERE username = ?`
				)
				.bind(username)
				.first<RecoveryRow>();
			if (
				!row ||
				!row.recovery_code_hash ||
				!equalConstantTime(submittedHash, row.recovery_code_hash)
			) {
				return { failure: 'invalid-credentials' };
			}

			const prepared = await preparePassword(newPassword);
			const result = await database.batch([
				database
					.prepare(
						`UPDATE users SET
						 password_salt = ?, password_hash = ?, password_iterations = ?,
						 recovery_code_hash = ?, session_version = session_version + 1
						 WHERE id = ? AND session_version = ? AND recovery_code_hash = ?`
					)
					.bind(
						prepared.password.salt,
						prepared.password.hash,
						prepared.password.iterations,
						prepared.recoveryCodeHash,
						row.id,
						row.session_version,
						row.recovery_code_hash
					),
				database
					.prepare('DELETE FROM sessions WHERE user_id = ? AND session_version = ?')
					.bind(row.id, row.session_version)
			]);
			if (result[0]?.meta.changes !== 1) return { failure: 'invalid-credentials' };

			return {
				user: { id: row.id, username: row.username, sessionVersion: row.session_version + 1 },
				recoveryCode: prepared.recoveryCode
			};
		} catch (error) {
			if (!dev) throw error;
		}
	}

	if (dev) {
		const account = await findDevelopmentAccountByName(username);
		if (
			!account ||
			!account.recoveryCodeHash ||
			!equalConstantTime(submittedHash, account.recoveryCodeHash)
		) {
			return { failure: 'invalid-credentials' };
		}

		const prepared = await preparePassword(newPassword);
		const sessionVersion = await updateDevelopmentPassword(
			account.id,
			prepared.password,
			prepared.recoveryCodeHash
		);
		if (sessionVersion === undefined) return { failure: 'invalid-credentials' };
		return {
			user: { id: account.id, username: account.username, sessionVersion },
			recoveryCode: prepared.recoveryCode
		};
	}

	return { failure: 'unavailable' };
}

export async function changePassword(
	platform: App.Platform | undefined,
	user: AuthenticatedUser,
	currentPassword: string,
	newPassword: string
): Promise<PasswordChangeResult> {
	if (!passwordIsValid(newPassword)) return { failure: 'invalid-password' };

	const authenticated = await authenticateAccount(platform, user.username, currentPassword);
	if (!authenticated || authenticated.id !== user.id) {
		return { failure: 'invalid-credentials' };
	}

	const prepared = await preparePassword(newPassword);
	const database = platform?.env.DB;
	if (database && !isDevelopmentUserId(user.id)) {
		try {
			const result = await database.batch([
				database
					.prepare(
						`UPDATE users SET
						 password_salt = ?, password_hash = ?, password_iterations = ?,
						 recovery_code_hash = ?, session_version = session_version + 1
						 WHERE id = ? AND session_version = ?`
					)
					.bind(
						prepared.password.salt,
						prepared.password.hash,
						prepared.password.iterations,
						prepared.recoveryCodeHash,
						user.id,
						user.sessionVersion
					),
				database
					.prepare('DELETE FROM sessions WHERE user_id = ? AND session_version = ?')
					.bind(user.id, user.sessionVersion)
			]);
			if (result[0]?.meta.changes !== 1) return { failure: 'invalid-credentials' };

			return {
				user: { ...user, sessionVersion: user.sessionVersion + 1 },
				recoveryCode: prepared.recoveryCode
			};
		} catch (error) {
			if (!dev) throw error;
		}
	}

	if (dev) {
		const sessionVersion = await updateDevelopmentPassword(
			user.id,
			prepared.password,
			prepared.recoveryCodeHash
		);
		if (sessionVersion === undefined) return { failure: 'invalid-credentials' };
		return {
			user: { ...user, sessionVersion },
			recoveryCode: prepared.recoveryCode
		};
	}

	return { failure: 'unavailable' };
}
