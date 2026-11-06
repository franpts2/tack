import { z } from 'zod';
import { authPolicy } from '../auth-policy.js';
import { normalizeRecoveryCode } from './recovery-code';

const passwordMaxMessage = `Password cannot exceed ${authPolicy.password.maxLength} characters.`;

const loginUsername = z
	.string()
	.max(authPolicy.username.maxSubmittedLength, 'Username is too long.')
	.transform((value) => value.trim().toLowerCase())
	.refine((value) => value.length > 0, { message: 'Enter your username.' });

const loginPassword = z
	.string()
	.min(1, 'Enter your password.')
	.max(authPolicy.password.maxLength, passwordMaxMessage);

const registrationUsername = z
	.string()
	.max(authPolicy.username.maxSubmittedLength, 'Username is too long.')
	.transform((value) => value.trim().toLowerCase())
	.refine((value) => authPolicy.username.pattern.test(value), {
		message: 'Use 3–32 letters, numbers, hyphens or underscores.'
	});

const registrationPassword = z
	.string()
	.min(
		authPolicy.password.minLength,
		`Password must be at least ${authPolicy.password.minLength} characters.`
	)
	.max(authPolicy.password.maxLength, passwordMaxMessage);

export const loginSchema = z.object({
	username: loginUsername,
	password: loginPassword
});

export const registrationSchema = z
	.object({
		username: registrationUsername,
		password: registrationPassword,
		confirmPassword: z.string().max(authPolicy.password.maxLength, passwordMaxMessage)
	})
	.refine((value) => value.password === value.confirmPassword, {
		message: 'Passwords do not match.',
		path: ['confirmPassword']
	});

export const passwordResetSchema = z
	.object({
		username: loginUsername,
		recoveryCode: z
			.string()
			.min(1, 'Enter your recovery code.')
			.max(authPolicy.recoveryCode.maxSubmittedLength, 'Recovery code is too long.')
			.refine((value) => normalizeRecoveryCode(value) !== undefined, {
				message: 'Enter a valid recovery code.'
			}),
		password: registrationPassword,
		confirmPassword: z.string().max(authPolicy.password.maxLength, passwordMaxMessage)
	})
	.refine((value) => value.password === value.confirmPassword, {
		message: 'Passwords do not match.',
		path: ['confirmPassword']
	});

export const changePasswordSchema = z
	.object({
		currentPassword: z
			.string()
			.min(1, 'Enter your current password.')
			.max(authPolicy.password.maxLength, passwordMaxMessage),
		password: registrationPassword,
		confirmPassword: z.string().max(authPolicy.password.maxLength, passwordMaxMessage)
	})
	.refine((value) => value.password === value.confirmPassword, {
		message: 'Passwords do not match.',
		path: ['confirmPassword']
	});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegistrationInput = z.infer<typeof registrationSchema>;
export type PasswordResetInput = z.infer<typeof passwordResetSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export function toFieldErrors(
	issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>
): Record<string, string> {
	const errors: Record<string, string> = {};
	for (const issue of issues) {
		const field = issue.path[0];
		if (typeof field === 'string' && !(field in errors)) errors[field] = issue.message;
	}
	return errors;
}
