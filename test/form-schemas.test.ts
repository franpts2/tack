import { describe, expect, it } from 'vitest';
import {
	changePasswordSchema,
	loginSchema,
	passwordResetSchema,
	registrationSchema,
	toFieldErrors
} from '$lib/server/auth/form-schemas';

const password = 'Correct-Horse-Battery-Staple';

describe('auth form schemas', () => {
	it('normalizes registration usernames before validating them', () => {
		const result = registrationSchema.safeParse({
			username: '  JaneDoe_1  ',
			password,
			confirmPassword: password
		});

		expect(result.success).toBe(true);
		if (result.success) expect(result.data.username).toBe('janedoe_1');
	});

	it('returns field-level registration errors', () => {
		const result = registrationSchema.safeParse({
			username: 'x',
			password: 'short',
			confirmPassword: 'different'
		});

		expect(result.success).toBe(false);
		if (result.success) return;

		const errors = toFieldErrors(result.error.issues);
		expect(errors.username).toMatch(/3–32/);
		expect(errors.password).toMatch(/at least 8/);
		expect(errors.confirmPassword).toMatch(/do not match/);
	});

	it('accepts passwords at the minimum length', () => {
		const result = registrationSchema.safeParse({
			username: 'janedoe',
			password: 'Tack-8ch',
			confirmPassword: 'Tack-8ch'
		});

		expect(result.success).toBe(true);
	});

	it('accepts uppercase credentials when signing in', () => {
		const result = loginSchema.safeParse({
			username: '  JaneDoe  ',
			password: 'short'
		});

		expect(result.success).toBe(true);
		if (result.success) {
			expect(result.data.username).toBe('janedoe');
			expect(result.data.password).toBe('short');
		}
	});

	it('requires a username and password when signing in', () => {
		const result = loginSchema.safeParse({ username: '  ', password: '' });
		expect(result.success).toBe(false);
		if (result.success) return;

		const errors = toFieldErrors(result.error.issues);
		expect(errors.username).toBe('Enter your username.');
		expect(errors.password).toBe('Enter your password.');
	});

	it('validates password reset forms', () => {
		const valid = passwordResetSchema.safeParse({
			username: '  JaneDoe ',
			recoveryCode: 'ABCD-EF01-2345-6789-ABCD-EF01-2345-6789',
			password,
			confirmPassword: password
		});
		expect(valid.success).toBe(true);
		if (valid.success) expect(valid.data.username).toBe('janedoe');

		const invalid = passwordResetSchema.safeParse({
			username: 'janedoe',
			recoveryCode: 'not-a-code',
			password,
			confirmPassword: `${password}-other`
		});
		expect(invalid.success).toBe(false);
		if (invalid.success) return;

		const errors = toFieldErrors(invalid.error.issues);
		expect(errors.recoveryCode).toMatch(/valid recovery code/);
		expect(errors.confirmPassword).toMatch(/do not match/);
	});

	it('validates password change forms', () => {
		const result = changePasswordSchema.safeParse({
			currentPassword: '',
			password,
			confirmPassword: password
		});
		expect(result.success).toBe(false);
		if (result.success) return;

		const errors = toFieldErrors(result.error.issues);
		expect(errors.currentPassword).toBe('Enter your current password.');
	});
});
