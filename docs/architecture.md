# Architecture

This page explains how the Arkansas Beaver Committee website is built and
shipped, so a reader can find the right code without reading all of it. The
[README](../README.md) says what the site is and how to run, check and build
it, and the [design document](plans/2026-10-29-beaver-static-site-design.md)
records why the site moved from a container to static files. This page
describes what the code does now.

The site is a static Next.js site. Next.js is a React framework, and a "static
export" means `npm run build` writes every page as a plain file under `out/`,
with no server left running to answer a visitor. Firebase Hosting, Google's
static file host, serves those files with clean URLs, so `/about` is answered
by a file rather than a request handler. A change lands on main only through
the landing worker. The landing workflow builds it, publishes it to a staging
site (a copy kept for checking before release), and reads the files over HTTP;
a protected tag promotes exactly the files staging proved to production. Nobody
deploys by hand: deployment is done only through the devops system, as the
[README](../README.md) says.

## The main flow

```mermaid
flowchart TD
    landing["A change lands on main"] --> staging["staging.yml runs"]
    staging --> build["build job: npm ci and npm run build"]
    build --> out["out/ including version.json"]
    out --> publish["staging job: release static publish to staging"]
    publish --> verify["release static verify"]
    verify --> integration["integration job: make integration against staging"]
    integration --> bot["release bot sees a green integration job"]
    bot --> tag["a protected v* tag is pushed"]
    tag --> deploy["deploy.yml runs"]
    deploy --> rebuild["build job: build the tag"]
    rebuild --> republish["staging job: publish and verify"]
    republish --> promote["prod job: promote the staging digest"]
    promote --> prodcheck["prod-integration job: verify and test prod"]
```

## Pages: `src/app`

Next.js uses a folder-based router called the App Router: a folder under
`src/app` is a route (a URL path the site answers), and a `page.tsx` in it is
the page. The root page, [`src/app/page.tsx`](../src/app/page.tsx), serves `/`
and composes the landing sections; the other routes are `/about`,
`/about-beavers`, `/contact`, `/donate`, `/get-help` and `/resources`, listed
as `PUBLIC_PAGES` in [`src/lib/integration-target.ts`](../src/lib/integration-target.ts).

[`src/app/layout.tsx`](../src/app/layout.tsx) wraps every route with the
`Header` and `Footer` and holds the site metadata. Most pages are server
components, rendered at build time. The contact page is a client component (one
whose JavaScript runs in the browser, marked `'use client'`): its submit
handler only logs to the console and shows a submitted state, sending nothing.
A client component cannot export metadata, so the contact title lives in
[`src/app/contact/layout.tsx`](../src/app/contact/layout.tsx).

## Shared components and libraries: `src/components`, `src/lib`

`src/components` holds the reusable interface pieces. The `Header` is a client
component because it opens and closes a mobile menu with local state; the
`Footer`, `Hero`, `BenefitsSection`, `ServicesSection` and `CTASection` are
server components. The root layout uses
[`Header`](../src/components/Header.tsx) and
[`Footer`](../src/components/Footer.tsx); the home page composes
[`Hero`](../src/components/Hero.tsx) and the sections. Internal links are
Next.js `Link`s, checked by [`tests/links.test.ts`](../tests/links.test.ts).

`src/lib` holds logic the tests can call directly, kept out of the pages so the
gate covers it. [`version.ts`](../src/lib/version.ts) reads the commit and
build time the build left behind, returning `null` for a value that is missing
or malformed. [`integration-target.ts`](../src/lib/integration-target.ts) reads
the deployment to test, lists the public pages, and holds the version and page
checks. [`smoke-target.ts`](../src/lib/smoke-target.ts) reads the service to
check, the request timeout, and the health verdict.

The path alias `@/*` in [`tsconfig.json`](../tsconfig.json) maps to `./src/*`.

## The static export and the version file

[`next.config.ts`](../next.config.ts) sets `output: "export"` and
`images: { unoptimized: true }`. The export setting is what makes `next build`
write plain files to `out/`; the image setting removes the image optimizer,
which would need a server. The same file sets `NEXT_PUBLIC_BUILD_TIME` to the
time the configuration loads, the start of the build.

[`src/app/version.json/route.ts`](../src/app/version.json/route.ts) produces
`/version.json`. It declares `dynamic = "force-static"`, so the build evaluates
it once and writes the answer as a static file. It passes `GIT_SHA` and
`NEXT_PUBLIC_BUILD_TIME` to `readVersionInfo` and returns `{ commit, builtAt }`.
The build workflows set `GIT_SHA` to the commit being built, and
[`src/lib/version.ts`](../src/lib/version.ts) accepts a commit only when it is 7
to 40 hexadecimal characters and a time only when it parses, turning anything
else into `null`. The result is `out/version.json`, which the deploy checks
read to prove which commit a site serves.

