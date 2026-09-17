# Tack

A private spatial board for organizing thoughts with sticky notes and flexible sections.

## Stack

- SvelteKit 2 and Svelte 5 with TypeScript
- Cloudflare Workers and D1
- Tailwind CSS, ESLint, and Prettier
- Vitest with the Cloudflare Workers test pool

See [`docs/architecture.md`](docs/architecture.md) for the request flow, module boundaries, data
model, and deliberate scale limits.

## Requirements

- Node.js 24
- npm 11
- A Cloudflare account and Wrangler login for D1 or deployment work

The supported versions are enforced by `package.json` and `.npmrc`.

## Development

Install the locked dependencies and start the development server:

```sh
npm ci
npm run dev
```

The local fallback account is:

```text
Username: janedoe
Password: Tack-Janedoe-Dev-2026!
```

Its workspace is held in process memory and resets when the development server restarts. The
fallback account and password are disabled in production.

To exercise D1 locally, apply the migrations first:

```sh
npx wrangler d1 migrations apply tack-db --local
```

## Commands

| Command           | Purpose                                                   |
| ----------------- | --------------------------------------------------------- |
| `npm run dev`     | Start the local Vite server                               |
| `npm run preview` | Build and run the generated Worker locally                |
| `npm test`        | Run domain, synchronization, authentication, and D1 tests |
| `npm run check`   | Verify generated Worker types and run Svelte type checks  |
| `npm run lint`    | Check formatting and lint rules                           |
| `npm run build`   | Verify generated types and build the Worker               |
| `npm run verify`  | Run the complete pre-merge verification suite             |
| `npm run gen`     | Regenerate committed Worker binding types                 |

Run `npm run format` to apply the repository formatting rules. After changing bindings in
`wrangler.jsonc`, run `npm run gen` and commit the generated type changes.

## Account Management

Apply migrations before managing accounts in a new environment:

```sh
npx wrangler d1 migrations apply tack-db --local
npx wrangler d1 migrations apply tack-db --remote
```

Create an account with a hidden password prompt:

```sh
npm run user:create -- johndoe --remote
```

Rotate a password or revoke all active sessions:

```sh
npm run user:password -- johndoe --remote
npm run user:revoke -- johndoe --remote
```

Every account command requires an explicit `--local` or `--remote` target. Remote changes show the
target account and database and require typed confirmation. Password changes revoke all active
sessions.

## Deployment

Pull requests run `npm run verify`. Changes pushed to `main` are verified again, then pending D1
migrations are applied and the Worker is deployed. Configure these GitHub Actions secrets:

- `CLOUDFLARE_API_TOKEN` with Workers Scripts Write and D1 Write permissions
- `CLOUDFLARE_ACCOUNT_ID` for the deployment account

To deploy manually:

```sh
npx wrangler login
npx wrangler d1 migrations apply tack-db --remote
npm run deploy
```

Database migrations must remain backward compatible with the currently deployed Worker because a
migration can succeed before a deployment fails.

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before changing domain boundaries, persistence, or
authentication. Report security concerns according to [`SECURITY.md`](SECURITY.md).
