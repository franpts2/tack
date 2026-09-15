CREATE TABLE users (
	id TEXT PRIMARY KEY,
	username TEXT NOT NULL UNIQUE COLLATE NOCASE,
	password_salt TEXT NOT NULL,
	password_hash TEXT NOT NULL,
	password_iterations INTEGER NOT NULL CHECK (password_iterations > 0),
	session_version INTEGER NOT NULL DEFAULT 1 CHECK (session_version > 0),
	created_at INTEGER NOT NULL
) STRICT;

CREATE TABLE sessions (
	token_hash TEXT PRIMARY KEY,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	session_version INTEGER NOT NULL,
	expires_at INTEGER NOT NULL,
	created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX sessions_user_id_idx ON sessions(user_id);
CREATE INDEX sessions_expires_at_idx ON sessions(expires_at);

CREATE TABLE workspaces (
	user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
	state_json TEXT NOT NULL CHECK (json_valid(state_json)),
	revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
	updated_at INTEGER NOT NULL
) STRICT;

CREATE TABLE login_attempts (
	client_key TEXT PRIMARY KEY,
	attempt_count INTEGER NOT NULL CHECK (attempt_count > 0),
	reset_at INTEGER NOT NULL
) STRICT;

CREATE INDEX login_attempts_reset_at_idx ON login_attempts(reset_at);
