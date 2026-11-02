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

**Stack**: Next.js 16, React 19, TypeScript, Tailwind CSS v4

**Deployment**: a static site (`output: "export"`) on Firebase Hosting; deployment is done only through the devops system (agents never deploy)

### Directory Structure

```
src/
├── app/                    # App Router pages
│   ├── version.json/      # Route handler emitted at build time as out/version.json
│   ├── [page]/page.tsx    # Static content pages (about, contact, donate, etc.)
│   ├── layout.tsx         # Root layout with Header/Footer
│   └── globals.css        # Tailwind + CSS custom properties
└── components/            # Shared UI components
    ├── Header.tsx         # Navigation ('use client' for mobile menu)
    ├── Footer.tsx
    ├── Hero.tsx
    └── *Section.tsx       # Landing page sections
```

### Key Patterns

- **Server Components by default** - Only use `'use client'` when needed for interactivity
- **Path alias**: `@/*` maps to `./src/*` (configured in tsconfig.json)
- **Static export**: `next.config.ts` sets `output: "export"` and `images.unoptimized`, so `next build` writes plain files to `out/` and there is no server to answer a request

### Styling

Tailwind v4 with CSS custom properties defined in `globals.css`:

```css
--forest-green: #708954;   /* Primary brand color */
--golden: #F7CE5B;         /* Accent/CTA color */
--cream: #f5f3eb;          /* Section backgrounds */
--bark-brown: #5c4a3d;     /* Text accents */
```

Use `var(--color-name)` in className attributes.

### Version file

`/version.json` is a route with `dynamic = "force-static"`; `next build` writes it to `out/version.json` as `{ commit, builtAt }`, taken from `GIT_SHA` and `NEXT_PUBLIC_BUILD_TIME`. There is no health endpoint: the site is files, and nothing runs to answer.

## Deployment

Deployment is done only through the devops system (see the `devops` rig's `docs/design.md`); agents never deploy. This repository carries the workflows in `.forgejo/workflows/` and the scripts they call, and no credential.

## Hosting

`firebase.json` serves `out/` with clean URLs and cache headers. `.forgejo/workflows/staging.yml` runs on every landing to main: it builds the site and publishes `out/` to the staging Hosting site. At a protected `v*` tag, `.forgejo/workflows/deploy.yml` publishes the tag's build to staging and promotes exactly that content to the prod site. The release bot reads the staging `integration` job as the green signal for a commit. Neither workflow builds an image or a container.

## Gas Town rules (polecats and crew)

- Gate: `make gate` (npm ci, lint, typecheck, build, test) must pass with no network access to any cloud and no secrets. The landing gate runs the same command.
- `make integration STAGING_URL=https://... [EXPECT_SHA=<commit>]` is the tier that tests a deployment, and it is not part of the gate. It installs the dependencies itself (`npm ci`) because the staging workflow runs it in a checkout that has installed nothing, and it refuses a run with no `STAGING_URL` before that install.
- `make smoke PROD_URL=https://...` is the read-only tier that checks a running service: the health path and every public page, and the run fails with the reason on stdout on any answer that is not 2xx or 3xx. It is not part of the gate either, and it installs and refuses a missing `PROD_URL` exactly as `make integration` does. The variable's name is the deploy system's smoke contract: the hourly prod check runs `make smoke PROD_URL="$GT_PROD_URL"`, so do not rename it to a bare `URL`.
- You never have cloud credentials and never deploy. Do not run `gcloud`, `pulumi` or any cloud CLI, and do not add secrets, keys or tokens to the repo. Deployment is done only through the devops system (see the `devops` rig's `docs/design.md`).
- The static contract the deploy system relies on: `npm run build` writes `out/` including `out/version.json`, and the pages are plain files, no baked secrets. `NEXT_PUBLIC_APP_URL` is public build-time config, never a secret.
- This is a real organisation's public site: do not invent facts, names, dates, phone numbers, addresses or donation links. Content you are unsure about stays as it is or is flagged in your commit message for the human.
- The contact form currently only logs to the console and does not send anything. Do not make it look more functional than it is, and do not wire a mail or form service (that needs a secret and a design decision).
