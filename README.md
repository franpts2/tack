# Tack

A minimal spatial board for organizing thoughts with sticky notes and flexible sections.

## Stack

- SvelteKit with TypeScript
- Tailwind CSS
- Cloudflare Workers
- ESLint and Prettier

## Development

Install dependencies and start the local development server:

```sh
npm install
npm run dev
```

The built-in development account is enabled when `TACK_USERS` is not configured:

```text
Username: janedoe
Password: Tack-Janedoe-Dev-2026!
```

Override the development accounts with a JSON object in `TACK_USERS`, for example
`{"janedoe":"another-password","johndoe":"a-different-password"}`. Each account receives an
isolated workspace.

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
npm run deploy
```

Production requires `TACK_USERS` and `TACK_SESSION_SECRET` Worker secrets. Do not use the public
development password in production.
