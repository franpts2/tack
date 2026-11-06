# Architecture

## Overview

Tack is a SvelteKit application built as a Cloudflare Worker. D1 stores accounts, hashed sessions,
hashed recovery codes, login-attempt buckets, and one revisioned JSON workspace per user. Accounts
are created by public registration or by the account CLI. The browser edits a local workspace and
sends debounced full snapshots with optimistic concurrency.

## Request Flow

1. `src/hooks.server.ts` authenticates every route except `/login`, `/register`, and `/forgot-password`.
2. Browser requests without a session redirect to `/login`; API requests receive `401`.
3. `/register` validates and rate-limits the request, creates the account, and returns its recovery code.
4. `/forgot-password` verifies a recovery code, rotates the password and code, and revokes old sessions.
5. `/account` verifies the current password, rotates both secrets, and issues a replacement session.
6. `src/routes/+page.server.ts` loads or initializes the authenticated user's workspace.
7. `src/routes/+page.svelte` owns the interactive canvas state.
8. `WorkspaceSync` snapshots dirty state and calls `PUT /api/workspace` after a debounce.
9. The API validates the shared wire contract and writes only when the expected D1 revision matches.
10. Duplicate retries are idempotent; divergent stale writes return a conflict and require reload.

## Module Boundaries

| Area               | Modules                              | Responsibility                                                                  |
| ------------------ | ------------------------------------ | ------------------------------------------------------------------------------- |
| Domain model       | `src/lib/board.ts`                   | Type definitions and closed value sets                                          |
| Domain policy      | `src/lib/workspace-policy.ts`        | Counts, lengths, geometry, and viewport limits                                  |
| Runtime schema     | `src/lib/workspace-schema.ts`        | Strict API validation and legacy persisted-row recognition                      |
| Domain behavior    | `src/lib/board-layout.ts`            | Projection, layout mutation, and viewport fitting                               |
| Initialization     | `src/lib/initial-workspace.ts`       | Seed workspace and legacy normalization                                         |
| Wire contract      | `src/lib/workspace-contract.ts`      | API types, error codes, and runtime decoders                                    |
| Client persistence | `src/lib/client/`                    | HTTP transport and save state machine                                           |
| Authentication     | `src/lib/server/auth/`               | Registration, recovery, password changes, validation, sessions, and rate limits |
| Workspace storage  | `src/lib/server/workspace.ts`        | D1 initialization, serialization, and revision writes                           |
| HTTP adapters      | `src/routes/`, `src/hooks.server.ts` | Request parsing, authentication gates, and responses                            |

`src/lib/server/auth.ts` is a stable barrel for route imports. Internal authentication modules stay
small so changes to rate limiting do not require navigating session or password code.

## Workspace Invariants

The current persisted schema is version `1`. A valid workspace has at least one board, a resolvable
active board, unique IDs at each scope, finite geometry, and no note references to missing sections.
The one-megabyte request limit bounds user-controlled content. Interactive canvas operations use a
separate geometry policy so rendering arithmetic stays finite without rewriting legacy values.

Incoming API data is strict and rejects unknown properties. Existing version 1 D1 rows use a
broader reader followed by normalization so identities and references written by older releases can
be repaired and unknown fields stripped without mutating the parsed value or truncating content.

The `mr-division` board is recovery content and is always restored and protected by normalization.
That is product policy, not a database constraint.

## Persistence Tradeoffs

A full workspace is one JSON value with a one-megabyte request limit. This keeps reads, conflict
handling, and backup straightforward for a small private board. It is not intended for unbounded
collaboration or very large workspaces. Move notes and sections to normalized tables or an
operation log before adding real-time multi-user editing, partial loading, or substantially higher
limits.

Production uses D1. Development accounts created at `/register`, along with the built-in `janedoe`
identity and every development workspace, use per-process memory and reset on restart so local setup
does not require a database.

Each account stores a nullable `recovery_code_hash`. Registration and every password change write a
fresh one-time recovery code hash; existing rows stay valid with `NULL` until their next password
change, which issues a code.

## Security Model

- Sign-in, registration, and recovery fields are validated with Zod schemas derived from the shared auth policy.
- Passwords are salted PBKDF2-SHA256 records created by registration or the account CLI.
- Recovery codes are 128-bit random values; only SHA-256 hashes are stored, and each code is consumed on use.
- Session tokens are random; only SHA-256 token hashes are stored in D1.
- Cookies are `HttpOnly`, `SameSite=Strict`, and `Secure` over HTTPS.
- Password resets and changes increment `session_version` and delete existing sessions.
- Login attempts are bounded per client and per client-account pair.
- Registration and password-reset attempts are bounded separately, in their own rate-limit buckets.
- Request bodies are streamed through explicit byte limits before parsing.

## Verification

`npm run verify` runs unit, integration, and Playwright browser tests followed by generated-type
drift checks, Svelte type checks, formatting, ESLint, and a production build. Pull requests run the
same command in GitHub Actions. Browser coverage exercises registration, recovery-code reset,
signed-in password changes, authentication, the core board-content lifecycle, drag and resize
interactions, persistence after reload, and responsive mobile controls
in development mode. Cloudflare pool integration tests separately cover D1-backed persistence and
authentication behavior.
