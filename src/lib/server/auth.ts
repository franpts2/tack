export { authenticateAccount } from './auth/accounts';
export {
	authIsConfigured,
	developmentAccount,
	developmentUserId,
	isDevelopmentUserId,
	normalizeUsername,
	sessionCookie,
	sessionCookieOptions
} from './auth/configuration';
export { changePassword, resetPasswordWithRecoveryCode } from './auth/passwords';
export type { PasswordChangeFailure, PasswordChangeResult } from './auth/passwords';
export {
	clearLoginAttempts,
	consumeLoginAttempt,
	consumePasswordResetAttempt,
	consumeRegistrationAttempt
} from './auth/rate-limit';
export { createRecoveryCode, normalizeRecoveryCode } from './auth/recovery-code';
export { registerAccount } from './auth/registration';
export type { RegistrationFailure, RegistrationResult } from './auth/registration';
export { createSession, deleteSession, getAuthenticatedUser } from './auth/sessions';
export type { AuthenticatedUser } from './auth/types';
