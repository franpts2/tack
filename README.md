# Tack - Spatial Notes Workspace

[![Live site](https://img.shields.io/badge/Live_Site-tack.franciscaportugal2005.workers.dev-c8673b)](https://tack.franciscaportugal2005.workers.dev)
[![CI and deploy](https://github.com/franpts2/tack/actions/workflows/deploy.yml/badge.svg)](https://github.com/franpts2/tack/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<div align="left">
    <img src="https://img.shields.io/badge/Svelte-FF3E00?style=for-the-badge&logo=svelte&logoColor=white" alt="Svelte"/>
    <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"/>
    <img src="https://img.shields.io/badge/Cloudflare-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Cloudflare"/>
    <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS"/>
</div>

## About

Tack is a private spatial workspace for arranging sticky notes across multiple boards. Notes can sit freely on an infinite canvas or live inside flexible sections, while revision-aware autosave keeps each account's workspace synchronized with D1.

[Open the deployed application](https://tack.franciscaportugal2005.workers.dev)

## Key Features

- Username/password authentication with hardened password and session storage
- Multiple boards with create, rename, select, and delete controls
- Editable, colored sticky notes with drag-and-drop organization
- Freeform and stacked sections with editable titles and resizing
- Canvas pan, zoom, keyboard controls, and fit-to-content
- Debounced autosave with optimistic revisions, retries, and conflict detection
- Responsive mobile navigation and workspace controls
- Interactive account-management CLI for local and remote D1

Tack is intentionally private and single-user-per-workspace. It does not implement public boards, sharing, collaboration, or attachments.

## Technical Implementation

- SvelteKit 2, Svelte 5, TypeScript, and Tailwind CSS 4
- Cloudflare Workers and D1
- Web Crypto authentication
- Vitest, Cloudflare Workers test pool, and Playwright

See [docs/architecture.md](docs/architecture.md) for request flow, module boundaries, persistence, and deliberate scale limits.

## Setup

### Prerequisites

- Node.js 24
- npm 11
- A Cloudflare account only for remote D1 or deployment work

```bash
npm ci
npm run dev
```

The development-only fallback account uses in-memory storage and resets with the server:

```text
Username: janedoe
Password: Tack-Janedoe-Dev-2026!
```

To use local D1 instead:

```bash
npx wrangler d1 migrations apply tack-db --local
npm run user:create -- johndoe --local
```

## Commands

| Command            | Purpose                                                   |
| ------------------ | --------------------------------------------------------- |
| `npm run dev`      | Start the local application                               |
| `npm test`         | Run domain, synchronization, authentication, and D1 tests |
| `npm run test:e2e` | Run browser tests                                         |
| `npm run check`    | Check generated types and Svelte code                     |
| `npm run lint`     | Check formatting and lint rules                           |
| `npm run build`    | Build the Cloudflare Worker                               |
| `npm run verify`   | Run the complete pre-merge suite                          |
| `npm run gen`      | Regenerate committed Worker binding types                 |

Install Chromium once before browser verification:

```bash
npx playwright install chromium
```

## Account Management

Every command requires an explicit `--local` or `--remote` target:

```bash
npm run user:create -- johndoe --remote
npm run user:password -- johndoe --remote
npm run user:revoke -- johndoe --remote
```

Remote commands display the target and require confirmation. Password changes revoke every active session.

## Project Structure

```text
src/lib/board.ts                 Workspace domain model
src/lib/board-layout.ts          Geometry and section behavior
src/lib/client/                  Autosave and API transport
src/lib/server/                  Authentication and D1 persistence
src/lib/components/              Board and workspace UI
src/routes/                      Pages and API handlers
migrations/                      D1 schema
scripts/                         Type generation and account management
test/                            Unit, integration, and browser tests
```

## Deployment

GitHub Actions verifies pull requests and deploys `main`. Configure `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, or deploy manually:

```bash
npx wrangler login
npx wrangler d1 migrations apply tack-db --remote
npm run deploy
```

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before changing domain boundaries, persistence, or authentication. Report vulnerabilities according to [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
