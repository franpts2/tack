# Tack

[![Live site](https://img.shields.io/badge/Live_Site-tack.franciscaportugal2005.workers.dev-c8673b)](https://tack.franciscaportugal2005.workers.dev)
[![CI and deploy](https://github.com/franpts2/tack/actions/workflows/deploy.yml/badge.svg)](https://github.com/franpts2/tack/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<div align="left">
	<img src="https://img.shields.io/badge/Svelte-FF3E00?style=for-the-badge&logo=svelte&logoColor=white" alt="Svelte"/>
	<img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"/>
	<img src="https://img.shields.io/badge/Cloudflare-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Cloudflare"/>
	<img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS"/>
	<img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=FFD62E" alt="Vite"/>
	<img src="https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge&logo=playwright&logoColor=white" alt="Playwright"/>
</div>

An infinite canvas of sticky notes, the way a wall of index cards actually works.
Pin a note anywhere, group cards into sections, and move the whole board around
until the shape of the problem is visible.

Named for the small pin that holds paper in place, **Tack** is a private spatial
workspace for thinking in boards rather than lists.

**Status:** live — multiple boards per account, freeform and stacked sections, and
revision-aware autosave backed by D1. Accounts are self-serve from the sign-in
screen, while every workspace stays private and single-user: no public boards,
sharing, collaboration or attachments.

## About

Instead of a nested tree of documents, this project renders each board as a
pannable, zoomable surface. Notes sit freely on the canvas or flow inside a
section, and every board remembers its own viewport, so returning to a board puts
you back where you left it.

The goal is a workspace that stays out of the way: drag a note into place, type,
and trust that the change is saved. Edits are debounced into full workspace
snapshots with optimistic revisions, so a stale tab cannot silently overwrite
newer work.

[Open the deployed application](https://tack.franciscaportugal2005.workers.dev)

## Key Features

- **Multiple boards** — create, rename, select and delete boards, each with its own
  notes, sections, accent colour and saved viewport.
- **Freeform notes** — drag, edit and colour sticky notes anywhere on an infinite
  canvas, or drop them into a section.
- **Flexible sections** — freeform frames for loose arrangements and stacked
  sections that lay their notes out in a column. Both can be renamed and resized.
- **Canvas navigation** — drag to pan, scroll to move, pinch or the toolbar to zoom,
  and fit the whole board back into view.
- **Revision-aware autosave** — dirty state is debounced into a snapshot and saved
  with an expected revision; retries are idempotent and divergent writes surface a
  conflict instead of clobbering data.
- **Self-serve accounts** — create an account from the sign-in screen, then sign in
  to your own private workspace.
- **Recovery codes and password changes** — save the one-time code shown at signup,
  use it to reset a forgotten password, or rotate your password from the account
  page while signed in.
- **Hardened authentication** — salted PBKDF2-SHA256 passwords, hashed session
  tokens, hashed recovery codes, strict cookies, bounded login attempts and
  separate registration and reset limits.
- **Light and dark appearance** — follow the system or pin a preference; every
  colour is a `light-dark()` pair.
- **Responsive workspace** — the sidebar becomes a drawer and the canvas tools move
  within thumb reach on small screens.
- **Account CLI** — create users, rotate passwords and revoke sessions against
  local or remote D1 with an explicit target.
- **Verified boundaries** — unit, D1 integration and Playwright browser tests cover
  the domain, sync state machine, auth and board interactions.

## Controls

| Action                | Control                                               |
| --------------------- | ----------------------------------------------------- |
| Pan the board         | Drag the canvas, or scroll                            |
| Zoom                  | Pinch, the toolbar buttons, `+` / `-`, or `0` to fit  |
| Add a note or section | The tools at the bottom left                          |
| Edit a note           | Click it and type; `Enter` in a section title commits |
| Select a note         | Click it                                              |
| Delete a note         | `Backspace` / `Delete` while selected                 |
| Clear selection       | `Escape`                                              |

## Live Demo

Live at: [https://tack.franciscaportugal2005.workers.dev](https://tack.franciscaportugal2005.workers.dev)

To run it locally instead:

```bash
npm ci
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173). The development-only
fallback account uses in-memory storage and resets when the server restarts:

```text
Username: janedoe
Password: Tack-Janedoe-Dev-2026!
```

You can also create additional accounts from `/register` in development. Those
accounts and their workspaces are in-memory too and reset with the server.

## Technical Implementation

**Tech Stack**

- Framework: SvelteKit 2 + Svelte 5 + TypeScript
- Styling: Tailwind CSS v4
- Runtime: Cloudflare Workers with Static Assets
- Database: Cloudflare D1
- Motion: `motion` springs and transitions
- Cryptography: Web Crypto (PBKDF2-SHA256, SHA-256)
- Validation: Zod
- Build tool: Vite 8
- Testing: Vitest, Cloudflare Workers test pool and Playwright

**Folder Structure**

```text
tack/
├── docs/
│   └── architecture.md  ← request flow, module boundaries, persistence, security
├── migrations/
│   ├── 0001_initial.sql
│   └── 0002_recovery_codes.sql
├── scripts/
│   ├── generate-worker-types.mjs
│   └── manage-user.mjs
├── src/
│   ├── lib/
│   │   ├── assets/          ← favicon
│   │   ├── client/          ← API transport and autosave state machine
│   │   ├── components/
│   │   │   ├── board/       ← canvas, sections, notes, zoom controls
│   │   │   └── workspace/   ← sidebar and topbar chrome
│   │   ├── motion/          ← springs, transitions, focus trap
│   │   ├── server/
│   │   │   ├── auth/        ← accounts, crypto, passwords, recovery codes, schemas, sessions
│   │   │   └── workspace.ts ← D1 reads and revision writes
│   │   ├── board.ts         ← domain types and closed value sets
│   │   ├── board-layout.ts  ← projection, layout mutation, viewport fitting
│   │   ├── initial-workspace.ts
│   │   ├── theme.svelte.ts
│   │   ├── workspace-contract.ts
│   │   ├── workspace-policy.ts
│   │   └── workspace-schema.ts
│   ├── routes/
│   │   ├── account/         ← signed-in password change
│   │   ├── api/workspace/   ← authenticated workspace endpoint
│   │   ├── forgot-password/ ← recovery-code reset
│   │   ├── login/
│   │   ├── register/
│   │   ├── +layout.svelte
│   │   ├── +page.server.ts
│   │   └── +page.svelte
│   ├── app.d.ts
│   ├── app.html
│   └── hooks.server.ts
├── static/
├── test/
│   ├── e2e/                 ← auth, recovery, board and mobile browser tests
│   └── *.test.ts            ← domain, sync, auth and D1 tests
├── worker-configuration.d.ts
├── package.json
├── vite.config.ts
├── vitest.config.ts
└── README.md
```

**How it fits together**

- `hooks.server.ts` authenticates every route except `/login`; browser requests
  without a session redirect, API requests receive `401`.
- Components compose, `src/lib/` owns the rules and `src/routes/` only translates
  HTTP input and output. Domain types, persisted validation and the wire contract
  stay in separate modules.
- The client edits a local workspace and snapshots dirty state after a debounce.
  `PUT /api/workspace` validates the contract and writes only when the expected D1
  revision matches.
- Duplicate retries are idempotent; a stale tab receives a conflict and asks for a
  reload rather than overwriting newer work.
- A full workspace is one revisioned JSON value with a one-megabyte request limit,
  which keeps reads, conflict handling and backups straightforward for a private
  board.

See [docs/architecture.md](docs/architecture.md) for request flow, module
boundaries, persistence tradeoffs and the security model.

## Getting Started

**Prerequisites:** Node.js 24 and npm 11. A Cloudflare account is only needed for
remote D1 or deployment work.

```bash
npm ci
npm run dev        # http://localhost:5173
npm run build      # generate-type check + production build
npm run test       # unit, sync, auth and D1 tests
npm run test:e2e   # Playwright browser tests
npm run check      # generated types and Svelte checks
npm run lint       # Prettier and ESLint
npm run verify     # the complete pre-merge suite
npm run deploy     # build and deploy to Cloudflare Workers
```

Install Chromium once before browser verification:

```bash
npx playwright install chromium
```

To use local D1 instead of the in-memory fallback:

```bash
npx wrangler d1 migrations apply tack-db --local
npm run user:create -- johndoe --local
```

## Account Management

Accounts can register themselves from the sign-in screen. New accounts receive a
one-time recovery code for `/forgot-password`, and signed-in users can rotate their
password and code from `/account`. The CLI remains for administrative creation and
recovery. Every command requires an explicit `--local` or `--remote` target:

```bash
npm run user:create -- johndoe --remote
npm run user:password -- johndoe --remote
npm run user:revoke -- johndoe --remote
```

Remote commands display the target and require confirmation. Password changes
revoke every active session.

## Deployment

Tack is hosted on Cloudflare Workers with Static Assets at
[tack.franciscaportugal2005.workers.dev](https://tack.franciscaportugal2005.workers.dev).
The Worker, D1 binding and asset directory are declared in
[`wrangler.jsonc`](./wrangler.jsonc), so a deploy needs:

```bash
npx wrangler login
npx wrangler d1 migrations apply tack-db --remote
npm run deploy
```

Pushes to `main` deploy automatically through GitHub Actions after the full verify
suite passes. The workflow needs two repository secrets: `CLOUDFLARE_API_TOKEN`
and `CLOUDFLARE_ACCOUNT_ID`.

## Roadmap

- [x] Multiple boards with create, rename, select and delete
- [x] Notes and sections with drag, resize, stacking and colours
- [x] Pan, zoom, keyboard controls and fit-to-content
- [x] Revision-aware autosave with retries and conflict detection
- [x] Hardened authentication, session revocation and login rate limits
- [x] Self-serve account registration
- [x] Recovery codes, self-serve password reset and signed-in password changes
- [x] Responsive layout, light/dark themes and browser coverage
- [x] Deployment to Cloudflare Workers with D1
- [ ] Search across boards and notes
- [ ] Sharing and collaboration
- [ ] Attachments and richer note content
- [ ] Normalized persistence for substantially larger workspaces

## Performance Notes

- A workspace is saved as one JSON snapshot rather than per-note mutations, which
  makes conflict handling and backup simple but caps user content at one megabyte
  per request.
- Saves are debounced and generation-aware: a newer edit supersedes a pending
  snapshot, and only the latest generation may clear the save state.
- Viewport changes are local until the next snapshot, so panning and zooming do not
  turn into a stream of network requests.
- Interactive geometry is validated separately from persisted data, keeping canvas
  arithmetic finite without rewriting values written by older releases.
- The scene is ordinary DOM and CSS; there is no canvas renderer to keep in sync
  with the notes.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before changing domain boundaries,
persistence or authentication. Report vulnerabilities according to
[SECURITY.md](SECURITY.md).

## License

MIT © 2026 Francisca Portugal. See [LICENSE](./LICENSE).

## Notes

- Tack is intentionally private and single-user per workspace. It does not
  implement public boards, sharing, collaboration or attachments.
- The `mr-division` board is protected recovery content and is restored by
  workspace normalization.

---

_Tack by Francisca Portugal — frontend engineer._
