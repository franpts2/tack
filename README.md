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

## Quality checks

```sh
npm run check
npm run lint
npm run build
```

Run `npm run format` to format the codebase. After changing bindings in `wrangler.jsonc`, run
`npm run gen` to refresh the generated Worker types.

## Deployment

Authenticate Wrangler with the intended Cloudflare account, then build and deploy the Worker:

```sh
npx wrangler login
npx wrangler d1 migrations apply tack-db --remote
npm run deploy
```

Provision production accounts directly in D1 using salted PBKDF2-SHA256 password hashes with
100,000 iterations. The built-in development password is not enabled in production.
