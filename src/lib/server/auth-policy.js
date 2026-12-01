const MILLISECONDS_PER_SECOND = 1_000;
const MILLISECONDS_PER_MINUTE = 60_000;
const MILLISECONDS_PER_HOUR = 60 * MILLISECONDS_PER_MINUTE;
const SECONDS_PER_DAY = 86_400;
const SESSION_DURATION_SECONDS = 30 * SECONDS_PER_DAY;

export const authPolicy = Object.freeze({
	username: Object.freeze({
		pattern: /^[a-z0-9][a-z0-9_-]{2,31}$/,
		maxSubmittedLength: 64
	}),
	password: Object.freeze({
		// Length-first policy: NIST SP 800-63B and OWASP both recommend a
		// minimum of 8 characters, long passphrases, and no composition rules.
		minLength: 8,
		maxLength: 256,
		pbkdf2: Object.freeze({
			iterations: 100_000,
			saltLengthBytes: 16,
			derivedKeyLengthBytes: 32
		})
	}),
	session: Object.freeze({
		durationSeconds: SESSION_DURATION_SECONDS,
		durationMilliseconds: SESSION_DURATION_SECONDS * MILLISECONDS_PER_SECOND
	}),
	loginRequest: Object.freeze({ maxBytes: 2_048 }),
	loginRateLimit: Object.freeze({
		windowMilliseconds: 10 * MILLISECONDS_PER_MINUTE,
		maxAttempts: Object.freeze({
			perClientAndUsername: 10,
			perClient: 50
		})
	}),
	registrationRequest: Object.freeze({ maxBytes: 4_096 }),
	registrationRateLimit: Object.freeze({
		windowMilliseconds: MILLISECONDS_PER_HOUR,
		maxAttempts: Object.freeze({
			perClientAndUsername: 3,
			perClient: 5
		})
	}),
	passwordResetRateLimit: Object.freeze({
		windowMilliseconds: 15 * MILLISECONDS_PER_MINUTE,
		maxAttempts: Object.freeze({
			perClientAndUsername: 5,
			perClient: 15
		})
	}),
	recoveryCode: Object.freeze({ maxSubmittedLength: 64 })
});
