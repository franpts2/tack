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
