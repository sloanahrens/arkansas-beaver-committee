This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Integration tests

`make gate` is Node-only and runs with no network. The tier that checks a
deployment is separate, because it needs one to check:

```bash
make integration STAGING_URL=https://... EXPECT_SHA=<commit>
```

The target installs the dependencies itself (`npm ci`) before it runs anything,
because the workflow that calls it checks the repository out on a runner and
has installed nothing. The check for a missing `STAGING_URL` runs before that
install, so a mistyped command fails in a second rather than after `npm ci`.

Both values come from the run's environment:

| Variable | Meaning |
| --- | --- |
| `STAGING_URL` | The deployed site to check. Required: without it the run fails with a message saying so, rather than passing with nothing tested. `http` as well as `https`, so the tier can be pointed at a local server. |
| `EXPECT_SHA` | The commit the deployment must report from `/api/version`. Optional; a short sha or the full object name both match. Give it the commit the deploy built. |

`npm run test:integration` runs the same project directly (its own
`vitest.integration.config.ts`, over `tests/integration/`). Every check is a
read-only GET with a 15-second timeout: `/api/health` answers 200 with
`{"status":"healthy"}`, `/` carries the home heading and the site title,
`/contact` carries its heading, and `/api/version` reports the deployed commit.
The URL and commit are read by `src/lib/integration-target.ts`, whose unit test
runs in the gate.

## Deployment

Deployment is done only by the human through the devops system. There is no deploy pipeline in this repository. What the repository carries is the parts the deploy runner reads: the release scripts under `scripts/release/`, a verbatim copy from the devops system whose provenance and wiring are described in `scripts/README.md`, and the Pulumi program under `deploy/`.

The Pulumi program is a Go module of its own, so it is outside the Node gate and its checks are run by hand:

```bash
make deploy-check
```

That is the module's own `go test` and `go vet` (`deploy/go.mod`), and it needs no cloud credentials and no secrets.