[`firebase.json`](../firebase.json) tells Firebase Hosting to serve `out/` with
clean URLs and no trailing slash. It marks the generated assets under
`/_next/static/**` as cacheable for a year, because their names change with
their contents, and marks `version.json` and the HTML pages `no-cache` so a
release is seen at once. There is no server, no middleware and no API route.

## Test tiers: `tests`

The tests are split into three tiers, each with its own Vitest configuration;
Vitest is the runner named in [`package.json`](../package.json).

- **The gate tier** is [`vitest.config.ts`](../vitest.config.ts), run by
  `npm test` with no network. It collects `tests/**/*.test.ts` and `.tsx`
  except the integration and smoke directories: it renders page functions
  ([`tests/pages.test.tsx`](../tests/pages.test.tsx)), checks internal links,
  the version reader ([`tests/version.test.ts`](../tests/version.test.ts)) and
  the target readers, and scans tracked files for names, email addresses and
  home paths ([`tests/hygiene/tree.test.ts`](../tests/hygiene/tree.test.ts)).
- **The integration tier** is
  [`vitest.integration.config.ts`](../vitest.integration.config.ts), run by
  `make integration STAGING_URL=... [EXPECT_SHA=...]`. Its test,
  [`tests/integration/deployed-site.test.ts`](../tests/integration/deployed-site.test.ts),
  requires `/version.json` to report the expected commit and every public page
  to answer 2xx with the home and contact headings.
- **The smoke tier** is [`vitest.smoke.config.ts`](../vitest.smoke.config.ts),
  run by `make smoke PROD_URL=...`. Its test,
  [`tests/smoke/deployed-service.test.ts`](../tests/smoke/deployed-service.test.ts),
  is one read-only pass: `/version.json` answering 2xx is the health signal,
  and every public page must answer 2xx or 3xx. The
  [`tests/smoke-tier.test.ts`](../tests/smoke-tier.test.ts) run holds that tier
  to what it reports against local stand-ins.

The [Makefile](../Makefile) defines the commands. `make gate` installs from the
lock file, runs lint and typecheck, builds the site and runs the gate tier;
`make integration`, `make smoke` and `make integration-prod` are the deployed
tiers, each of which refuses a run that names no URL. They are separate because
the gate must run with no network.

## The deploy program: `deploy`

`deploy` holds a Pulumi program written in Go; Pulumi is the infrastructure
tool that creates cloud resources. [`deploy/main.go`](../deploy/main.go) reads
four settings from the stack configuration (`name`, `env`, `project` and
`siteId`) and passes them to `appdeploy.RunStatic` from the pinned
`gt.local/devops` library, which creates one Firebase Hosting site per
environment. The settings live in
[`deploy/Pulumi.staging.yaml`](../deploy/Pulumi.staging.yaml) and
[`deploy/Pulumi.prod.yaml`](../deploy/Pulumi.prod.yaml); publishing files is
the release commands' job, not the program's.

[`deploy/go.mod`](../deploy/go.mod) makes the program its own Go module so the
Node gate never needs Go. `make deploy-check` runs `go test ./...` and
`go vet ./...` there, and [`deploy/main_test.go`](../deploy/main_test.go) runs
the program against a mock provider. The repository holds no cloud credential.

## Workflows: `.forgejo/workflows`

A workflow is a YAML file under `.forgejo/workflows` that the Forgejo server
runs on an event. The publishing commands they call come from the devops
system; [`scripts/README.md`](../scripts/README.md) records that the
`scripts/release` copies were removed from this tree.

- [`gate.yml`](../.forgejo/workflows/gate.yml) runs `make gate` on a pushed
  `land/**` branch, the candidate branch the landing worker pushes.
- [`staging.yml`](../.forgejo/workflows/staging.yml) runs on every push to
  main. Its jobs are `off` (skips the deploy when `deploy/OFF` is present),
  `fresh` (fails closed when it cannot read main, so a superseded run deploys
  nothing), `build` (`npm ci` and `npm run build` with `GIT_SHA`), `staging`
  (publishes `out/` and verifies the commit) and `integration`.
- [`deploy.yml`](../.forgejo/workflows/deploy.yml) runs at a protected `v*`
  tag: it builds the tag, publishes to staging and verifies it, promotes the
  exact digest staging serves to prod, verifies prod, and runs
  `make integration-prod`.
- [`health.yml`](../.forgejo/workflows/health.yml) runs hourly and on demand,
  reading staging with the integration check and prod with the smoke check;
  while the `deploy/PROD-NOT-PUBLISHED` file is present the prod smoke check is
  skipped, with the reason reported.
- [`post-land.yml`](../.forgejo/workflows/post-land.yml) runs `make gate` on
  every push to main. [`ci/post-land.workflow.yml`](../ci/post-land.workflow.yml)
  is the copy the operator commits into this directory.

The staging, release and health workflows share one concurrency group with
`cancel-in-progress: false`, so one run of this repository happens at a time;
none builds an image or a container, and the artifact is `out/`.
