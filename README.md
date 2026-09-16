# Tack

A minimal spatial board for organizing thoughts with sticky notes and flexible sections.

## Stack

- SvelteKit with TypeScript
- Tailwind CSS
- Cloudflare Workers
- Cloudflare D1
- ESLint and Prettier

## Development

Install dependencies and start the local development server:

```sh
npm install
npm run dev
```

The built-in development account is available when running the app locally:

```text
Username: janedoe
Password: Tack-Janedoe-Dev-2026!
```

Production accounts, sessions, login rate limits, and isolated workspaces are stored in D1.

## Account management

Create an account with a hidden password prompt:

```sh
npm run user:create -- johndoe --remote
```

Rotate a password or revoke all active sessions:

```sh
npm run user:password -- johndoe --remote
npm run user:revoke -- johndoe --remote
```

Password changes also revoke every active D1 session. Each command requires an explicit `--remote`
or `--local` target, and remote changes display the account and database before requiring typed
confirmation. Apply the D1 migrations before managing accounts in a new environment:

```sh
npx wrangler d1 migrations apply tack-db --local
npx wrangler d1 migrations apply tack-db --remote
```

## Quality checks

```sh
npm test
npm run check
npm run lint
npm run build
```

Run `npm run format` to format the codebase. After changing bindings in `wrangler.jsonc`, run
`npm run gen` to refresh the generated Worker types.

## Deployment

Pushes to `main` run the integration tests and quality checks, apply pending D1 migrations, and
deploy the Worker through GitHub Actions. The repository must define `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` Actions secrets. The API token needs Workers Scripts Write and D1 Write
permissions scoped to the deployment account.

To deploy manually, authenticate Wrangler with the intended Cloudflare account, then build and
deploy the Worker:

```sh
npx wrangler login
npx wrangler d1 migrations apply tack-db --remote
npm run deploy
```

Account commands store salted PBKDF2-SHA256 password hashes with 100,000 iterations. The built-in
development password is not enabled in production.
