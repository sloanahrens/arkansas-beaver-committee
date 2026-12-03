# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
npm run dev      # Start development server with Turbopack (http://localhost:3000)
npm run build    # Static export: writes the site to out/ (includes out/version.json)
npm run lint     # ESLint checks
npm test         # Unit tests (vitest run)
npm run test:integration  # Deployed-service tier (vitest); driven by `make integration`
make check       # Lint + typecheck
```

## Architecture

**Stack**: Next.js 16, React 19, TypeScript, Tailwind CSS v4, a static export (`output: "export"`) on Firebase Hosting. `docs/architecture.md` explains the pages, components, version file, test tiers, deploy program and workflows; read it before changing any of them.

```
src/
├── app/                    # App Router: layout.tsx, page.tsx (home), globals.css, and one
│   │                       #   folder per page (about, about-beavers, contact, donate,
│   │                       #   get-help, resources)
│   └── version.json/       # Route handler emitted at build time as out/version.json
├── components/             # Header ('use client' for the mobile menu), Footer, Hero and the
│                           #   Benefits, Services and CTA sections
└── lib/                    # version.ts, integration-target.ts, smoke-target.ts
```

- **Server Components by default**: use `'use client'` only for interactivity.
- **Path alias**: `@/*` maps to `./src/*` (`tsconfig.json`).
- **Static export**: `next.config.ts` sets `output: "export"` and `images.unoptimized`, so `next build` writes plain files to `out/` and there is no server, health endpoint or API route. `out/version.json` is `{ commit, builtAt }` from `GIT_SHA` and `NEXT_PUBLIC_BUILD_TIME`.

### Styling

Tailwind v4 with CSS custom properties in `globals.css` (`--forest-green` is the primary brand colour, `--golden` the accent, `--cream` the section background, `--bark-brown` text accents). Use `var(--color-name)` in className attributes.

## Deployment

Deployment is done only through the devops system (see the `devops` rig's `docs/design.md`); agents never deploy. This repository carries the workflows in `.forgejo/workflows/` and the scripts they call, and no credential. `firebase.json` serves `out/`; `staging.yml` publishes every landing to staging and `deploy.yml` promotes a protected `v*` tag to prod (`docs/architecture.md`, "Workflows").

## Gas Town rules (polecats and crew)

- Gate: `make gate` (npm ci, lint, typecheck, build, test) must pass with no network access to any cloud and no secrets. The landing gate runs the same command.
- `make integration STAGING_URL=https://... [EXPECT_SHA=<commit>]` (and `make integration-prod PROD_URL=...`) is the tier that tests a deployment, and it is not part of the gate. It installs the dependencies itself (`npm ci`) because the staging workflow runs it in a checkout that has installed nothing, and it refuses a run with no `STAGING_URL` before that install.
- `make smoke PROD_URL=https://...` is the read-only tier that checks a running site: `/version.json` answering 2xx and every public page, and the run fails with the reason on stdout on any answer that is not 2xx or 3xx. It is not part of the gate either, and it installs and refuses a missing `PROD_URL` exactly as `make integration` does. The variable's name is the deploy system's smoke contract: the hourly prod check runs `make smoke PROD_URL="$GT_PROD_URL"`, so do not rename it to a bare `URL`.
- You never have cloud credentials and never deploy. Do not run `gcloud`, `pulumi` or any cloud CLI, and do not add secrets, keys or tokens to the repo. Deployment is done only through the devops system (see the `devops` rig's `docs/design.md`).
- The static contract the deploy system relies on: `npm run build` writes `out/` including `out/version.json`, and the pages are plain files with no secrets in them. `NEXT_PUBLIC_APP_URL` is public build-time config, never a secret.
- This is a real organisation's public site: do not invent facts, names, dates, phone numbers, addresses or donation links. Content you are unsure about stays as it is or is flagged in your commit message for the human.
- The contact form currently only logs to the console and does not send anything. Do not make it look more functional than it is, and do not wire a mail or form service (that needs a secret and a design decision).
