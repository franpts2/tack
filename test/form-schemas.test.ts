import { describe, expect, it } from 'vitest';
import { loginSchema, registrationSchema, toFieldErrors } from '$lib/server/auth/form-schemas';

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
});
