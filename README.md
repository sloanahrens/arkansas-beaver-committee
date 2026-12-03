# Arkansas Beaver Committee

The public website of the Arkansas Beaver Committee, which promotes beaver
conservation and helps Arkansas landowners coexist with beavers. It is a static
Next.js site: `npm run build` writes the pages to `out/` for Firebase Hosting.
How the parts fit together is in [docs/architecture.md](docs/architecture.md).

## Part of Gas Town

This repository is one part of Gas Town, a workspace where agents do the work.

- [the whole system](https://github.com/sloanahrens/gastown/blob/main/docs/overview.md): start here.
- [gastown](https://github.com/sloanahrens/gastown): the orchestrator that runs the work and lands it.
- devops (private), no link: the deploy system this site is released through.

## Running it

```bash
npm install
npm run dev
```

The development server answers at [http://localhost:3000](http://localhost:3000).

## Checking and building it

```bash
make check   # lint and typecheck
make test    # unit tests
make build   # static export to out/
```

The same checks are available as `npm run lint` and `npm test`, and the build as
`npm run build`. `make gate` runs all of them (install, lint, typecheck, build,
test) with no network access, and is the gate the landing runs.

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
| `EXPECT_SHA` | The commit the deployment must report from `/version.json`. Optional; a short sha or the full object name both match. Give it the commit the deploy built. |

`npm run test:integration` runs the same project directly (its own
`vitest.integration.config.ts`, over `tests/integration/`). Every check is a
read-only GET with a 15-second timeout: `/version.json` answers 200 (and reports
the expected commit when the run names one), every public page answers 2xx, `/`
carries the home heading and the site title, and `/contact` carries its heading.
The URL and commit are read by `src/lib/integration-target.ts`, whose unit test
runs in the gate.

## Smoke checks

`make smoke` is the shallow tier, for the question "is this site still
serving its pages?" rather than the integration tier's "is it the commit the
deploy built?":

```bash
make smoke PROD_URL=https://...
```

For a static site (`SITE_KIND=static`), it GETs `/version.json` and every public
page, and fails with the reason on stdout on any answer that is not 2xx or 3xx;
the health signal is `/version.json` answering 2xx. It is read-only: no
credential, nothing written, and a site that is up answers all eight paths in
seconds.

Each request waits up to 10 seconds for its answer. The first request of a run
gets a second attempt when it gets no answer within that wait, which rides out
one slow or dropped first answer; every later request gets one attempt. A site
that never answers still fails the first request after both attempts.

`PROD_URL` is the site to check, and it is required: a run that names none
fails with a message saying so, rather than passing with nothing checked. It is
named for the environment the URL points at, as `STAGING_URL` is, because that
is the name the deploy system's smoke contract gives it: the hourly prod check
runs `make smoke PROD_URL="$GT_PROD_URL"` against the released site. `http`
as well as `https`, so the tier can be pointed at a local server. As with the
integration target, the target installs the dependencies itself (`npm ci`)
before it runs anything, and the check for a missing `PROD_URL` runs before that
install.

`npm run test:smoke` runs the same project directly (its own
`vitest.smoke.config.ts`, over `tests/smoke/`). The URL is read by
`src/lib/smoke-target.ts`, whose unit test runs in the gate, and
`tests/smoke-tier.test.ts` holds the tier to what it does when it is run: it
passes against a stand-in that answers, and fails with the reason on stdout
against one that answers 500, against a URL with nothing listening, and against
a static site whose `/version.json` does not answer 2xx. It also passes
when the first request outlasts 10 seconds and the second attempt answers, fails
when the first request never gets an answer, and fails a later page that
outlasts 10 seconds without a second attempt.

## Deployment

Deployment is done only through the devops system (see the `devops` rig's
`docs/design.md`); agents never deploy. There is no credential in this
repository.

The repository carries the parts the deploy runner reads:

- `firebase.json` serves `out/` with clean URLs and cache headers.
- `.forgejo/workflows/staging.yml` runs on every landing to main. It builds the
  site (`npm ci`, `npm run build`), publishes `out/` to the staging Hosting site
  with `release static publish`, checks that `/version.json` reports the
  landing's commit with `release static verify`, and runs `make integration`
  with `SITE_KIND=static`.
- `.forgejo/workflows/deploy.yml` runs at a protected `v*` tag. It builds and
  publishes the tag's site to staging, verifies it, then promotes exactly the
  digest staging serves to the prod site and verifies that. The release bot
  reads the staging workflow's `integration` job as "this commit is green on
  staging".
- `scripts/release/` holds the two release helpers the deploy workflows call
  (`mint_token.sh` and `lib.sh`), verbatim copies from the devops system; their
  provenance is described in `scripts/README.md`.
- `deploy/` is the Pulumi program that creates the two Hosting sites.

The Pulumi program is a Go module of its own, so it is outside the Node gate and
its checks are run by hand:

```bash
make deploy-check
```

That is the module's own `go test` and `go vet` (`deploy/go.mod`), and it needs
no cloud credentials and no secrets.
