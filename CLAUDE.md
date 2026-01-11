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

**Deployment**: Docker multi-stage build → GCP Cloud Run via Bitbucket Pipelines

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

## CI/CD

Bitbucket Pipelines deploys to GCP Cloud Run:
- **Default pipeline**: Builds Docker image, pushes to Artifact Registry, deploys to Cloud Run
- **Custom `branch-cleanup`**: Destroys resources when branches are deleted

The app name is `ar-beaver-com`. Branch-based deployments create isolated Cloud Run services.

## Docker Build

Multi-stage Dockerfile uses:
1. `deps` - Production dependencies only
2. `builder` - Full build with dev dependencies
3. `runner` - Minimal production image from standalone output

Build arg `NEXT_PUBLIC_APP_URL` can be passed for environment-specific builds.
