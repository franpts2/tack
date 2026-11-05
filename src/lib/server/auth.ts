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
export {
	clearLoginAttempts,
	consumeLoginAttempt,
	consumeRegistrationAttempt
} from './auth/rate-limit';
export { registerAccount } from './auth/registration';
export type { RegistrationFailure, RegistrationResult } from './auth/registration';
export { createSession, deleteSession, getAuthenticatedUser } from './auth/sessions';
export type { AuthenticatedUser } from './auth/types';
