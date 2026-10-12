# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
npm run dev      # Start development server with Turbopack (http://localhost:3000)
npm run build    # Production build (outputs to .next/standalone for Docker)
npm run start    # Start production server
npm run lint     # ESLint checks
```

No test framework is currently configured.

## Architecture

**Stack**: Next.js 16, React 19, TypeScript, Tailwind CSS v4

**Deployment**: Docker multi-stage build; a landing on main ships through the release bot, with no human step (see Deployment)

### Directory Structure

```
src/
├── app/                    # App Router pages and API routes
│   ├── api/health/        # Health check endpoint (GET /api/health)
│   ├── health/            # Alternative health route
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
- **Standalone output**: `next.config.ts` enables `output: "standalone"` for Docker

### Styling

Tailwind v4 with CSS custom properties defined in `globals.css`:

```css
--forest-green: #708954;   /* Primary brand color */
--golden: #F7CE5B;         /* Accent/CTA color */
--cream: #f5f3eb;          /* Section backgrounds */
--bark-brown: #5c4a3d;     /* Text accents */
```

Use `var(--color-name)` in className attributes.

### Health Check Endpoints

Two endpoints exist for container health checks:
- `/api/health` - API route, returns JSON `{ status: "healthy", timestamp }`
- `/health` - Alternative route (same response)

## Deployment

Nobody deploys by hand, and nothing waits on an approval. A change ships when it
lands on main:

1. `.forgejo/workflows/staging.yml` runs on every landing: it builds the commit
   main is at, applies that digest to staging, and then the integration job waits
   for the service to report that commit on `/api/version` and runs
   `make integration` against it. A commit whose integration job is green is
   green on staging, and that job's result is the only thing a release reads.
2. The release bot releases the newest commit that has a green integration job,
   at most once a day, only after at least 6 hours have passed since the last
   release, and never between 22:00 and 07:00 America/Chicago. No tag and no
   human step is involved.

The runners, the keys and the bot's policy belong to the `devops` system (see
the `devops` rig's `docs/design.md`); this repository carries the workflow and
the scripts it calls, and no credential.

## Docker Build

Multi-stage Dockerfile uses:
1. `deps` - Production dependencies only
2. `builder` - Full build with dev dependencies
3. `runner` - Minimal production image from standalone output

Build arg `NEXT_PUBLIC_APP_URL` can be passed for environment-specific builds.

## Gas Town rules (polecats and crew)

- Gate: `make gate` (npm ci, lint, typecheck, build, test) must pass with no network access to any cloud and no secrets. The landing gate runs the same command.
- `make integration STAGING_URL=https://... [EXPECT_SHA=<commit>]` is the tier that tests a deployment, and it is not part of the gate. It installs the dependencies itself (`npm ci`) because the staging workflow runs it in a checkout that has installed nothing, and it refuses a run with no `STAGING_URL` before that install.
- You never have cloud credentials and never deploy by hand. Do not run `gcloud`, `pulumi` or any cloud CLI, and do not add secrets, keys or tokens to the repo. A change ships from main without you: landing is what deploys (see Deployment).
- The container contract the deploy system relies on: root `Dockerfile`, the server listens on `$PORT` (8080), health route `/api/health`, no baked secrets. `NEXT_PUBLIC_APP_URL` is public build-time config, never a secret.
- This is a real organisation's public site: do not invent facts, names, dates, phone numbers, addresses or donation links. Content you are unsure about stays as it is or is flagged in your commit message for the human.
- The contact form currently only logs to the console and does not send anything. Do not make it look more functional than it is, and do not wire a mail or form service (that needs a secret and a design decision).
