# Contributing

## Workflow

1. Use Node.js 24 and install dependencies with `npm ci`.
2. Keep changes focused and preserve unrelated worktree changes.
3. Add tests at the lowest boundary that demonstrates the behavior.
4. Run `npm run verify` before opening a pull request.
5. Explain schema, migration, security, or operational effects in the pull request.

## Code Boundaries

- Keep domain types in `src/lib/board.ts` free of persistence and UI concerns.
- Put interactive canvas bounds in `src/lib/workspace-policy.ts` and persisted-data validation in
  `src/lib/workspace-schema.ts`.
- Keep wire-format types and decoders in `src/lib/workspace-contract.ts`.
- Keep server-only authentication and storage code under `src/lib/server`.
- Keep browser transport and synchronization code under `src/lib/client`.
- Route files should translate HTTP input and output; business rules belong in library modules.

Avoid compatibility branches unless persisted data, deployed behavior, or an external consumer
requires them. Version persisted schema changes explicitly and document the migration path in
`docs/architecture.md`.

## Tests

- Domain invariants and geometry belong in fast unit tests.
- D1 queries, revisions, sessions, and rate limits belong in Cloudflare pool tests.
- HTTP handlers need malformed-input and failure-path coverage.
- Browser behavior should be tested at the browser boundary when it cannot be represented by the
  synchronization state machine or domain functions.

Tests must not depend on execution order or production resources. Use the migration helper and
isolated fixture identities in `test/`.

## Generated Files

`worker-configuration.d.ts` is committed so editors and CI use the same Cloudflare bindings. Do not
edit it manually. Run `npm run gen` after changing `wrangler.jsonc`; read-only checks use
`npm run gen:check` and fail on drift.
