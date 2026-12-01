import type { Cookies } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import {
	authenticateAccount,
	changePassword,
	consumePasswordResetAttempt,
	createSession,
	getAuthenticatedUser,
	registerAccount,
	resetPasswordWithRecoveryCode,
	sessionCookie
} from '$lib/server/auth';
import { platform } from './helpers';

const password = 'Correct-Horse-Battery-Staple';
const newPassword = 'New-Correct-Horse-Battery-Staple';

async function createAccount() {
	const username = `reset-${crypto.randomUUID().slice(0, 8)}`;
	const result = await registerAccount(platform, username, password);
	if (!('user' in result)) throw new Error('Could not create the test account');
	return { username, user: result.user, recoveryCode: result.recoveryCode };
}

function cookiesWithSession(token: string): Cookies {
	return {
		get: (name: string) => (name === sessionCookie ? token : undefined)
	} as Cookies;
}

describe('password recovery', () => {
	it('resets a password with a recovery code and revokes existing sessions', async () => {
		const { username, user, recoveryCode } = await createAccount();
		const token = await createSession(platform, user);

		const result = await resetPasswordWithRecoveryCode(
			platform,
			username,
			recoveryCode,
			newPassword
		);
		expect('user' in result).toBe(true);
		if (!('user' in result)) return;

		expect(result.user.sessionVersion).toBe(2);
		expect(result.recoveryCode).not.toBe(recoveryCode);
		await expect(authenticateAccount(platform, username, password)).resolves.toBeUndefined();
		await expect(authenticateAccount(platform, username, newPassword)).resolves.toEqual(
			result.user
		);
		await expect(
			getAuthenticatedUser(cookiesWithSession(token), platform)
		).resolves.toBeUndefined();
		await expect(
			resetPasswordWithRecoveryCode(platform, username, recoveryCode, 'Another-Password-123')
		).resolves.toEqual({ failure: 'invalid-credentials' });
	});

	it('rejects unknown accounts, wrong codes, and weak passwords', async () => {
		const { username, recoveryCode } = await createAccount();

		await expect(
			resetPasswordWithRecoveryCode(platform, 'missing-user', recoveryCode, newPassword)
		).resolves.toEqual({ failure: 'invalid-credentials' });
		await expect(
			resetPasswordWithRecoveryCode(
				platform,
				username,
				'0000-0000-0000-0000-0000-0000-0000-0000',
				newPassword
			)
		).resolves.toEqual({ failure: 'invalid-credentials' });
		await expect(
			resetPasswordWithRecoveryCode(platform, username, recoveryCode, 'short')
		).resolves.toEqual({ failure: 'invalid-password' });
	});

	it('changes a password after verifying the current one', async () => {
		const { username, user, recoveryCode } = await createAccount();
		const token = await createSession(platform, user);

		await expect(
			changePassword(platform, user, 'incorrect-password', newPassword)
		).resolves.toEqual({ failure: 'invalid-credentials' });

		const result = await changePassword(platform, user, password, newPassword);
		expect('user' in result).toBe(true);
		if (!('user' in result)) return;

		expect(result.user.sessionVersion).toBe(2);
		expect(result.recoveryCode).not.toBe(recoveryCode);
		await expect(authenticateAccount(platform, username, newPassword)).resolves.toEqual(
			result.user
		);
		await expect(
			getAuthenticatedUser(cookiesWithSession(token), platform)
		).resolves.toBeUndefined();
	});

	it('rate-limits password reset attempts separately', async () => {
		const clientId = `reset-client-${crypto.randomUUID()}`;
		const username = `reset-${crypto.randomUUID().slice(0, 8)}`;

		for (let attempt = 1; attempt <= 5; attempt += 1) {
			await expect(consumePasswordResetAttempt(platform, clientId, username)).resolves.toBe(true);
		}
		await expect(consumePasswordResetAttempt(platform, clientId, username)).resolves.toBe(false);
	});
});
